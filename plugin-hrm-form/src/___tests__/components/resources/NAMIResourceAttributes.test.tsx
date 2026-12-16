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
import '@testing-library/jest-dom/extend-expect';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import {
  convertNAMIResourceAttributes,
  convertNAMIResourceTitle,
  getNAMIDescription,
} from '../../../components/resources/mappingComponents/namiMappings/convertNAMIResourceAttributes';
import NAMIResourcePreviewAttributes from '../../../components/resources/mappingComponents/namiMappings/ResourcePreviewAttributes';
import NAMIResourceViewAttributes from '../../../components/resources/mappingComponents/namiMappings/ResourceViewAttributes';
import NAMIResourceViewHeader from '../../../components/resources/mappingComponents/namiMappings/ResourceViewHeader';
import type { ReferrableResource } from '../../../services/ResourceService';

jest.mock('@twilio/flex-ui', () => ({
  ...jest.requireActual('@twilio/flex-ui'),
  Template: ({ code }: { code: string }) => <span>{code}</span>,
}));

jest.mock('../../../components/resources/ResourceIdCopyButton', () => () => (
  <button type="button" data-testid="copy-id-button">
    Copy ID
  </button>
));

jest.mock('../../../components/resources/mappingComponents/ExpandableAttributeContent', () => ({
  __esModule: true,
  default: ({ content }: { content: string }) => <span>{content}</span>,
}));

const resource: ReferrableResource = {
  id: 'resource-123',
  name: '<p>Example <strong>resource</strong> &amp; support</p>',
  attributes: {
    description: [
      {
        language: 'en',
        value: '<p>Resource <strong>description</strong> &amp; details</p>',
        info: { text: '<p>Resource <strong>description</strong> &amp; details</p>' },
      },
    ],
    website: [{ language: 'en', value: 'https://example.org', info: {} }],
    terms: {
      mentalHealthConcern: {
        '0': [
          { language: 'en', value: 'term-one', info: { name: 'Crisis Intervention' } },
          { language: 'es', value: 'term-one', info: { name: 'Intervención en crisis' } },
        ],
        '1': [
          { language: 'en', value: 'term-two', info: { name: 'Family Support' } },
          { language: 'es', value: 'term-two', info: { name: 'Apoyo familiar' } },
        ],
      },
      audience: {
        '0': [{ language: 'en', value: 'families', info: { name: 'Families' } }],
      },
    },
    topic: {
      '0': [
        { language: 'en', value: 'term-slug', info: { id: 1, name: 'Crisis Support', slug: 'term-slug' } },
        { language: 'es', value: 'term-slug', info: { id: 1, name: 'Apoyo en crisis', slug: 'term-slug' } },
      ],
      '1': [
        { language: 'en', value: 'second-slug', info: { id: 2, name: 'Additional Support', slug: 'second-slug' } },
        { language: 'es', value: 'second-slug', info: { id: 2, name: 'Apoyo adicional', slug: 'second-slug' } },
      ],
    },
    categories: {
      '0': [{ language: 'en', value: 'do-not-display', info: { name: 'Do not display' } }],
    },
    subcategories: {
      '0': [{ language: 'en', value: 'first-slug', info: { name: 'First Subcategory', slug: 'first-slug' } }],
      '1': [{ language: 'en', value: 'second-slug', info: { name: 'Second Subcategory', slug: 'second-slug' } }],
    },
    nami: [{ language: 'en', value: 'NAMI', info: {} }],
  },
};

const renderNAMIResourceView = (locale: string) => {
  const store = createStore(() => ({
    'plugin-hrm-form': { configuration: { locale: { selected: locale } } },
  }));
  return render(
    <Provider store={store}>
      <NAMIResourceViewAttributes resource={resource} />
    </Provider>,
  );
};

describe('NAMI resource attributes', () => {
  test('extracts direct and nested NAMI attributes for the detail view', () => {
    expect(convertNAMIResourceAttributes(resource.attributes)).toStrictEqual([
      { key: 'description', label: 'Resources-View-Description', value: 'Resource description & details' },
      { key: 'website', label: 'Resources-View-Website', value: 'https://example.org' },
      {
        key: 'mentalHealthConcern',
        label: 'Resources-View-MentalHealthConcern',
        value: 'Crisis Intervention, Family Support',
      },
      { key: 'audience', label: 'Resources-View-Audience', value: 'Families' },
      { key: 'topic', label: 'Resources-View-Topic', value: 'Crisis Support, Additional Support' },
      { key: 'subcategories', label: 'Resources-View-Categories', value: 'First Subcategory, Second Subcategory' },
      { key: 'nami', label: 'Resources-View-Nami', value: 'NAMI' },
    ]);
  });

  test('returns the description as plain text for the search preview', () => {
    expect(getNAMIDescription(resource)).toBe('Resource description & details');
  });

  test('converts the resource title from HTML to plain text', () => {
    expect(convertNAMIResourceTitle(resource.name)).toBe('Example resource & support');
  });

  test('shows the description in search results', () => {
    render(<NAMIResourcePreviewAttributes resource={resource} />);

    expect(screen.getByText('Resource description & details')).toBeInTheDocument();
  });

  test('shows all mapped attribute groups on the resource detail page', () => {
    renderNAMIResourceView('en-US');

    expect(screen.getByText('Resources-View-Description')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Website')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-MentalHealthConcern')).toBeInTheDocument();
    expect(screen.getByText('Crisis Intervention, Family Support')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Audience')).toBeInTheDocument();
    expect(screen.getByText('Families')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Topic')).toBeInTheDocument();
    expect(screen.getByText('Crisis Support, Additional Support')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Categories')).toBeInTheDocument();
    expect(screen.getByText('First Subcategory, Second Subcategory')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Nami')).toBeInTheDocument();
    expect(screen.queryByText('Do not display')).not.toBeInTheDocument();
  });

  test('localizes the comma-separated terms using the selected UI language', () => {
    renderNAMIResourceView('es-MX');

    expect(screen.getByText('Intervención en crisis, Apoyo familiar')).toBeInTheDocument();
    expect(screen.getByText('Families')).toBeInTheDocument();
    expect(screen.getByText('Apoyo en crisis, Apoyo adicional')).toBeInTheDocument();
    expect(screen.queryByText('Apoyo en crisis')).not.toBeInTheDocument();
  });

  test('shows the copy ID button opposite the resource title in the header', () => {
    const { getByTestId } = render(<NAMIResourceViewHeader resource={resource} />);
    const title = getByTestId('resource-title');
    const copyButton = getByTestId('copy-id-button');

    expect(title).toHaveTextContent('Example resource & support');
    expect(title.parentElement).toBe(copyButton.parentElement);
    expect(title.parentElement).toHaveStyle({ justifyContent: 'space-between', alignItems: 'center' });
  });
});
