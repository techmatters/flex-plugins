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

import {
  convertNAMIResourceAttributes,
  getNAMIResourceDescription,
} from '../../../components/resources/mappingComponents/namiMappings/convertNAMIResourceAttributes';
import NAMIResourcePreviewAttributes from '../../../components/resources/mappingComponents/namiMappings/ResourcePreviewAttributes';
import NAMIResourceViewAttributes from '../../../components/resources/mappingComponents/namiMappings/ResourceViewAttributes';
import type { ReferrableResource } from '../../../services/ResourceService';

jest.mock('@twilio/flex-ui', () => ({
  ...jest.requireActual('@twilio/flex-ui'),
  Template: ({ code }: { code: string }) => <span>{code}</span>,
}));

jest.mock('../../../components/resources/ResourceIdCopyButton', () => () => null);

jest.mock('../../../components/resources/mappingComponents/ExpandableAttributeContent', () => ({
  __esModule: true,
  default: ({ content }: { content: string }) => <span>{content}</span>,
}));

const resource: ReferrableResource = {
  id: 'resource-123',
  name: 'Example resource',
  attributes: {
    description: [{ language: 'en', value: 'Resource description', info: { text: 'Resource description' } }],
    website: [{ language: 'en', value: 'https://example.org', info: {} }],
    topic: {
      '0': [{ language: 'en', value: 'Crisis support', info: { name: 'Crisis support' } }],
    },
  },
};

describe('NAMI resource attributes', () => {
  test('extracts direct and nested NAMI attributes for the detail view', () => {
    expect(convertNAMIResourceAttributes(resource.attributes)).toStrictEqual([
      { key: 'description', label: 'Resources-View-Description', value: 'Resource description' },
      { key: 'website', label: 'Resources-View-Website', value: 'https://example.org' },
      { key: 'topic', label: 'Resources-View-Topic', value: 'Crisis support' },
    ]);
  });

  test('returns the description for the search preview', () => {
    expect(getNAMIResourceDescription(resource)).toBe('Resource description');
  });

  test('shows the description in search results', () => {
    render(<NAMIResourcePreviewAttributes resource={resource} />);

    expect(screen.getByText('Resource description')).toBeInTheDocument();
  });

  test('shows all mapped attribute groups on the resource detail page', () => {
    render(<NAMIResourceViewAttributes resource={resource} />);

    expect(screen.getByText('Resources-View-Description')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Website')).toBeInTheDocument();
    expect(screen.getByText('Resources-View-Topic')).toBeInTheDocument();
    expect(screen.getByText('Crisis support')).toBeInTheDocument();
  });
});
