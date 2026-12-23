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

/* eslint-disable global-require */
/* eslint-disable import/no-dynamic-require */
import { registerTaskRouterEventHandler } from '../taskrouter/taskrouterEventHandler';
import { RESERVATION_ACCEPTED } from '../taskrouter/eventTypes';
import type { EventFields } from '../taskrouter';
import { AccountSID, TaskSID, WorkerSID } from '@tech-matters/twilio-types';
import { getWorkspaceSid, getTwilioClient } from '@tech-matters/twilio-configuration';
import { isErr } from '@tech-matters/result-type';
import { patchTaskAttributes } from './patchTaskAttributes';

const assignTaskControlForTransfer = async (
  accountSid: AccountSID,
  workerSid: WorkerSID,
  taskSid: TaskSID,
  originalReservation: string,
) => {
  const client = await getTwilioClient(accountSid);
  const taskContext = client.taskrouter.v1.workspaces
    .get(await getWorkspaceSid(accountSid))
    .tasks.get(taskSid);
  const reservations = await taskContext.reservations.list();
  const thisWorkersReservation = reservations.find(
    r => r.workerSid === workerSid && r.reservationStatus === 'accepted',
  );
  if (thisWorkersReservation) {
    const result = await patchTaskAttributes(
      accountSid,
      taskSid,
      currentAttributes => {
        const current = currentAttributes.transferMeta;
        if (
          current?.mode !== 'COLD' ||
          current.originalReservation !== originalReservation
        ) {
          return null;
        }
        return {
          ...currentAttributes,
          transferMeta: {
            ...current,
            sidWithTaskControl: thisWorkersReservation.sid,
          },
        };
      },
      { requireEtag: true },
    );
    if (isErr(result)) throw new Error(result.message);
  } else
    console.warn(
      `Could not find reservation on task ${taskSid} for worker ${workerSid}, even though they are accepting the task. Cannot set sidWithTaskControl to complete transfer.`,
    );
};

export const handleEvent = async (
  {
    TaskAttributes: taskAttributesString,
    TaskSid: taskSid,
    WorkerSid: workerSid,
  }: EventFields,
  accountSid: AccountSID,
): Promise<void> => {
  console.debug(
    'Assigning task control for transferred task on reservation accepted handler invoke',
    taskSid,
  );
  const taskAttributes = taskAttributesString ? JSON.parse(taskAttributesString) : {};
  const { transferMeta } = taskAttributes;

  if (transferMeta?.mode === 'COLD' && transferMeta.originalReservation) {
    await assignTaskControlForTransfer(
      accountSid,
      workerSid,
      taskSid,
      transferMeta.originalReservation,
    );
  }
};

registerTaskRouterEventHandler([RESERVATION_ACCEPTED], handleEvent);
