// Get task as a supervisor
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
import {
  FlexValidatedHandler,
  isSupervisor,
  TokenValidatorResponse,
} from '../validation/flexToken';
import type { AccountSID, TaskSID } from '@tech-matters/twilio-types';
import { isErr, newErr, newOk, Result } from '@tech-matters/result-type';
import type { HttpError } from '../httpTypes';
import { getTwilioClient, getWorkspaceSid } from '@tech-matters/twilio-configuration';
import { newMissingParameterResult } from '../httpErrors';
import type {
  ReservationInstance,
  ReservationStatus,
} from 'twilio/lib/rest/taskrouter/v1/workspace/task/reservation';
import type { TaskInstance } from 'twilio/lib/rest/taskrouter/v1/workspace/task';
import type RestException from 'twilio/lib/base/RestException';

type TaskNotFoundErrorResultPayload = { type: 'TaskNotFoundError' };

// Reservation statuses valid for a worker considered to be an 'owner' of a task
export const VALID_RESERVATION_STATUSES_FOR_TASK_OWNER: ReservationStatus[] = [
  'completed',
  'wrapping',
  'accepted',
];

export const getTask = async (
  accountSid: AccountSID,
  taskSid: TaskSID,
): Promise<TaskInstance | null> => {
  const client = await getTwilioClient(accountSid);
  const workspaceSid = await getWorkspaceSid(accountSid);
  try {
    return await client.taskrouter.v1.workspaces
      .get(workspaceSid)
      .tasks.get(taskSid)
      .fetch();
  } catch (error) {
    const restError = error as RestException;
    if (restError.status === 404) {
      return null;
    }
    throw error;
  }
};

export const getTaskAndReservations = async (
  accountSid: AccountSID,
  taskSid: TaskSID,
  tokenResult: TokenValidatorResponse,
): Promise<
  Result<
    TaskNotFoundErrorResultPayload,
    { task: TaskInstance; reservations: ReservationInstance[] | undefined }
  >
> => {
  const client = await getTwilioClient(accountSid);
  const workspaceSid = await getWorkspaceSid(accountSid);
  const taskContext = client.taskrouter.v1.workspaces
    .get(workspaceSid)
    .tasks.get(taskSid);
  let reservations: ReservationInstance[] | undefined = undefined;
  try {
    reservations = await taskContext.reservations.list();

    if (!reservations?.length) {
      console.info(`No reservations found for task ${taskSid}`);
    } else if (!isSupervisor(tokenResult)) {
      reservations = reservations.filter(
        reservation =>
          (isSupervisor(tokenResult) ||
            reservation.workerSid === tokenResult.worker_sid) &&
          VALID_RESERVATION_STATUSES_FOR_TASK_OWNER.includes(
            reservation.reservationStatus,
          ),
      );
      if (reservations.length === 0) {
        console.info(
          `No reservations found ${isSupervisor(tokenResult) ? 'by supervisor' : `for worker`} ${tokenResult.worker_sid} on task ${taskSid} in any of these states:`,
          VALID_RESERVATION_STATUSES_FOR_TASK_OWNER,
        );
      }
    }
  } catch (err) {
    console.error(`Failed to fetch reservations for task ${taskSid}:`, err);
  }

  const task = await getTask(accountSid, taskSid);
  if (!task)
    return newErr<TaskNotFoundErrorResultPayload>({
      message: `Task with sid ${taskSid} not found`,
      error: { type: 'TaskNotFoundError' } as const,
    });

  return newOk({ task, reservations });
};

export const getTaskAndReservationsHandler: FlexValidatedHandler = async (
  { body: event, tokenResult },
  accountSid,
) => {
  const { taskSid } = event as { taskSid: TaskSID };

  if (taskSid === undefined) {
    return newMissingParameterResult('taskSid');
  }

  const result = await getTaskAndReservations(accountSid, taskSid, tokenResult);

  if (isErr(result)) {
    return newErr<HttpError>({
      message: result.message,
      error: {
        statusCode: 404,
      },
    });
  }
  return result;
};
