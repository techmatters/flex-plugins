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

import type { Attributes, ReferrableResource } from '../../../../services/ResourceService';
import { getAttributeDataFromList } from '../extractors';

const fieldLabels: Record<string, string> = {
  description: 'Resources-View-Description',
  website: 'Resources-View-Website',
  address: 'Resources-View-Address',
  phone: 'Resources-View-Phone',
  chatLink: 'Resources-View-ChatLink',
  email: 'Resources-View-Email',
  additionalInfo: 'Resources-View-AdditionalInfo',
  category: 'Resources-View-Category',
  subcategory: 'Resources-View-Subcategory',
  aselo: 'Resources-View-Aselo',
  language: 'Resources-View-Language',
  source: 'Resources-View-Source',
  topic: 'Resources-View-Topic',
  mentalHealthConcern: 'Resources-View-MentalHealthConcern',
  mentalHealthDiagnosis: 'Resources-View-MentalHealthDiagnosis',
  audience: 'Resources-View-Audience',
  contentType: 'Resources-View-ContentType',
  postTag: 'Resources-View-PostTag',
};

const labelFor = (key: string) =>
  fieldLabels[key] ??
  `Resources-View-${key
    .replace(/[a-z][A-Z]/g, match => `${match[0]} ${match[1]}`)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase())
    .replaceAll(' ', '')}`;

const readValues = (value: Attributes[string], language: string): string[] => {
  if (Array.isArray(value)) {
    return value
      .map(attribute => {
        const localized = getAttributeDataFromList([attribute], language);
        return (localized?.value ?? localized?.info?.text)?.toString();
      })
      .filter(Boolean);
  }
  if (!value || typeof value !== 'object') {
    return [];
  }
  return Object.values(value).flatMap(nested => readValues(nested, language));
};

export const convertNAMIResourceAttributes = (attributes: Attributes, language = 'en') => {
  if (!attributes || Array.isArray(attributes)) {
    throw new Error('Invalid attributes to convert to NAMI resource');
  }
  return Object.entries(attributes)
    .map(([key, value]) => ({
      key,
      label: labelFor(key),
      value: readValues(value, language).join('\n'),
    }))
    .filter(({ value }) => value);
};

export const getNAMIResourceDescription = (resource: ReferrableResource) =>
  convertNAMIResourceAttributes(resource.attributes, 'en').find(({ key }) => key === 'description')?.value ?? '';
