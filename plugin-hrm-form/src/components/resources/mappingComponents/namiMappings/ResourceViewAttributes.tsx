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
import { useSelector } from 'react-redux';

import type { ReferrableResource } from '../../../../services/ResourceService';
import { selectLocaleState } from '../../../../states/configuration/selectLocaleState';
import { ResourceAttributesColumn, ResourceAttributesContainer } from '../../styles';
import ResourceAttribute from '../ResourceAttribute';
import ResourceIdCopyButton from '../../ResourceIdCopyButton';
import { convertNAMIResourceAttributes } from './convertNAMIResourceAttributes';

const ResourceViewAttributes: React.FC<{ resource: ReferrableResource }> = ({ resource }) => {
  const { selected: locale } = useSelector(selectLocaleState);
  const [language] = locale.split('-');
  const attributes = convertNAMIResourceAttributes(resource.attributes, language);
  return (
    <ResourceAttributesContainer>
      <ResourceAttributesColumn style={{ flexGrow: 3, paddingLeft: 0, marginLeft: '1px' }}>
        <ResourceIdCopyButton resourceId={resource.id} />
        {attributes.map(({ key, label, value }) => (
          <ResourceAttribute key={key} description={label} isExpandable={key === 'description'}>
            {value}
          </ResourceAttribute>
        ))}
      </ResourceAttributesColumn>
    </ResourceAttributesContainer>
  );
};

export default ResourceViewAttributes;
