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

import twilio from 'twilio';
import { isErr, isOk, newErr, newOk } from '@tech-matters/result-type';
import { getTwilioClient, getWorkspaceSid } from '@tech-matters/twilio-configuration';
import {
  requestCallTakeoverHandler,
  TAKEOVER_REQUEST_TTL_MS,
  updateCallTakeoverStatusHandler,
} from '../../../src/transfer/callTakeover';
import { patchTaskAttributes } from '../../../src/task/patchTaskAttributes';
import { withAvailableWorkerForTask } from '../../../src/task/assignSpecificTask';
import { FlexValidatedHttpRequest } from '../../../src/validation/flexToken';
import { HttpError } from '../../../src/httpTypes';
import { RecursivePartial } from '../RecursivePartial';
import { TEST_ACCOUNT_SID, TEST_WORKSPACE_SID } from '../../testTwilioValues';

jest.mock('@tech-matters/twilio-configuration', () => ({
  getTwilioClient: jest.fn(),
  getWorkspaceSid: jest.fn(),
  getConversationsTransferWorkflow: jest.fn(),
}));

jest.mock('../../../src/task/patchTaskAttributes', () => ({
  patchTaskAttributes: jest.fn(),
}));

jest.mock('../../../src/task/assignSpecificTask', () => ({
  ...jest.requireActual('../../../src/task/assignSpecificTask'),
  withAvailableWorkerForTask: jest.fn(),
}));

const mockWithAvailableWorkerForTask = withAvailableWorkerForTask as jest.MockedFunction<
  typeof withAvailableWorkerForTask
>;
const mockGetTwilioClient = getTwilioClient as jest.MockedFunction<
  typeof getTwilioClient
>;
const mockGetWorkspaceSid = getWorkspaceSid as jest.MockedFunction<
  typeof getWorkspaceSid
>;
const mockPatchTaskAttributes = patchTaskAttributes as jest.MockedFunction<
  typeof patchTaskAttributes
>;

const TASK_SID = 'WTcall';
const COUNSELOR_SID = 'WKcounselor';
const SUPERVISOR_SID = 'WKsupervisor';
const ORIGINAL_RESERVATION_SID = 'WRoriginal';
const NOW = new Date('2026-11-17T10:00:00.000Z');

const newRequest = (
  body: Record<string, unknown>,
  workerSid: string,
  roles: string[] = ['agent'],
): FlexValidatedHttpRequest =>
  ({ body, tokenResult: { worker_sid: workerSid, roles } }) as FlexValidatedHttpRequest;

const pendingRequest = (overrides: Record<string, unknown> = {}) => ({
  requestedBy: SUPERVISOR_SID,
  requestedAt: NOW.toISOString(),
  originalReservation: ORIGINAL_RESERVATION_SID,
  originalCounselor: COUNSELOR_SID,
  status: 'requested',
  ...overrides,
});

const expectHttpError = (result: any, statusCode: number) => {
  expect(isErr(result)).toBe(true);
  expect((result.error as HttpError).statusCode).toBe(statusCode);
};

let currentAttributes: Record<string, any>;
let taskChannelUniqueName: string;
let reservations: { sid: string; reservationStatus: string; workerSid: string }[];
let supervisorAvailable: boolean;
let supervisorAttributes: Record<string, unknown>;

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['performance'] }).setSystemTime(NOW);
  jest.clearAllMocks();
  currentAttributes = {};
  taskChannelUniqueName = 'voice';
  supervisorAvailable = true;
  supervisorAttributes = {};
  reservations = [
    {
      sid: ORIGINAL_RESERVATION_SID,
      reservationStatus: 'accepted',
      workerSid: COUNSELOR_SID,
    },
  ];
  const taskContext = {
    fetch: jest.fn(async () => ({
      sid: TASK_SID,
      taskChannelUniqueName,
      attributes: JSON.stringify(currentAttributes),
    })),
    reservations: { list: jest.fn(async () => reservations) },
  };
  const mockClient: RecursivePartial<twilio.Twilio> = {
    taskrouter: {
      v1: {
        workspaces: {
          get: () => ({
            tasks: { get: () => taskContext },
            workers: {
              get: () => ({
                fetch: jest.fn(async () => ({
                  available: supervisorAvailable,
                  attributes: JSON.stringify(supervisorAttributes),
                })),
                workerChannels: {
                  get: () => ({
                    fetch: jest.fn(async () => ({
                      availableCapacityPercentage: 100,
                      configuredCapacity: 1,
                    })),
                  }),
                },
              }),
            },
          }),
        },
      },
    },
  };
  mockGetTwilioClient.mockResolvedValue(mockClient as twilio.Twilio);
  mockGetWorkspaceSid.mockResolvedValue(TEST_WORKSPACE_SID);
  mockPatchTaskAttributes.mockImplementation(async (_accountSid, _taskSid, update) => {
    currentAttributes = update(currentAttributes) ?? currentAttributes;
    return newOk(undefined) as any;
  });
  mockWithAvailableWorkerForTask.mockImplementation(
    async (_accountSid, _worker, _info, assign) => assign(),
  );
});

