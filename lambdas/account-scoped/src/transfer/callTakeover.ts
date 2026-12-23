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
 * Supervisor 'take over' of call tasks.
 *
 * Voice tasks can only be transferred with the TaskRouter SDK, using the token of the worker assigned the task.
 * So a supervisor can't transfer the call themselves: instead they record a takeover request on the task,
 * and the assigned counselor's Flex client picks it up and starts a cold transfer to the supervisor.
 */

import { TaskSID, WorkerSID } from '@tech-matters/twilio-types';
import { getTwilioClient, getWorkspaceSid } from '@tech-matters/twilio-configuration';
import { isErr, newOk } from '@tech-matters/result-type';
import { FlexValidatedHandler } from '../validation/flexToken';
import { newHttpErrorResult, newMissingParameterResult } from '../httpErrors';
import { patchTaskAttributes } from '../task/patchTaskAttributes';
import { validateChannelIfWorker } from './validateChannelIfWorker';
import { isWaitingForTask, withAvailableWorkerForTask } from '../task/assignSpecificTask';
import type { TaskContext } from 'twilio/lib/rest/taskrouter/v1/workspace/task';

// After this long, a request can no longer be started or block a new one
export const TAKEOVER_REQUEST_TTL_MS = 30 * 1000;

export type TakeoverRequestStatus = 'requested' | 'started' | 'failed';

export type TakeoverRequest = {
  requestedBy: WorkerSID;
  requestedAt: string;
  originalReservation: string;
  originalCounselor: WorkerSID;
  status: TakeoverRequestStatus;
  reason?: string;
};

class CallTakeoverError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
  }
}

const isExpired = (request: TakeoverRequest, now: number) =>
  now - Date.parse(request.requestedAt) > TAKEOVER_REQUEST_TTL_MS;

// A started request that really led to a transfer is caught by the reservation / transferMeta checks,
// so it can expire too: that way a transfer that failed without being reported can't block the task forever
export const isTakeoverRequestInProgress = (
  request: TakeoverRequest | undefined,
  now: number,
): boolean => Boolean(request && request.status !== 'failed' && !isExpired(request, now));

const isTransferInProgress = (
  attributes: Record<string, any>,
  acceptedReservationSid: string,
) => {
  const transferMeta = attributes.transferMeta;
  return (
    transferMeta?.transferStatus === 'transferring' ||
    (transferMeta?.transferStatus === 'accepted' &&
      transferMeta.originalReservation === acceptedReservationSid)
  );
};

const patchTakeoverRequest = async (
  accountSid: Parameters<typeof patchTaskAttributes>[0],
  taskSid: TaskSID,
  updateRequest: (attributes: Record<string, any>) => TakeoverRequest,
) => {
  try {
    const patchResult = await patchTaskAttributes(
      accountSid,
      taskSid,
      attributes => ({ ...attributes, takeoverRequest: updateRequest(attributes) }),
      { requireEtag: true },
    );
    if (isErr(patchResult)) {
      return newHttpErrorResult(patchResult.message, 500);
    }
    return newOk({});
  } catch (err) {
    if (err instanceof CallTakeoverError) {
      return newHttpErrorResult(err.message, err.statusCode);
    }
    return newHttpErrorResult(err as Error, 500);
  }
};

const CALL_TAKEOVER_POLL_INTERVAL_MS = 1000;

type CallTakeoverOutcome = 'accepted' | 'failed' | 'expired';

const waitForPoll = () =>
  new Promise(resolve => setTimeout(resolve, CALL_TAKEOVER_POLL_INTERVAL_MS));

const waitForCallTakeoverOutcome = async (
  task: Pick<TaskContext, 'fetch' | 'reservations'>,
  supervisorSid: WorkerSID,
): Promise<CallTakeoverOutcome> => {
  const [{ attributes }, reservations] = await Promise.all([
    task.fetch(),
    task.reservations.list(),
  ]);
  if (
    reservations.some(
      reservation =>
        reservation.workerSid === supervisorSid &&
        reservation.reservationStatus === 'accepted',
    )
  ) {
    return 'accepted';
  }
  const request: TakeoverRequest | undefined = JSON.parse(attributes).takeoverRequest;
  if (!request || request.requestedBy !== supervisorSid || request.status === 'failed') {
    return 'failed';
  }
  if (isExpired(request, Date.now())) {
    return 'expired';
  }
  await waitForPoll();
  return waitForCallTakeoverOutcome(task, supervisorSid);
};

