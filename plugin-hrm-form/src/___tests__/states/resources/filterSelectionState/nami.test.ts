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

import { getDistinctStringAttributes } from '../../../../services/ResourceService';
import {
  handleLoadReferenceLocationsAsyncActionFulfilled,
  handlerUpdateSearchFormAction,
  loadReferenceActionFunction,
  NAMIReferenceLocationList,
} from '../../../../states/resources/filterSelectionState/nami';
import type { ReferrableResourceSearchState } from '../../../../states/resources/search';

jest.mock('../../../../services/ResourceService');

const mockGetDistinctStringAttributes = getDistinctStringAttributes as jest.MockedFunction<
  typeof getDistinctStringAttributes
>;

const createSearchState = (overrides: Partial<ReferrableResourceSearchState> = {}): ReferrableResourceSearchState =>
  ({
    referenceLocations: {
      categoryOptions: [
        { value: 'Housing', label: 'Housing services' },
        { value: 'Health', label: 'Health services' },
      ],
      subcategoryOptions: [
        { value: 'Housing/Shelter', label: 'Shelter services' },
        { value: 'Housing/Food', label: 'Food services' },
        { value: 'Health/Counselling', label: 'Counselling' },
      ],
    },
    filterOptions: {},
    parameters: { filterSelections: {}, generalSearchTerm: '', pageSize: 5 },
    currentPage: 0,
    suggesters: {},
    status: 0,
    results: [],
    ...overrides,
  } as ReferrableResourceSearchState);

describe('NAMI filter selection state', () => {
  beforeEach(() => mockGetDistinctStringAttributes.mockReset());

  test('loads category options using the info label', async () => {
    mockGetDistinctStringAttributes.mockResolvedValue([
      { value: 'Housing', info: { label: 'Housing services' }, language: 'en' },
    ]);

    await expect(loadReferenceActionFunction(NAMIReferenceLocationList.Categories)()).resolves.toStrictEqual({
      list: NAMIReferenceLocationList.Categories,
      options: [{ value: 'Housing', label: 'Housing services' }],
    });
    expect(getDistinctStringAttributes).toHaveBeenCalledWith({ key: 'categories' });
  });

  test('loads subcategories with their full path as the value and label from info', async () => {
    mockGetDistinctStringAttributes.mockResolvedValue([
      { value: 'Housing/Shelter', info: { label: 'Shelter services' }, language: 'en' },
    ]);

    await expect(loadReferenceActionFunction(NAMIReferenceLocationList.Subcategories)()).resolves.toStrictEqual({
      list: NAMIReferenceLocationList.Subcategories,
      options: [{ value: 'Housing/Shelter', label: 'Shelter services' }],
    });
    expect(getDistinctStringAttributes).toHaveBeenCalledWith({ key: 'subcategories' });
  });

  test('falls back to info.name and then the value when a label is unavailable', async () => {
    mockGetDistinctStringAttributes.mockResolvedValue([
      { value: 'Housing/Shelter', info: { name: 'Shelter name' }, language: 'en' },
      { value: 'Housing/Food', language: 'en' },
    ]);

    await expect(loadReferenceActionFunction(NAMIReferenceLocationList.Subcategories)()).resolves.toStrictEqual({
      list: NAMIReferenceLocationList.Subcategories,
      options: [
        { value: 'Housing/Food', label: 'Food' },
        { value: 'Housing/Shelter', label: 'Shelter name' },
      ],
    });
  });

  test('filters available subcategories by selected category', () => {
    const state = createSearchState();
    const nextState = handlerUpdateSearchFormAction(state, {
      payload: { filterSelections: { category: 'Housing' } },
    });

    expect(nextState.filterOptions.subcategory).toStrictEqual([
      { label: '', value: undefined },
      { value: 'Housing/Shelter', label: 'Shelter services' },
      { value: 'Housing/Food', label: 'Food services' },
    ]);
  });

  test('clears a subcategory when the selected category changes', () => {
    const state = createSearchState({
      parameters: {
        filterSelections: { category: 'Housing', subcategory: 'Housing/Shelter' },
        generalSearchTerm: '',
        pageSize: 5,
      },
    });
    const nextState = handlerUpdateSearchFormAction(state, {
      payload: { filterSelections: { category: 'Health' } },
    });

    expect(nextState.parameters.filterSelections).toStrictEqual({ category: 'Health' });
    expect(nextState.filterOptions.subcategory).toStrictEqual([
      { label: '', value: undefined },
      { value: 'Health/Counselling', label: 'Counselling' },
    ]);
  });

  test('updates category and subcategory reference options independently', () => {
    const state = createSearchState({ referenceLocations: {} });
    const nextState = handleLoadReferenceLocationsAsyncActionFulfilled(state, {
      payload: {
        list: NAMIReferenceLocationList.Categories,
        options: [{ value: 'Housing', label: 'Housing services' }],
      },
    });

    expect(nextState.referenceLocations.categoryOptions).toStrictEqual([
      { value: 'Housing', label: 'Housing services' },
    ]);
    expect(nextState.referenceLocations.subcategoryOptions).toBeUndefined();
  });
});
