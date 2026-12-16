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

import { setUpTransferActions } from '../../transfer/setUpTransferActions';
import { setUpCallTakeoverRequests } from '../../transfer/callTakeoverRequest';

const mockWorkerClient = { on: jest.fn() };

jest.mock('@twilio/flex-ui', () => ({
  Actions: { replaceAction: jest.fn(), addListener: jest.fn() },
  Manager: { getInstance: () => ({ workerClient: mockWorkerClient }) },
  Notifications: { registerNotification: jest.fn() },
  NotificationType: { error: 'error', success: 'success', warning: 'warning' },
  Template: () => null,
}));
jest.mock('../../transfer/callTakeoverRequest', () => ({ setUpCallTakeoverRequests: jest.fn() }));
jest.mock('../../transfer/transferTaskState', () => ({}));
jest.mock('../../fullStory', () => ({}));
jest.mock('../../services/twilioTaskService', () => ({}));
jest.mock('../../conversationListeners', () => ({}));
jest.mock('../../states/contacts/selectContactByTaskSid', () => ({}));
jest.mock('../../transfer/formDataTransfer', () => ({}));
jest.mock('../../transfer/takeoverReservation', () => ({}));
jest.mock('../../states/taskScopedMetadata', () => ({}));

describe('takeover transfer setup', () => {
  it.each([
    [true, 1],
    [false, 0],
    [undefined, 0],
  ])('with enableTakeovers %s installs call listeners %s times', (enableTakeovers, expectedCalls) => {
    jest.clearAllMocks();

    setUpTransferActions({ enableTakeovers } as any);

    expect(setUpCallTakeoverRequests).toHaveBeenCalledTimes(expectedCalls);
    if (expectedCalls) expect(setUpCallTakeoverRequests).toHaveBeenCalledWith(mockWorkerClient);
    expect(mockWorkerClient.on).toHaveBeenCalledWith('reservationCreated', expect.any(Function));
  });
});
