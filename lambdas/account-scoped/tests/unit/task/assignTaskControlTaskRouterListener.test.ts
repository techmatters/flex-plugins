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

import { getTwilioClient, getWorkspaceSid } from '@tech-matters/twilio-configuration';
import { newErr, newOk } from '@tech-matters/result-type';
import { TaskInstance } from 'twilio/lib/rest/taskrouter/v1/workspace/task';
import { handleEvent } from '../../../src/task/assignTaskControlTaskRouterListener';
import { patchTaskAttributes } from '../../../src/task/patchTaskAttributes';
import { EventFields } from '../../../src/taskrouter';
import {
  TEST_ACCOUNT_SID,
  TEST_TASK_SID,
  TEST_WORKER_SID,
  TEST_WORKSPACE_SID,
} from '../../testTwilioValues';

jest.mock('@tech-matters/twilio-configuration', () => ({
  getTwilioClient: jest.fn(),
  getWorkspaceSid: jest.fn(),
}));
jest.mock('../../../src/task/patchTaskAttributes', () => ({
  patchTaskAttributes: jest.fn(),
}));

const mockGetTwilioClient = getTwilioClient as jest.MockedFunction<
  typeof getTwilioClient
>;
const mockGetWorkspaceSid = getWorkspaceSid as jest.MockedFunction<
  typeof getWorkspaceSid
>;
const mockPatchTaskAttributes = patchTaskAttributes as jest.MockedFunction<
  typeof patchTaskAttributes
>;
const mockList = jest.fn();
const event = {
  TaskSid: TEST_TASK_SID,
  WorkerSid: TEST_WORKER_SID,
  TaskAttributes: JSON.stringify({
    transferMeta: {
      mode: 'COLD',
      transferStatus: 'transferring',
      originalReservation: 'WRoriginal',
    },
  }),
} as EventFields;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetWorkspaceSid.mockResolvedValue(TEST_WORKSPACE_SID);
  mockGetTwilioClient.mockResolvedValue({
    taskrouter: {
      v1: {
        workspaces: {
          get: () => ({
            tasks: {
              get: () => ({
                reservations: { list: mockList },
              }),
            },
          }),
        },
      },
    },
  } as any);
  mockList.mockResolvedValue([
    { sid: 'WRold', workerSid: TEST_WORKER_SID, reservationStatus: 'completed' },
    { sid: 'WRaccepted', workerSid: TEST_WORKER_SID, reservationStatus: 'accepted' },
  ]);
  mockPatchTaskAttributes.mockResolvedValue(newOk({} as TaskInstance));
});

test('assigns control to the accepted reservation without overwriting current transfer status', async () => {
  await handleEvent(event, TEST_ACCOUNT_SID);

  expect(mockPatchTaskAttributes).toHaveBeenCalledWith(
    TEST_ACCOUNT_SID,
    TEST_TASK_SID,
    expect.any(Function),
    { requireEtag: true },
  );
  const update = mockPatchTaskAttributes.mock.calls[0][2];
  expect(
    update({
      other: 'kept',
      transferMeta: {
        mode: 'COLD',
        originalReservation: 'WRoriginal',
        transferStatus: 'accepted',
      },
    }),
  ).toEqual({
    other: 'kept',
    transferMeta: {
      mode: 'COLD',
      originalReservation: 'WRoriginal',
      transferStatus: 'accepted',
      sidWithTaskControl: 'WRaccepted',
    },
  });
});

test.each([
  ['a newer cold transfer', { mode: 'COLD', originalReservation: 'WRnew' }],
  ['a newer warm transfer', { mode: 'WARM', originalReservation: 'WRoriginal' }],
  ['missing transfer metadata', undefined],
  ['a missing original reservation', { mode: 'COLD' }],
])('does not overwrite control for %s', async (_description, transferMeta) => {
  await handleEvent(event, TEST_ACCOUNT_SID);
  const update = mockPatchTaskAttributes.mock.calls[0][2];
  expect(update({ transferMeta })).toBeNull();
});

test('does not assign control to a historical reservation', async () => {
  mockList.mockResolvedValue([
    { sid: 'WRold', workerSid: TEST_WORKER_SID, reservationStatus: 'completed' },
  ]);
  await handleEvent(event, TEST_ACCOUNT_SID);
  expect(mockPatchTaskAttributes).not.toHaveBeenCalled();
});

test.each([
  ['warm transfer', { transferMeta: { mode: 'WARM', transferStatus: 'transferring' } }],
  ['no transfer metadata', {}],
  ['transfer mode missing', { transferMeta: { transferStatus: 'transferring' } }],
  ['original reservation missing', { transferMeta: { mode: 'COLD' } }],
])('does not assign control for %s', async (_description, attributes) => {
  await handleEvent(
    { ...event, TaskAttributes: JSON.stringify(attributes) },
    TEST_ACCOUNT_SID,
  );
  expect(mockGetTwilioClient).not.toHaveBeenCalled();
  expect(mockPatchTaskAttributes).not.toHaveBeenCalled();
});

test('propagates patch failures', async () => {
  mockPatchTaskAttributes.mockResolvedValue(
    newErr({ message: 'patch failed', error: {} as any }),
  );
  await expect(handleEvent(event, TEST_ACCOUNT_SID)).rejects.toThrow('patch failed');
});
