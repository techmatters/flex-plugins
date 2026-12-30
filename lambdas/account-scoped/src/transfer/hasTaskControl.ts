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
import { Twilio } from 'twilio';
import { getWorkspaceSid } from '@tech-matters/twilio-configuration';
import { AccountSID, TaskSID } from '@tech-matters/twilio-types';
import { getTask } from '../task/getTaskAndReservations';
import { newErr, newOk, Result } from '@tech-matters/result-type';

// TODO: unify with Flex
export type TransferMeta = {
  mode: 'COLD' | 'WARM';
  transferStatus: 'transferring' | 'accepted' | 'rejected';
  sidWithTaskControl: string;
};

export type ChatTransferTaskAttributes = {
  transferMeta?: TransferMeta;
  transferTargetType?: 'worker' | 'queue';
};

const hasTransferStarted = (taskAttributes: ChatTransferTaskAttributes) =>
  Boolean(taskAttributes?.transferMeta);

export const hasTaskControl = async ({
  client,
  taskSid,
  accountSid,
}: {
  client: Twilio;
  taskSid: TaskSID;
  accountSid: AccountSID;
}): Promise<Result<'TaskNotFound', boolean>> => {
  const logPrefix = `[hasTaskControl ${accountSid}/${taskSid}]:`;
  const workspaceSid = await getWorkspaceSid(accountSid);
  const task = await getTask(accountSid, taskSid);
  if (!task) {
    console.warn(
      `${logPrefix} Task not found, returning false since you can't control a non existent task`,
    );
    return newErr({ message: `${logPrefix} Task not found`, error: 'TaskNotFound' });
  }
  const taskAttributes = JSON.parse(task.attributes);
  if (!hasTransferStarted(taskAttributes)) {
    console.debug(`${logPrefix} Yes - Transfer has not started`);
    return newOk(true);
  }
  const reservations = await client.taskrouter.v1.workspaces
    .get(workspaceSid)
    .tasks.get(taskSid)
    .reservations.list();
  const res = Boolean(
    reservations.find(r => r.sid === taskAttributes.transferMeta?.sidWithTaskControl),
  );
  console.debug(
    `hasTaskControl? ${res ? 'Yes' : 'No'} - ${
      taskAttributes.transferMeta?.sidWithTaskControl
    } (taskAttributes.transferMeta?.sidWithTaskControl) IN (${reservations.map(r => r.sid)})`,
  );
  console.debug('hasTaskControl? transferMeta:', taskAttributes.transferMeta);
  return newOk(res);
};
