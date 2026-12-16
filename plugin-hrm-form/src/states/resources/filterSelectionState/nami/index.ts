/* eslint-disable import/no-unused-modules */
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

import type { ReferrableResourceSearchState, SearchSettings } from '../../search';
import type { FilterOption } from '../../types';
import { dedupAndSort, LoadReferenceActionFunction, ReferenceLocationState } from '../../referenceLocations';
import { getDistinctStringAttributes } from '../../../../services/ResourceService';

export type NAMIReferenceLocationState = {
  categoryOptions: FilterOption[];
  subcategoryOptions: FilterOption[];
};

export const referenceLocationsInitialState: NAMIReferenceLocationState = {
  categoryOptions: [],
  subcategoryOptions: [],
};

export const enum NAMIReferenceLocationList {
  Categories = 'categories',
  Subcategories = 'subcategories',
}

export type NAMIFilterOptions = {
  category: FilterOption[];
  subcategory: FilterOption[];
};

const initialFilterOptions: NAMIFilterOptions = {
  category: [],
  subcategory: [],
};

export type NAMIFilterSelections = {
  category?: string;
  subcategory?: string;
};

const getFilterOptionsBasedOnSelections = (
  filterSelections: NAMIFilterSelections = {},
  { categoryOptions, subcategoryOptions }: ReferenceLocationState = {},
): NAMIFilterOptions => ({
  ...initialFilterOptions,
  category: [{ label: '', value: undefined }, ...(categoryOptions || [])],
  subcategory: [
    { label: '', value: undefined },
    ...(subcategoryOptions || []).filter(({ value }) =>
      filterSelections.category ? value.startsWith(`${filterSelections.category}/`) : false,
    ),
  ],
});

const ensureFilterSelectionsAreValid = (
  filterSelections: NAMIFilterSelections = {},
  filterOptions: NAMIFilterOptions = initialFilterOptions,
): NAMIFilterSelections => ({
  ...Object.fromEntries(
    Object.entries({
      category: filterOptions.category.find(({ value }) => value === filterSelections.category)?.value,
      subcategory: filterOptions.subcategory.find(({ value }) => value === filterSelections.subcategory)?.value,
    }).filter(([, value]) => value !== undefined),
  ),
});

export const loadReferenceActionFunction = (list: string): LoadReferenceActionFunction => async () => {
  const keys: Record<string, string> = {
    [NAMIReferenceLocationList.Categories]: 'categories',
    [NAMIReferenceLocationList.Subcategories]: 'subcategories',
  };
  const attributes = await getDistinctStringAttributes({ key: keys[list] ?? list });
  const options = attributes.map(({ value, info }) => ({
    label:
      info?.label ??
      info?.name ??
      (list === NAMIReferenceLocationList.Subcategories ? value.split('/').slice(1).join('/') : value),
    value,
  }));
  return { list, options: dedupAndSort(options) };
};

export const handlerUpdateSearchFormAction = (
  state: ReferrableResourceSearchState,
  { payload }: { payload: SearchSettings },
) => {
  const filterSelections = {
    ...state.parameters.filterSelections,
    ...payload.filterSelections,
  } as NAMIFilterSelections;
  const updatedFilterOptions = getFilterOptionsBasedOnSelections(filterSelections, state.referenceLocations);
  return {
    ...state,
    filterOptions: updatedFilterOptions,
    parameters: {
      ...state.parameters,
      ...payload,
      filterSelections: ensureFilterSelectionsAreValid(filterSelections, updatedFilterOptions),
    },
  };
};

export const handleLoadReferenceLocationsAsyncActionFulfilled = (
  state: ReferrableResourceSearchState,
  { payload }: { payload: { list: string; options: FilterOption[] } },
): ReferrableResourceSearchState => {
  const referenceLocations = {
    ...state.referenceLocations,
    ...(payload.list === NAMIReferenceLocationList.Categories ? { categoryOptions: payload.options } : {}),
    ...(payload.list === NAMIReferenceLocationList.Subcategories ? { subcategoryOptions: payload.options } : {}),
  };
  const filterOptions = getFilterOptionsBasedOnSelections(state.parameters.filterSelections, referenceLocations);
  return {
    ...state,
    filterOptions,
    parameters: {
      ...state.parameters,
      filterSelections: ensureFilterSelectionsAreValid(state.parameters.filterSelections, filterOptions),
    },
    referenceLocations,
  };
};
