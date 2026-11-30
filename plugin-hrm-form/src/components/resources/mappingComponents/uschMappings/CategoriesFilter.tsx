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
import { Template } from '@twilio/flex-ui';
import { CircularProgress } from '@material-ui/core';

import { FilterOption } from '../../../../states/resources/types';
import { getTemplateStrings } from '../../../../hrmConfig';
import { ResourcesSearchFormFilterHeader, ResourcesSearchFormSettingBox } from '../../styles';
import { CheckboxMultiSelectOptions } from '../CheckboxMultiSelectFilter';

type Props = {
  loading: boolean;
  options: FilterOption[];
  selectedValues: string[];
  onChange: (selectedValues: string[] | undefined) => void;
};

const CategoriesFilter: React.FC<Props> = ({ loading, options, selectedValues, onChange }) => {
  const strings = getTemplateStrings();

  return (
    <ResourcesSearchFormSettingBox>
      <ResourcesSearchFormFilterHeader>
        <Template code="Resources-Search-categories" />
        {selectedValues.length > 0 && (
          <>
            &nbsp;
            <Template code="Resources-Search-categories-SelectedCount" count={selectedValues.length} />
          </>
        )}
        {loading && (
          <CircularProgress
            // MUI's shrink animation freezes when the main thread is busy, making the spinner look stuck
            disableShrink
            size={14}
            style={{ marginLeft: '8px', verticalAlign: 'middle' }}
            aria-label={strings['Resources-Search-categories-Loading']}
          />
        )}
      </ResourcesSearchFormFilterHeader>
      <CheckboxMultiSelectOptions options={options} selectedValues={selectedValues} onChange={onChange} />
    </ResourcesSearchFormSettingBox>
  );
};

CategoriesFilter.displayName = 'CategoriesFilter';

export default CategoriesFilter;
