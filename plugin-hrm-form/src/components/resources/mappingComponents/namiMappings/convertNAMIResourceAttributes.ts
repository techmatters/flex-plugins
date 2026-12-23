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

import { convert } from 'html-to-text';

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
  subcategory: 'Resources-View-Categories',
  subcategories: 'Resources-View-Categories',
  aselo: 'Resources-View-Aselo',
  language: 'Resources-View-Language',
  source: 'Resources-View-Source',
  topic: 'Resources-View-Topic',
  terms: 'Resources-View-Terms',
  mentalHealthConcern: 'Resources-View-MentalHealthConcern',
  mentalHealthDiagnosis: 'Resources-View-MentalHealthDiagnosis',
  audience: 'Resources-View-Audience',
  contentType: 'Resources-View-ContentType',
  postTag: 'Resources-View-PostTag',
  nami: 'Resources-View-Nami',
};

const termAttributes = new Set([
  'aselo',
  'language',
  'source',
  'topic',
  'terms',
  'mentalHealthConcern',
  'mentalHealthDiagnosis',
  'audience',
  'contentType',
  'postTag',
  'subcategory',
  'subcategories',
]);

const labelFor = (key: string) =>
  fieldLabels[key] ??
  `Resources-View-${key
    .replace(/[a-z][A-Z]/g, match => `${match[0]} ${match[1]}`)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase())
    .replaceAll(' ', '')}`;

const readValues = (value: Attributes[string], language: string, useInfoName = false): string[] => {
  if (Array.isArray(value)) {
    const localized = getAttributeDataFromList(value, language);
    return value
      .filter(item => item?.language === localized?.language)
      .flatMap(item => {
        const result = useInfoName
          ? item?.info?.label ?? item?.info?.name ?? item?.value
          : item?.value ?? item?.info?.text;
        return result ? [result.toString()] : [];
      });
  }
  if (!value || typeof value !== 'object') {
    return [];
  }
  return Object.values(value).flatMap(nested => readValues(nested, language, useInfoName));
};

export const convertNAMIResourceAttributes = (attributes: Attributes, language = 'en') => {
  if (!attributes || Array.isArray(attributes)) {
    throw new Error('Invalid attributes to convert to NAMI resource');
  }
  return Object.entries(attributes)
    .flatMap<[string, Attributes[string]]>(([key, value]) =>
      key === 'terms' && !Array.isArray(value) ? Object.entries(value) : [[key, value]],
    )
    .filter(([key]) => key.toLowerCase() !== 'categories')
    .map(([key, value]) => ({
      key,
      label: labelFor(key),
      value:
        key === 'description'
          ? convert(readValues(value, language).join('\n'), { wordwrap: false })
          : readValues(value, language, termAttributes.has(key)).join(termAttributes.has(key) ? ', ' : '\n'),
    }))
    .filter(({ value }) => value);
};

export const convertNAMIResourceTitle = (title: ReferrableResource['name']) =>
  convert(title ?? '', { wordwrap: false });

export const getNAMIDescription = (resource: ReferrableResource) =>
  convertNAMIResourceAttributes(resource.attributes, 'en').find(({ key }) => key === 'description')?.value ?? '';
