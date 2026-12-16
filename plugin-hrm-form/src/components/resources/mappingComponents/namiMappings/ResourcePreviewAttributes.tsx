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

import type { ReferrableResource } from '../../../../services/ResourceService';
import ExpandableAttributeContent from '../ExpandableAttributeContent';
import { ResourceAttributesColumn } from '../../styles';
import { getNAMIDescription } from './convertNAMIResourceAttributes';
import { PreviewRow } from '../../../search/styles';

const ResourcePreviewAttributes: React.FC<{ resource: ReferrableResource }> = ({ resource }) => {
  const description = getNAMIDescription(resource);
  if (!description) {
    return null;
  }
  return (
    <PreviewRow>
      <ResourceAttributesColumn style={{ paddingLeft: 0, marginLeft: 0, alignSelf: 'baseline' }}>
        <ExpandableAttributeContent expandLinkText="ReadMore" collapseLinkText="ReadLess" content={description} />
      </ResourceAttributesColumn>
    </PreviewRow>
  );
};

export default ResourcePreviewAttributes;
