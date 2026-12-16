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

import React from 'react';
import { render, screen } from '@testing-library/react';

import TakeOverTaskButton from '../../../components/teamsView/TakeOverTaskButton';
import { getHrmConfig } from '../../../hrmConfig';

jest.mock('@twilio/flex-ui', () => ({
  Template: ({ code }) => <>{code}</>,
  withTaskContext: component => component,
  TaskHelper: { isCallTask: task => task.isCall },
}));
jest.mock('@material-ui/core/Tooltip', () => ({ children }) => children);
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: selector => selector({}),
}));
jest.mock('../../../hrmConfig', () => ({ getHrmConfig: jest.fn() }));
jest.mock('../../../styles/buttons', () => ({
  DestructiveButton: ({ children }) => <button type="button">{children}</button>,
}));
jest.mock('../../../design-system/modals/ConfirmDialog', () => ({ ConfirmDialog: () => null }));
jest.mock('../../../states/contacts/selectContactByTaskSid', () => () => ({}));
jest.mock('../../../states/contacts/selectContactSaveStatus', () => ({ selectIsContactCreating: () => false }));
jest.mock('../../../states/taskScopedMetadata', () => ({ selectTakeover: () => undefined }));
jest.mock('../../../states/asyncDispatch', () => () => jest.fn());
jest.mock('../../../states/contacts/saveContact', () => ({}));
jest.mock('../../../transfer/transferTaskState', () => ({ isTransferring: () => false }));
jest.mock('../../../transfer/callTakeoverRequest', () => ({
  CALL_TAKEOVER_REQUEST_TTL_MS: 1000,
  isCallTakeoverInProgress: () => false,
}));

describe('takeover button configuration', () => {
  it.each([
    [true, true, true],
    [true, false, true],
    [false, true, false],
    [false, false, false],
    [undefined, true, false],
    [undefined, false, false],
  ])('with enableTakeovers %s and isCall %s, visible is %s', (enableTakeovers, isCall, visible) => {
    (getHrmConfig as jest.Mock).mockReturnValue({ enableTakeovers, isSupervisor: true, workerSid: 'WK-worker' });
    const task = { taskSid: 'WT-task', taskStatus: 'assigned', isCall };

    render(<TakeOverTaskButton task={task as any} />);

    expect(Boolean(screen.queryByText('MonitorTaskCanvas-Header-TakeoverButtonLabel'))).toBe(visible);
  });
});
