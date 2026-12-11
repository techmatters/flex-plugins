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

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/extend-expect';

import '../../mockGetConfig';
import CategoriesFilter from '../../../components/resources/mappingComponents/uschMappings/CategoriesFilter';

jest.mock('@twilio/flex-ui', () => ({
  ...jest.requireActual('@twilio/flex-ui'),
  Template: ({ code, count }: { code: string; count?: number }) => (
    <span>{count === undefined ? code : `${code}:${count}`}</span>
  ),
}));

const options = [
  { value: 'Food', label: 'Food' },
  { value: 'Food Banks', label: 'Food Banks' },
  { value: 'Housing', label: 'Housing' },
];

const renderFilter = (selectedValues: string[] = [], { loading = false }: { loading?: boolean } = {}) => {
  const onChange = jest.fn();
  render(<CategoriesFilter loading={loading} options={options} selectedValues={selectedValues} onChange={onChange} />);
  return onChange;
};

const header = () => screen.getByText('Resources-Search-categories').parentElement;

describe('USCH CategoriesFilter', () => {
  test('header shows how many categories are selected', () => {
    renderFilter(['Food', 'Housing']);

    expect(header()).toHaveTextContent('Resources-Search-categories-SelectedCount:2');
  });

  test('header does not show a count when no categories are selected', () => {
    renderFilter();

    expect(header()).not.toHaveTextContent('Resources-Search-categories-SelectedCount');
  });

  test('shows a spinner while the categories are loading', () => {
    renderFilter([], { loading: true });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  test('does not show a spinner once the categories are loaded', () => {
    renderFilter();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  test('shows every category', () => {
    renderFilter();

    options.forEach(({ label }) => expect(screen.getByLabelText(label)).toBeInTheDocument());
  });

  test('selecting a category adds it to the existing selections', () => {
    const onChange = renderFilter(['Housing']);

    fireEvent.click(screen.getByLabelText('Food'));

    expect(onChange).toHaveBeenCalledWith(['Housing', 'Food']);
  });
});
