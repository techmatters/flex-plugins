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

import React, { useEffect } from 'react';
import { Template } from '@twilio/flex-ui';
import { AnyAction } from 'redux';
import { useDispatch, useSelector } from 'react-redux';

import type { RootState } from '../../../../states';
import { Column, FormLabel, FormOption, FormSelect, FormSelectWrapper, Row } from '../../../../styles';
import { ResourcesSearchFormFilterHeader, ResourcesSearchFormSettingBox } from '../../styles';
import { updateSearchFormAction } from '../../../../states/resources/search';
import { loadReferenceLocationsAsyncAction } from '../../../../states/resources/referenceLocations';
import { namespace, referrableResourcesBase } from '../../../../states/storeNamespaces';
import { getFilterSelectionState } from '..';
import asyncDispatch from '../../../../states/asyncDispatch';
import {
  NAMIReferenceLocationList,
  NAMIFilterSelections,
} from '../../../../states/resources/filterSelectionState/nami';
import type { FilterOption } from '../../../../states/resources/types';

const NO_SELECTION = '__NO_SELECTION__';

const ResourceSearchFilters: React.FC = () => {
  const dispatch = useDispatch();
  const searchAsyncDispatch = asyncDispatch<AnyAction>(dispatch);
  const { loadReferenceActionFunction } = getFilterSelectionState();
  const { referenceLocations, filterOptions, parameters } = useSelector(
    (state: RootState) => state[namespace][referrableResourcesBase].search,
  );
  const filterSelections = (parameters.filterSelections || {}) as NAMIFilterSelections;

  useEffect(() => {
    const lists = [
      [NAMIReferenceLocationList.Categories, referenceLocations.categoryOptions],
      [NAMIReferenceLocationList.Subcategories, referenceLocations.subcategoryOptions],
    ] as const;
    lists
      .filter(([, options]) => !options?.length)
      .forEach(([list]) => {
        searchAsyncDispatch(
          loadReferenceLocationsAsyncAction({ loadReferenceActionFunction: loadReferenceActionFunction(list) }),
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSelection = (name: keyof NAMIFilterSelections, value: string) => {
    dispatch(
      updateSearchFormAction({
        filterSelections: {
          [name]: value === NO_SELECTION ? undefined : value,
          ...(name === 'category' ? { subcategory: undefined } : {}),
        },
      }),
    );
  };

  const dropdown = (name: keyof NAMIFilterSelections, options: FilterOption<string | number>[]) => (
    <Column style={{ width: '50%', maxWidth: '250px', gap: '4px' }}>
      <FormLabel htmlFor={`nami-${name}`}>
        <Template code={name === 'category' ? 'Category' : 'Subcategory'} />
      </FormLabel>
      <FormSelectWrapper style={{ width: '100%' }}>
        <FormSelect
          id={`nami-${name}`}
          name={name}
          value={filterSelections[name] ?? NO_SELECTION}
          onChange={({ target: { value } }) => updateSelection(name, value)}
          style={{ width: '100%' }}
          disabled={name === 'subcategory' && !filterSelections.category}
        >
          {(options || []).map(({ value, label }) => (
            <FormOption key={value ?? NO_SELECTION} value={value ?? NO_SELECTION}>
              {label ?? value}
            </FormOption>
          ))}
        </FormSelect>
      </FormSelectWrapper>
    </Column>
  );

  return (
    <Column>
      <ResourcesSearchFormSettingBox>
        <ResourcesSearchFormFilterHeader>
          <Template code="Resources-Search-categories" />
        </ResourcesSearchFormFilterHeader>
        <Row
          data-testid="nami-category-filters"
          style={{ marginTop: '10px', marginBottom: '10px', gap: '60px', justifyContent: 'space-evenly' }}
        >
          {dropdown('category', filterOptions.category || [])}
          {dropdown('subcategory', filterOptions.subcategory || [])}
        </Row>
      </ResourcesSearchFormSettingBox>
    </Column>
  );
};

export default ResourceSearchFilters;
