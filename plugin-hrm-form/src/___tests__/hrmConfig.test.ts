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

import { getHrmConfig, initializeConfig } from '../hrmConfig';

/* eslint-disable camelcase */
const mockAttributes: Record<string, unknown> = {
  hrm_base_url: 'https://hrm-staging.tl.techmatters.org',
};

jest.mock('hrm-form-definitions', () => ({ buildFormDefinitionsBaseUrlGetter: () => jest.fn() }));
jest.mock('@twilio/flex-ui', () => ({
  Manager: {
    getInstance: () => ({
      user: { identity: 'counselor' },
      serviceConfiguration: { attributes: mockAttributes },
      workerClient: { sid: 'WK-worker', attributes: { roles: [] } },
    }),
  },
}));

describe('takeover configuration', () => {
  it.each([
    [undefined, false],
    [false, false],
    [true, true],
  ])('reads enableTakeovers %s as %s', (configured, expected) => {
    if (configured === undefined) {
      delete mockAttributes.enableTakeovers;
    } else {
      mockAttributes.enableTakeovers = configured;
    }

    initializeConfig();

    expect(getHrmConfig().enableTakeovers).toBe(expected);
  });
});
