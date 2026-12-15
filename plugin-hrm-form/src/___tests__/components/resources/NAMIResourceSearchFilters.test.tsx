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

import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureMockStore from 'redux-mock-store';
import promiseMiddleware from 'redux-promise-middleware';
import '@testing-library/jest-dom/extend-expect';

import { namespace, referrableResourcesBase } from '../../../states/storeNamespaces';
import ResourceSearchFilters from '../../../components/resources/mappingComponents/namiMappings/ResourceSearchFilters';

jest.mock('@twilio/flex-ui', () => ({
  ...jest.requireActual('@twilio/flex-ui'),
  Template: ({ code }: { code: string }) => <span>{code}</span>,
}));

jest.mock('../../../components/resources/mappingComponents', () => ({
  getFilterSelectionState: () => ({
    loadReferenceActionFunction: (list: string) => () => Promise.resolve({ list, options: [] }),
  }),
}));

jest.mock('../../../states/resources/search', () => ({
  updateSearchFormAction: jest.fn(),
}));

jest.mock('../../../states/resources/referenceLocations', () => ({
  loadReferenceLocationsAsyncAction: jest.fn(),
}));

jest.mock('../../../states/resources/filterSelectionState/nami', () => ({
  NAMIReferenceLocationList: { Categories: 'categories', Subcategories: 'subcategories' },
}));

test('displays the category and subcategory dropdowns side by side and centered', () => {
  const store = configureMockStore([promiseMiddleware])({
    [namespace]: {
      [referrableResourcesBase]: {
        search: {
          referenceLocations: {
            categoryOptions: [{ value: 'health', label: 'Health' }],
            subcategoryOptions: [{ value: 'health/mental', label: 'Mental health' }],
          },
          filterOptions: {
            category: [{ value: 'health', label: 'Health' }],
            subcategory: [{ value: 'health/mental', label: 'Mental health' }],
          },
          parameters: { filterSelections: {} },
        },
      },
    },
  });

  render(
    <Provider store={store}>
      <ResourceSearchFilters />
    </Provider>,
  );

  const filters = screen.getByTestId('nami-category-filters');
  expect(filters).toHaveStyle({ justifyContent: 'space-evenly', gap: '60px' });
  expect(filters.children).toHaveLength(2);
  expect(filters.children[0]).toHaveStyle({ width: '50%', maxWidth: '250px' });
  expect(filters.children[1]).toHaveStyle({ width: '50%', maxWidth: '250px' });
});
