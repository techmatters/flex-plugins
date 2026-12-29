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

import '../../mockFlexUi';
import '../../mockGetConfig';
import { populateCounselors } from '../../../services/twilioWorkerService';
import { initialState, reduce } from '../../../states/configuration/reducer';
import { newPopulateCounselorsAsyncAction } from '../../../states/configuration/populateCounselors';

jest.mock('../../../services/twilioWorkerService', () => ({
  populateCounselors: jest.fn(),
}));

const mockedPopulateCounselors = populateCounselors as jest.MockedFunction<typeof populateCounselors>;

describe('populateCounselors async action', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('fetches counselors and stores them sorted with a sid-to-name hash', async () => {
    const counselors = [
      { sid: '2', fullName: 'B' },
      { sid: '1', fullName: 'A' },
    ];
    mockedPopulateCounselors.mockResolvedValue(counselors);

    const action = newPopulateCounselorsAsyncAction();
    const payload = await action.payload;
    const result = reduce(initialState, newPopulateCounselorsAsyncAction.fulfilled(payload));

    expect(mockedPopulateCounselors).toHaveBeenCalledTimes(1);
    expect(result.counselors).toStrictEqual({
      list: [
        { sid: '1', fullName: 'A' },
        { sid: '2', fullName: 'B' },
      ],
      hash: { '1': 'A', '2': 'B' },
    });
    expect(counselors).toStrictEqual([
      { sid: '2', fullName: 'B' },
      { sid: '1', fullName: 'A' },
    ]);
  });

  test('keeps current state and logs the error when fetching counselors fails', () => {
    const state = {
      ...initialState,
      counselors: {
        list: [{ sid: 'existing', fullName: 'Existing' }],
        hash: { existing: 'Existing' },
      },
    };
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();

    const result = reduce(state, newPopulateCounselorsAsyncAction.rejected(new Error('Failed to load')));

    expect(result).toStrictEqual(state);
    expect(errorSpy).toHaveBeenCalledWith('Failed to load');

    errorSpy.mockRestore();
  });
});