afterEach(() => {
  jest.useRealTimers();
});

describe('requestCallTakeoverHandler', () => {
  const requestTakeover = () =>
    requestCallTakeoverHandler(
      newRequest({ taskSid: TASK_SID }, SUPERVISOR_SID, ['supervisor']),
      TEST_ACCOUNT_SID,
    );
  const POLL_INTERVAL_MS = 1000;
  const flushPromises = () =>
    new Promise(resolve => jest.requireActual('timers').setImmediate(resolve));
  const advanceTimers = async (ms: number): Promise<void> => {
    await flushPromises();
    if (ms <= 0) return;
    jest.advanceTimersByTime(Math.min(ms, POLL_INTERVAL_MS));
    await advanceTimers(ms - POLL_INTERVAL_MS);
  };

  test('records a takeover request against the accepted reservation', async () => {
    const result = requestTakeover();
    await advanceTimers(0);

    expect(mockPatchTaskAttributes).toHaveBeenCalledWith(
      TEST_ACCOUNT_SID,
      TASK_SID,
      expect.any(Function),
      { requireEtag: true },
    );
    expect(currentAttributes.takeoverRequest).toStrictEqual(pendingRequest());

    reservations.push({
      sid: 'WRsupervisor',
      reservationStatus: 'accepted',
      workerSid: SUPERVISOR_SID,
    });
    await advanceTimers(POLL_INTERVAL_MS);
    expect(isOk(await result)).toBe(true);
  });

  test('missing taskSid - returns 400', async () => {
    const result = await requestCallTakeoverHandler(
      newRequest({}, SUPERVISOR_SID, ['supervisor']),
      TEST_ACCOUNT_SID,
    );
    expectHttpError(result, 400);
  });

  test('non voice task - returns 400', async () => {
    taskChannelUniqueName = 'chat';
    expectHttpError(await requestTakeover(), 400);
    expect(mockPatchTaskAttributes).not.toHaveBeenCalled();
  });

  test('no accepted reservation - returns 400', async () => {
    reservations = [];
    expectHttpError(await requestTakeover(), 400);
  });

  test('task already assigned to the supervisor - returns 400', async () => {
    reservations[0].workerSid = SUPERVISOR_SID;
    expectHttpError(await requestTakeover(), 400);
  });

  test('supervisor online - waits for acceptance without changing their availability', async () => {
    const result = requestTakeover();
    await advanceTimers(0);

    expect(mockWithAvailableWorkerForTask).not.toHaveBeenCalled();

    reservations.push({
      sid: 'WRsupervisor',
      reservationStatus: 'accepted',
      workerSid: SUPERVISOR_SID,
    });
    await advanceTimers(POLL_INTERVAL_MS);
    expect(isOk(await result)).toBe(true);
  });

  test('supervisor made available for another take over - returns 409', async () => {
    supervisorAttributes = { waitingForSpecificTask: true };

    expectHttpError(await requestTakeover(), 409);
    expect(mockPatchTaskAttributes).not.toHaveBeenCalled();
    expect(mockWithAvailableWorkerForTask).not.toHaveBeenCalled();
  });

  describe('supervisor offline', () => {
    const trackSettled = (promise: Promise<unknown>) => {
      const tracker = { settled: false };
      promise.finally(() => {
        tracker.settled = true;
      });
      return tracker;
    };

    beforeEach(() => {
      supervisorAvailable = false;
    });

    test('kept available for this task only, until they accept the call', async () => {
      const result = requestTakeover();
      const tracker = trackSettled(result);
      await advanceTimers(5 * POLL_INTERVAL_MS);

      expect(mockWithAvailableWorkerForTask).toHaveBeenCalledWith(
        TEST_ACCOUNT_SID,
        { sid: SUPERVISOR_SID },
        { reason: 'takeover', taskSid: TASK_SID, originalTaskSid: TASK_SID },
        expect.any(Function),
      );
      expect(currentAttributes.takeoverRequest).toStrictEqual(pendingRequest());
      expect(tracker.settled).toBe(false);

      reservations.push({
        sid: 'WRsupervisor',
        reservationStatus: 'accepted',
        workerSid: SUPERVISOR_SID,
      });
      await advanceTimers(POLL_INTERVAL_MS);

      expect(isOk(await result)).toBe(true);
    });

    test('stops waiting when the request is marked failed', async () => {
      const result = requestTakeover();
      const tracker = trackSettled(result);
      await advanceTimers(POLL_INTERVAL_MS);
      expect(tracker.settled).toBe(false);

      currentAttributes.takeoverRequest.status = 'failed';
      await advanceTimers(POLL_INTERVAL_MS);

      expectHttpError(await result, 409);
    });

    test('stops waiting when the request expires', async () => {
      const result = requestTakeover();
      const tracker = trackSettled(result);
      await advanceTimers(TAKEOVER_REQUEST_TTL_MS);
      expect(tracker.settled).toBe(false);

      await advanceTimers(2 * POLL_INTERVAL_MS);

      expectHttpError(await result, 409);
    });

    test('request not recorded - returns the error without waiting', async () => {
      currentAttributes = { takeoverRequest: pendingRequest() };
      expectHttpError(await requestTakeover(), 409);
    });

    test('supervisor already waiting for another task - returns 500', async () => {
      mockWithAvailableWorkerForTask.mockRejectedValueOnce(
        new Error('Worker WKsupervisor is already waiting for a specific task'),
      );
      expectHttpError(await requestTakeover(), 500);
      expect(mockPatchTaskAttributes).not.toHaveBeenCalled();
    });
  });

  test('two accepted reservations (warm transfer) - returns 409', async () => {
    reservations.push({
      sid: 'WRtarget',
      reservationStatus: 'accepted',
      workerSid: 'WKtarget',
    });
    expectHttpError(await requestTakeover(), 409);
  });

  test('cold transfer started from the accepted reservation - returns 409', async () => {
    currentAttributes = {
      transferMeta: {
        transferStatus: 'accepted',
        originalReservation: ORIGINAL_RESERVATION_SID,
      },
    };
    expectHttpError(await requestTakeover(), 409);
  });

  test('transfer metadata left by an earlier transfer - records the request', async () => {
    currentAttributes = {
      transferMeta: { transferStatus: 'accepted', originalReservation: 'WRearlier' },
    };
    const result = requestTakeover();
    await advanceTimers(0);

    expect(currentAttributes.takeoverRequest.status).toBe('requested');
    currentAttributes.takeoverRequest.status = 'failed';
    await advanceTimers(POLL_INTERVAL_MS);
    expectHttpError(await result, 409);
  });

  test('fresh pending request - returns 409', async () => {
    currentAttributes = { takeoverRequest: pendingRequest() };
    expectHttpError(await requestTakeover(), 409);
  });

  test('fresh started request - returns 409', async () => {
    currentAttributes = { takeoverRequest: pendingRequest({ status: 'started' }) };
    expectHttpError(await requestTakeover(), 409);
  });

  test('expired started request - replaced with a new one', async () => {
    currentAttributes = {
      takeoverRequest: pendingRequest({
        status: 'started',
        requestedAt: new Date(NOW.getTime() - TAKEOVER_REQUEST_TTL_MS - 1).toISOString(),
      }),
    };
    const result = requestTakeover();
    await advanceTimers(0);

    expect(currentAttributes.takeoverRequest).toStrictEqual(pendingRequest());
    currentAttributes.takeoverRequest.status = 'failed';
    await advanceTimers(POLL_INTERVAL_MS);
    expectHttpError(await result, 409);
  });

  test('expired or failed request - replaced with a new one', async () => {
    currentAttributes = {
      takeoverRequest: pendingRequest({
        requestedBy: 'WKother',
        requestedAt: new Date(NOW.getTime() - TAKEOVER_REQUEST_TTL_MS - 1).toISOString(),
      }),
    };
    let result = requestTakeover();
    await advanceTimers(0);

    expect(currentAttributes.takeoverRequest).toStrictEqual(pendingRequest());
    currentAttributes.takeoverRequest.status = 'failed';
    await advanceTimers(POLL_INTERVAL_MS);
    expectHttpError(await result, 409);

    currentAttributes = { takeoverRequest: pendingRequest({ status: 'failed' }) };
    result = requestTakeover();
    await advanceTimers(0);

    expect(currentAttributes.takeoverRequest).toStrictEqual(
      pendingRequest({
        requestedAt: new Date(NOW.getTime() + POLL_INTERVAL_MS).toISOString(),
      }),
    );
    currentAttributes.takeoverRequest.status = 'failed';
    await advanceTimers(POLL_INTERVAL_MS);
    expectHttpError(await result, 409);
  });

  test('patch fails - returns 500', async () => {
    mockPatchTaskAttributes.mockResolvedValue(
      newErr({ message: 'boom', error: new Error('boom') }) as any,
    );
    expectHttpError(await requestTakeover(), 500);
  });
});

