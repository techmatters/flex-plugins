/**
 * Copyright (C) 2021-2023 Technology Matters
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

import { Actions, Manager, Notifications } from '@twilio/flex-ui';
import type { Reservation } from 'twilio-taskrouter';

import type { CallTakeoverRequest } from './callTakeoverRequest';
import { namespace } from '../states/storeNamespaces';

export const TAKEOVER_SUCCESS_NOTIFICATION_ID = 'TakeOver_SucceededNotification';
export const SUPERVISOR_TAKEOVER_NOTIFICATION_ID = 'Supervisor_TakeOver_Notification';
export const TAKEOVER_FAILED_NOTIFICATION_ID = 'TakeOver_FailedNotification';

// Matches the lambda's request expiry.
export const CALL_TAKEOVER_REQUEST_TTL_MS = 30 * 1000;

type TransferMetadata = {
  initiatingWorkerSid?: string;
  originalTask?: string;
  originalTaskSid?: string;
};

export const isSupervisorTakeoverOfTask = (
  transferMeta: TransferMetadata | undefined,
  taskSid: string,
  workerSid: string,
) => {
  const originalTaskSid = transferMeta?.originalTaskSid ?? transferMeta?.originalTask;
  return Boolean(
    transferMeta?.initiatingWorkerSid && transferMeta.initiatingWorkerSid !== workerSid && originalTaskSid === taskSid,
  );
};

export const notifySupervisorTakeoverIfNeeded = (
  transferMeta: TransferMetadata | undefined,
  taskSid: string,
  workerSid: string,
  notifiedTaskSids: Set<string>,
) => {
  if (notifiedTaskSids.has(taskSid) || !isSupervisorTakeoverOfTask(transferMeta, taskSid, workerSid)) return;

  notifiedTaskSids.add(taskSid);
  Notifications.showNotificationSingle(SUPERVISOR_TAKEOVER_NOTIFICATION_ID);
};

/**
 * A supervisor listening in on a call has a monitoring connection, which would clash with the call they take over
 */
export const stopMonitoringCall = async () => {
  const { task } = Manager.getInstance().store.getState().flex.supervisor.callMonitoring;
  if (task) await Actions.invokeAction('StopMonitoringCall', { task });
};

// Call take overs are transferred from the counselor's client, on the same task, so they're matched on the takeover request instead of initiatedByWorker
const isOwnCallTakeoverReservation = (reservation: Reservation, workerSid: string) => {
  const request: CallTakeoverRequest | undefined = reservation.task.attributes?.takeoverRequest;
  const takeover = Manager.getInstance().store.getState()[namespace]?.taskScopedMetadata?.[reservation.task.sid]
    ?.takeover;
  const clientRequestedAt = takeover?.clientRequestedAt;
  const now = Date.now();
  return Boolean(
    // Takeover state is often stale because of races between updating the takeover request and the reservation being created
    // So it can be 'requested' or 'started' by the time the request comes through
    request &&
      request.status !== 'failed' &&
      request.requestedBy === workerSid &&
      request.originalReservation !== reservation.sid &&
      Number.isFinite(Date.parse(request.requestedAt)) &&
      request.requestedAt !== takeover?.requestedAtBeforeTakeover &&
      takeover?.status !== 'failed' &&
      typeof clientRequestedAt === 'number' &&
      Number.isFinite(clientRequestedAt) &&
      clientRequestedAt <= now &&
      now - clientRequestedAt <= CALL_TAKEOVER_REQUEST_TTL_MS,
  );
};

export const acceptSelfInitiatedTakeover = async (reservation: Reservation) => {
  const { workerClient } = Manager.getInstance();
  const isChatTakeover =
    reservation.task.taskChannelUniqueName === 'chat' &&
    reservation.task.attributes?.transferMeta?.initiatingWorkerSid === workerClient.sid;
  const isCallTakeover = isOwnCallTakeoverReservation(reservation, workerClient.sid);
  if (!isChatTakeover && !isCallTakeover) return;

  if (isCallTakeover) await stopMonitoringCall();
  await Actions.invokeAction('AcceptTask', { sid: reservation.sid });
  Notifications.showNotificationSingle(TAKEOVER_SUCCESS_NOTIFICATION_ID);
  await Actions.invokeAction('SelectTask', { sid: reservation.sid });
};
