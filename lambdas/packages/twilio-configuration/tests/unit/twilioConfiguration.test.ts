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

import { getSsmParameter } from '@tech-matters/ssm-cache';
import twilio from 'twilio';
import { getPrivateTwilioClient, getTwilioClient } from '../../src/twilioConfiguration';

jest.mock('@tech-matters/ssm-cache', () => ({ getSsmParameter: jest.fn() }));
jest.mock('twilio', () => ({ __esModule: true, default: jest.fn() }));

const mockGetSsmParameter = getSsmParameter as jest.MockedFunction<
  typeof getSsmParameter
>;
const mockTwilio = twilio as jest.MockedFunction<typeof twilio>;

beforeEach(() => {
  jest.resetAllMocks();
  mockGetSsmParameter.mockResolvedValue('test-token');
  mockTwilio.mockImplementation(
    (accountSid, authToken) => ({ accountSid, authToken }) as any,
  );
});

test('reuses the client for an account without looking up its token again', async () => {
  const client = await getTwilioClient('ACreuse');

  expect(await getTwilioClient('ACreuse')).toBe(client);
  expect(mockGetSsmParameter).toHaveBeenCalledTimes(1);
  expect(mockGetSsmParameter).toHaveBeenCalledWith(
    `/${process.env.NODE_ENV}/twilio/ACreuse/auth_token`,
  );
  expect(mockTwilio).toHaveBeenCalledTimes(1);
  expect(mockTwilio).toHaveBeenCalledWith('ACreuse', 'test-token');
});

test('keeps clients for different accounts separate', async () => {
  const first = await getTwilioClient('ACfirst');
  const second = await getTwilioClient('ACsecond');

  expect(first).not.toBe(second);
  expect(await getTwilioClient('ACfirst')).toBe(first);
  expect(await getTwilioClient('ACsecond')).toBe(second);
  expect(mockTwilio).toHaveBeenCalledTimes(2);
});

test('private clients are always new and do not affect the shared client', async () => {
  const shared = await getTwilioClient('ACprivate');
  const [first, second] = await Promise.all([
    getPrivateTwilioClient('ACprivate'),
    getPrivateTwilioClient('ACprivate'),
  ]);

  expect(first).not.toBe(second);
  expect(first).not.toBe(shared);
  expect(second).not.toBe(shared);
  expect(await getTwilioClient('ACprivate')).toBe(shared);
  expect(mockGetSsmParameter).toHaveBeenCalledTimes(3);
  expect(mockGetSsmParameter).toHaveBeenCalledWith(
    `/${process.env.NODE_ENV}/twilio/ACprivate/auth_token`,
  );
  expect(mockTwilio).toHaveBeenCalledTimes(3);
  expect(mockTwilio).toHaveBeenCalledWith('ACprivate', 'test-token');
});

test('a private client created first is not cached', async () => {
  const privateClient = await getPrivateTwilioClient('ACprivateFirst');
  const shared = await getTwilioClient('ACprivateFirst');

  expect(shared).not.toBe(privateClient);
  expect(await getTwilioClient('ACprivateFirst')).toBe(shared);
  expect(mockGetSsmParameter).toHaveBeenCalledTimes(2);
  expect(mockTwilio).toHaveBeenCalledTimes(2);
});

test('concurrent requests return the first client cached for the account', async () => {
  let resolveFirst!: (token: string) => void;
  let resolveSecond!: (token: string) => void;
  mockGetSsmParameter
    .mockReturnValueOnce(
      new Promise(resolve => {
        resolveFirst = resolve;
      }),
    )
    .mockReturnValueOnce(
      new Promise(resolve => {
        resolveSecond = resolve;
      }),
    );

  const firstRequest = getTwilioClient('ACconcurrent');
  const secondRequest = getTwilioClient('ACconcurrent');
  resolveSecond('second-token');
  const cachedClient = await secondRequest;
  resolveFirst('first-token');

  expect(await firstRequest).toBe(cachedClient);
  expect(await getTwilioClient('ACconcurrent')).toBe(cachedClient);
  expect(mockGetSsmParameter).toHaveBeenCalledTimes(2);
  expect(mockTwilio).toHaveBeenCalledTimes(2);
});

test('does not cache failed token lookups or client creation', async () => {
  mockGetSsmParameter.mockRejectedValueOnce(new Error('lookup failed'));
  mockTwilio.mockImplementationOnce(() => {
    throw new Error('creation failed');
  });

  await expect(getTwilioClient('ACretry')).rejects.toThrow('lookup failed');
  await expect(getTwilioClient('ACretry')).rejects.toThrow('creation failed');
  const client = await getTwilioClient('ACretry');
  expect(await getTwilioClient('ACretry')).toBe(client);
  expect(mockGetSsmParameter).toHaveBeenCalledTimes(3);
  expect(mockTwilio).toHaveBeenCalledTimes(2);
});
