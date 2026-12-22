/**
 * Copyright (C) 2021-2026 Technology Matters
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see https://www.gnu.org/licenses/.
 */

/**
 * Counselor side of a supervisor 'take over' of a call task.
 * Voice tasks can only be transferred by the worker assigned them, so the supervisor records a takeoverRequest
 * on the task (lambda transfer/requestCallTakeover) and the assigned counselor's Flex client starts a cold transfer to them.
 */

import { Actions, Notifications, TaskHelper } from '@twilio/flex-ui';
import type { Reservation, Worker } from 'twilio-taskrouter';

import { updateCallTakeoverStatus } from '../services/twilioTaskService';
import { TaskSID } from '../types/twilio';
import { transferModes } from '../states/DomainConstants';
import { canTransferConference } from './transferTaskState';
import { SUPERVISOR_TAKEOVER_NOTIFICATION_ID } from './takeoverReservation';

// Matches the lambda: the server rejects claims on older requests anyway, this just avoids the round trip
export const CALL_TAKEOVER_REQUEST_TTL_MS = 30 * 1000;

export type CallTakeoverRequest = {
  requestedBy: string;
  requestedAt: string;
  originalReservation: string;
  originalCounselor: string;
  status: 'requested' | 'started' | 'failed';
  reason?: string;
};

const isExpired = (request: CallTakeoverRequest, now: number) =>
  now - Date.parse(request.requestedAt) > CALL_TAKEOVER_REQUEST_TTL_MS;

export const isCallTakeoverInProgress = (request: CallTakeoverRequest | undefined, now: number): boolean =>
  Boolean(request && request.status !== 'failed' && !isExpired(request, now));

export const isCallTakeoverRequestForReservation = (
  reservation: Pick<Reservation, 'sid' | 'status' | 'workerSid' | 'task'>,
  now: number,
): boolean => {
  const request: CallTakeoverRequest | undefined = reservation.task.attributes?.takeoverRequest;
  return Boolean(
    request &&
      request.status === 'requested' &&
      reservation.status === 'accepted' &&
      request.originalReservation === reservation.sid &&
      request.requestedBy !== reservation.workerSid &&
      !isExpired(request, now),
  );
};

type Dependencies = {
  getFlexTask: (reservationSid: string) => ITask | undefined;
  transferTask: (payload: unknown) => Promise<unknown>;
  updateStatus: typeof updateCallTakeoverStatus;
  notifyCounselor: () => void;
  now: () => number;
};

const defaultDependencies: Dependencies = {
  getFlexTask: reservationSid => TaskHelper.getTaskByTaskSid(reservationSid) as ITask,
  transferTask: payload => Actions.invokeAction('TransferTask', payload),
  updateStatus: updateCallTakeoverStatus,
  notifyCounselor: () => Notifications.showNotificationSingle(SUPERVISOR_TAKEOVER_NOTIFICATION_ID),
  now: () => Date.now(),
};

const hasOutgoingTransferStarted = async (reservation: Reservation) => {
  const { outgoing } = (await reservation.task.fetchLatestVersion()).transfers ?? {};
  return Boolean(outgoing && outgoing.status !== 'FAILED' && outgoing.status !== 'CANCELED');
};

export const startCallTakeoverIfRequested = async (
  reservation: Reservation,
  dependencies: Dependencies = defaultDependencies,
): Promise<boolean> => {
  if (!isCallTakeoverRequestForReservation(reservation, dependencies.now())) return false;

  const taskSid = reservation.task.sid as TaskSID;
  const { requestedBy }: CallTakeoverRequest = reservation.task.attributes.takeoverRequest;
  const reportFailure = (reason: string) =>
    dependencies.updateStatus({ taskSid, status: 'failed', reason }).catch(error => {
      console.error(`Failed to report failed call take over for task ${taskSid}`, error);
    });

  try {
    // Only one of the counselor's Flex tabs can claim the request, so the call is only transferred once
    await dependencies.updateStatus({ taskSid, status: 'started' });
  } catch (error) {
    console.info(`Call take over for task ${taskSid} not claimed by this client`, error);
    return false;
  }

  const flexTask = dependencies.getFlexTask(reservation.sid);
  // Checked here rather than left to the TransferTask action, which would show an alert to a counselor who didn't ask for the transfer
  if (!flexTask) {
    await reportFailure('The call cannot be transferred: the task cannot be found in flex');
    return false;
  }

  if (!canTransferConference(flexTask)) {
    await reportFailure(
      'The call cannot be transferred: the call is not live, is loading, or has too many participants',
    );
    return false;
  }

  try {
    await dependencies.transferTask({
      task: flexTask,
      targetSid: requestedBy,
      options: { mode: transferModes.cold, initiatingWorkerSid: requestedBy },
    });
  } catch (error) {
    await reportFailure((error as Error)?.message ?? 'Transfer failed');
    return false;
  }

  // The TransferTask action swallows transfer errors, so check TaskRouter directly
  if (!(await hasOutgoingTransferStarted(reservation))) {
    await reportFailure('The call transfer did not start');
    return false;
  }
  dependencies.notifyCounselor();
  return true;
};

/**
 * Watches the counselor's reservations for take over requests, including those made before this client loaded
 */
export const setUpCallTakeoverRequests = (workerClient: Worker) => {
  const watchReservation = (reservation: Reservation) => {
    // This flag is tech debt. We should reimplement call takeover status updates as redux actions and use their associated state to determine if a new takeovers can be started
    let requested = false;
    const startIfRequested = async () => {
      if (requested) {
        console.debug('Call takeover request already started, dropping this request');
        return;
      }
      try {
        requested = true;
        requested = await startCallTakeoverIfRequested(reservation);
      } catch (error) {
        requested = false;
        console.error(`Failed to start call take over for reservation ${reservation.sid}`, error);
      }
    };
    reservation.task.on('updated', startIfRequested);
    startIfRequested();
  };
  workerClient.reservations.forEach(watchReservation);
  workerClient.on('reservationCreated', watchReservation);
};
