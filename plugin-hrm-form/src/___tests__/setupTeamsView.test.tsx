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

import * as Flex from '@twilio/flex-ui';

import { getHrmConfig } from '../hrmConfig';
import { setUpTeamsView } from '../setupTeamsView';

jest.mock('@twilio/flex-ui', () => ({
  Supervisor: { TaskCanvasHeader: { Content: { addWrapper: jest.fn() } } },
}));
jest.mock('../hrmConfig', () => ({
  getAseloFeatureFlags: () => ({}),
  getHrmConfig: jest.fn(),
}));
jest.mock('../components/teamsView/TakeOverTaskButton', () => () => null);
jest.mock('../components/teamsView', () => ({
  setUpSelectAgentColumn: jest.fn(),
  setUpAgentColumn: jest.fn(),
  setUpStatusColumn: jest.fn(),
  setUpSkillsColumn: jest.fn(),
  setUpTeamsViewSorting: jest.fn(),
  setUpTeamsViewFilters: jest.fn(),
  setUpWorkerDirectoryFilters: jest.fn(),
}));

describe('takeover teams view setup', () => {
  it.each([
    [true, 1],
    [false, 0],
    [undefined, 0],
  ])('with enableTakeovers %s adds the wrapper %s times', (enableTakeovers, expectedCalls) => {
    jest.clearAllMocks();
    (getHrmConfig as jest.Mock).mockReturnValue({ enableTakeovers });

    setUpTeamsView();

    expect(Flex.Supervisor.TaskCanvasHeader.Content.addWrapper).toHaveBeenCalledTimes(expectedCalls);
  });
});
