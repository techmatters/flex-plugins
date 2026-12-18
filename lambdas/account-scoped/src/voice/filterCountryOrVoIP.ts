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

import type { AccountSID } from '@tech-matters/twilio-types';
import { newErr, newOk } from '@tech-matters/result-type';
import type { AccountScopedHandler, HttpRequest } from '../httpTypes';
import { BLOCK_REASONS, filterPhoneNumber } from '../phoneNumber/filterPhoneNumber';
import type {
  BlockReason,
  PhoneNumberFilterRules,
} from '../phoneNumber/filterPhoneNumber';

// The rules this route has always applied (usnm's)
const USNM_RULES: PhoneNumberFilterRules = {
  blockHiddenCallerId: true,
  allowedCountries: ['US'],
  blockedLineTypes: ['fixedVoip', 'nonFixedVoip'],
  blockedCarriers: ['HD Carrier LLC', 'Onvoy Spectrum', 'Onvoy Spectrum, LLC'],
};

// The block reasons this route has always returned, which the usnm flows split on
const LEGACY_BLOCK_REASONS: Record<BlockReason, string> = {
  [BLOCK_REASONS.HIDDEN_CALLER_ID]: 'hidden_caller_id',
  [BLOCK_REASONS.COUNTRY_NOT_ALLOWED]: 'non_us_country',
  [BLOCK_REASONS.LINE_TYPE_BLOCKED]: 'voip',
  [BLOCK_REASONS.CARRIER_BLOCKED]: 'blocked_carrier',
};

/**
 * @deprecated Use the phoneNumber/filter route, which takes the rules in the request.
 * Kept until the usnm voice and SMS flows have moved over.
 */
export const filterCountryOrVoIPHandler: AccountScopedHandler = async (
  { body }: HttpRequest,
  accountSid: AccountSID,
) => {
  const { from } = body ?? {};

  if (!from) {
    return newErr({
      message: 'from parameter is missing',
      error: { statusCode: 400 },
    });
  }

  const { blocked, blockReason } = await filterPhoneNumber(accountSid, from, USNM_RULES);

  return blocked && blockReason
    ? newOk({ blockIncoming: true, blockReason: LEGACY_BLOCK_REASONS[blockReason] })
    : newOk({ blockIncoming: false });
};