describe('updateCallTakeoverStatusHandler', () => {
  const updateStatus = (body: Record<string, unknown>, workerSid = COUNSELOR_SID) =>
    updateCallTakeoverStatusHandler(
      newRequest({ taskSid: TASK_SID, ...body }, workerSid),
      TEST_ACCOUNT_SID,
    );

  beforeEach(() => {
    currentAttributes = { other: 'kept', takeoverRequest: pendingRequest() };
  });

  test('counselor claims a pending request', async () => {
    expect(
      isOk(await updateStatus({ status: 'started', requestedAt: NOW.toISOString() })),
    ).toBe(true);
    expect(currentAttributes).toStrictEqual({
      other: 'kept',
      takeoverRequest: pendingRequest({ status: 'started' }),
    });
  });

  test('does not claim a newer request using a stale event', async () => {
    expectHttpError(
      await updateStatus({ status: 'started', requestedAt: '2020-01-01T00:00:00Z' }),
      409,
    );
    expect(currentAttributes.takeoverRequest.status).toBe('requested');
  });

  test('second claim (e.g. another Flex tab) - returns 409', async () => {
    await updateStatus({ status: 'started' });
    expectHttpError(await updateStatus({ status: 'started' }), 409);
  });

  test('claiming an expired request - returns 409', async () => {
    jest.setSystemTime(NOW.getTime() + TAKEOVER_REQUEST_TTL_MS + 1);
    expectHttpError(await updateStatus({ status: 'started' }), 409);
  });

  test('counselor reports a failure with a reason', async () => {
    await updateStatus({ status: 'started' });
    expect(isOk(await updateStatus({ status: 'failed', reason: 'too many' }))).toBe(true);
    expect(currentAttributes.takeoverRequest).toStrictEqual(
      pendingRequest({ status: 'failed', reason: 'too many' }),
    );
  });

  test('requesting supervisor can mark the request failed', async () => {
    expect(isOk(await updateStatus({ status: 'failed' }, SUPERVISOR_SID))).toBe(true);
    expect(currentAttributes.takeoverRequest.status).toBe('failed');
  });

  test('requesting supervisor cannot start the request - returns 403', async () => {
    expectHttpError(await updateStatus({ status: 'started' }, SUPERVISOR_SID), 403);
  });

  test('another worker - returns 403', async () => {
    expectHttpError(await updateStatus({ status: 'failed' }, 'WKother'), 403);
  });

  test('already failed - returns 409', async () => {
    await updateStatus({ status: 'failed' });
    expectHttpError(await updateStatus({ status: 'failed' }), 409);
  });

  test('no request - returns 409', async () => {
    currentAttributes = {};
    expectHttpError(await updateStatus({ status: 'started' }), 409);
  });

  test('invalid status - returns 400', async () => {
    expectHttpError(await updateStatus({ status: 'requested' }), 400);
    expect(mockPatchTaskAttributes).not.toHaveBeenCalled();
  });
});