/**
 * Called by a supervisor: records a takeover request on a call task assigned to another worker.
 * If the supervisor is offline, they are made available for this task only until the take over ends.
 */
export const requestCallTakeoverHandler: FlexValidatedHandler = async (
  { body, tokenResult },
  accountSid,
) => {
  const { taskSid } = body as { taskSid?: TaskSID };

  const logPrefix = `[CallTakeover function:requestCallTakeoverHandler ${accountSid}/${taskSid}']:`;
  if (!taskSid) {
    return newMissingParameterResult('taskSid');
  }
  const supervisorSid = tokenResult.worker_sid as WorkerSID;

  const client = await getTwilioClient(accountSid);
  const workspace = client.taskrouter.v1.workspaces.get(
    await getWorkspaceSid(accountSid),
  );
  const [task, reservations] = await Promise.all([
    workspace.tasks.get(taskSid).fetch(),
    workspace.tasks.get(taskSid).reservations.list(),
  ]);

  console.debug(
    `${logPrefix} Found task and ${reservations.length} reservations`,
    reservations,
  );

  if (task.taskChannelUniqueName !== 'voice') {
    return newHttpErrorResult(`Task ${taskSid} is not a call task`, 400);
  }
  const acceptedReservations = reservations.filter(
    reservation => reservation.reservationStatus === 'accepted',
  );
  if (acceptedReservations.length === 0) {
    return newHttpErrorResult(`Task ${taskSid} has no accepted reservation`, 400);
  }
  // More than one accepted reservation means a warm transfer is in progress
  if (acceptedReservations.length > 1) {
    return newHttpErrorResult('A transfer is already active for this task', 409);
  }
  const [acceptedReservation] = acceptedReservations;
  if (acceptedReservation.workerSid === supervisorSid) {
    return newHttpErrorResult(`Task ${taskSid} is already assigned to you`, 400);
  }

  const supervisorValidation = await validateChannelIfWorker({
    accountSid,
    targetSid: supervisorSid,
    transferTargetType: 'worker',
    taskChannelUniqueName: 'voice',
    channelType: 'voice',
    isTakeover: true,
  });
  if (isErr(supervisorValidation)) {
    return newHttpErrorResult(supervisorValidation.message, 400);
  }

  const recordRequest = () =>
    patchTakeoverRequest(accountSid, taskSid, attributes => {
      if (isTransferInProgress(attributes, acceptedReservation.sid)) {
        console.warn(`${logPrefix} A transfer is already active for this task`);
        throw new CallTakeoverError('A transfer is already active for this task', 409);
      }
      if (isTakeoverRequestInProgress(attributes.takeoverRequest, Date.now())) {
        console.warn(`${logPrefix} A take over is already active for this task`);
        throw new CallTakeoverError('A take over is already active for this task', 409);
      }
      return {
        requestedBy: supervisorSid,
        requestedAt: new Date().toISOString(),
        originalReservation: acceptedReservation.sid,
        originalCounselor: acceptedReservation.workerSid as WorkerSID,
        status: 'requested',
      };
    });

  const requestAndAwaitOutcome = async () => {
    const recordResult = await recordRequest();
    if (isErr(recordResult)) return recordResult;
    const outcome = await waitForCallTakeoverOutcome(
      workspace.tasks.get(taskSid),
      supervisorSid,
    );
    console.info(
      `${logPrefix} Call take over by ${supervisorValidation.data.type === 'worker' && supervisorValidation.data.worker.available ? 'available' : 'offline'} supervisor ${supervisorSid} ended: ${outcome}`,
    );
    return outcome === 'accepted'
      ? recordResult
      : newHttpErrorResult(`Call take over ${outcome}`, 409);
  };

  if (supervisorValidation.data.type === 'worker') {
    // A supervisor made available for another take over looks online, but taking this shortcut would
    // let that take over's cleanup set them back offline and reject this one's reservation
    if (isWaitingForTask(JSON.parse(supervisorValidation.data.worker.attributes))) {
      console.warn(
        `${logPrefix} Worker ${supervisorValidation.data.worker.sid} is already waiting for a specific task`,
      );
      return newHttpErrorResult(
        `Worker ${supervisorValidation.data.worker.sid} is already waiting for a specific task`,
        409,
      );
    }
    try {
      if (supervisorValidation.data.worker.available) {
        // If the worker is already available don't try to effect a status change but still await the outcome
        return await requestAndAwaitOutcome();
      }
      // The counselor's client transfers the call asynchronously, so keep the offline supervisor
      // available (and only routable this task) until the takeover has been accepted, failed or expired
      return await withAvailableWorkerForTask(
        accountSid,
        { sid: supervisorSid },
        { reason: 'takeover', taskSid, originalTaskSid: taskSid },
        requestAndAwaitOutcome,
      );
    } catch (err) {
      return newHttpErrorResult(err as Error, 500);
    }
  }

  console.info(
    `${logPrefix} Unsupported transfer type for call takeovers: ${supervisorValidation.data.type}`,
  );
  return newHttpErrorResult(
    `Unsupported transfer type for call takeovers: ${supervisorValidation.data.type}`,
    400,
  );
};

type UpdateStatusBody = {
  taskSid?: TaskSID;
  status?: Exclude<TakeoverRequestStatus, 'requested'>;
  reason?: string;
  requestedAt?: string;
};

/**
 * Called by the counselor's client to claim a request ('started') or report it couldn't be done ('failed').
 * The requesting supervisor can also mark it 'failed', e.g. when it isn't picked up in time.
 * Claiming uses the task ETag, so only one of the counselor's Flex tabs can start the transfer.
 */
export const updateCallTakeoverStatusHandler: FlexValidatedHandler = async (
  { body, tokenResult },
  accountSid,
) => {
  const { taskSid, status, reason, requestedAt } = body as UpdateStatusBody;
  const logPrefix = `[CallTakeover function:updateCallTakeoverStatusHandler ${accountSid}/${taskSid} target status: ${status}, reason '${reason}']:`;
  if (!taskSid) {
    console.warn(`${logPrefix} Missing task sid`);
    return newMissingParameterResult('taskSid');
  }
  if (status !== 'started' && status !== 'failed') {
    console.warn(`${logPrefix} Invalid take over status`);
    return newHttpErrorResult(`Invalid take over status: ${status}`, 400);
  }
  const callerSid = tokenResult.worker_sid;
  console.debug(`${logPrefix} Valid request, attempting to update status`);
  return patchTakeoverRequest(accountSid, taskSid, attributes => {
    const request: TakeoverRequest | undefined = attributes.takeoverRequest;
    if (!request) {
      console.warn(`${logPrefix} No take over request`);
      throw new CallTakeoverError(`Task ${taskSid} has no take over request`, 409);
    }
    const isCounselor = callerSid === request.originalCounselor;
    const isRequestingSupervisor = callerSid === request.requestedBy;
    if (!isCounselor && !(status === 'failed' && isRequestingSupervisor)) {
      console.warn(
        `${logPrefix} Unauthorized: only the counselor assigned the task can update this take over`,
        request,
      );
      throw new CallTakeoverError(
        'Unauthorized: only the counselor assigned the task can update this take over',
        403,
      );
    }
    if (status === 'started') {
      if (requestedAt && request.requestedAt !== requestedAt) {
        throw new CallTakeoverError('Take over request has changed', 409);
      }
      if (request.status !== 'requested') {
        console.warn(`${logPrefix} Take over already started or failed`, request);
        throw new CallTakeoverError('Take over already started or failed', 409);
      }
      if (isExpired(request, Date.now())) {
        console.warn(`${logPrefix} Take over request has expired`, request);
        throw new CallTakeoverError('Take over request has expired', 409);
      }
    } else if (request.status === 'failed') {
      console.warn(`${logPrefix} Take over already failed`, request);
      throw new CallTakeoverError('Take over already failed', 409);
    }
    console.info(`${logPrefix} Update successful from`, request);
    return { ...request, status, ...(reason ? { reason } : {}) };
  });
};
