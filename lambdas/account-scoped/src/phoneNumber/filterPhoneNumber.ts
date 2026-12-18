/**
 * Copyright (C) 2021-2026 Technology Matters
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
import { getTwilioClient, BYPASS_NUMBERS } from '@tech-matters/twilio-configuration';
import { isErr, newErr, newOk } from '@tech-matters/result-type';
import type { Result } from '@tech-matters/result-type';
import type { AccountScopedHandler, HttpRequest } from '../httpTypes';

/**
 * Which numbers to block. Each flow sends its own rules, since the same helpline can need
 * different rules in different flows (e.g. landlines are fine for a call, but can't receive the
 * post-call SMS survey). A rule that isn't sent isn't applied.
 */
export type PhoneNumberFilterRules = {
  blockHiddenCallerId?: boolean; // Block withheld caller IDs and senders that aren't an E.164 number
  allowedCountries?: string[]; // ISO 3166-1 alpha-2 codes, e.g. 'US'
  blockedLineTypes?: string[]; // Twilio Line Type Intelligence types, e.g. 'nonFixedVoip', 'landline'
  blockedCarriers?: string[]; // Carrier names as Twilio Line Type Intelligence returns them
};

export const BLOCK_REASONS = {
  HIDDEN_CALLER_ID: 'hidden_caller_id',
  COUNTRY_NOT_ALLOWED: 'country_not_allowed',
  LINE_TYPE_BLOCKED: 'line_type_blocked',
  CARRIER_BLOCKED: 'carrier_blocked',
} as const;

export type BlockReason = (typeof BLOCK_REASONS)[keyof typeof BLOCK_REASONS];

// Line data from the Twilio lookup; null when no lookup was needed or it returned nothing
type LineData = {
  countryCode: string | null;
  lineType: string | null;
  carrierName: string | null;
};

export type PhoneNumberFilterResult = LineData & {
  blocked: boolean;
  blockReason: BlockReason | null;
  bypassed: boolean; // The number is on the bypass list, so no rule was applied
};

const E164_PATTERN = /^\+[1-9]\d{1,14}$/;

// What Twilio puts in From when the caller ID is withheld: the word spelled on a keypad
// (ANONYMOUS, RESTRICTED, BLOCKED, UNKNOWN, UNAVAILABLE, EMPTY). Newer calls send 'anonymous'.
// https://support.twilio.com/hc/en-us/articles/223179988-Why-am-I-getting-calls-from-these-strange-numbers
const WITHHELD_CALLER_ID_NUMBERS = [
  '+266696687',
  '+7378742833',
  '+2562533',
  '+8656696',
  '+86282452253',
  '+464',
];

// The line types Twilio Line Type Intelligence returns
const LINE_TYPES = [
  'landline',
  'mobile',
  'fixedVoip',
  'nonFixedVoip',
  'personal',
  'tollFree',
  'premium',
  'sharedCost',
  'uan',
  'voicemail',
  'pager',
  'unknown',
];

const COUNTRY_CODE_PATTERN = /^[A-Za-z]{2}$/;

const NO_LINE_DATA: LineData = { countryCode: null, lineType: null, carrierName: null };

const allowed = (lineData: LineData, bypassed = false): PhoneNumberFilterResult => ({
  blocked: false,
  blockReason: null,
  bypassed,
  ...lineData,
});

const blocked = (
  blockReason: BlockReason,
  lineData: LineData,
): PhoneNumberFilterResult => ({
  blocked: true,
  blockReason,
  bypassed: false,
  ...lineData,
});

const includesIgnoringCase = (values: string[] | undefined, value: string | null) =>
  value !== null &&
  (values ?? []).some(listed => listed.toLowerCase() === value.toLowerCase());

const needsLookup = ({
  allowedCountries,
  blockedLineTypes,
  blockedCarriers,
}: PhoneNumberFilterRules) =>
  Boolean(
    allowedCountries?.length || blockedLineTypes?.length || blockedCarriers?.length,
  );

const findBlockReason = (
  { allowedCountries, blockedLineTypes, blockedCarriers }: PhoneNumberFilterRules,
  { countryCode, lineType, carrierName }: LineData,
): BlockReason | null => {
  if (allowedCountries?.length && !includesIgnoringCase(allowedCountries, countryCode)) {
    return BLOCK_REASONS.COUNTRY_NOT_ALLOWED;
  }
  if (includesIgnoringCase(blockedLineTypes, lineType)) {
    return BLOCK_REASONS.LINE_TYPE_BLOCKED;
  }
  if (includesIgnoringCase(blockedCarriers, carrierName)) {
    return BLOCK_REASONS.CARRIER_BLOCKED;
  }
  return null;
};

/**
 * Applies the rules to the number, in this order: bypass list, hidden caller ID, country, line
 * type, carrier. Only does the (billable) Twilio lookup when a rule needs it.
 * Throws if the lookup fails.
 */
export const filterPhoneNumber = async (
  accountSid: AccountSID,
  from: string,
  rules: PhoneNumberFilterRules,
): Promise<PhoneNumberFilterResult> => {
  if (BYPASS_NUMBERS.includes(from)) {
    console.info(`[${accountSid}] filterPhoneNumber: Allowing a bypass number`);
    return allowed(NO_LINE_DATA, true);
  }

  const isPhoneNumber = E164_PATTERN.test(from);
  const isHidden = !isPhoneNumber || WITHHELD_CALLER_ID_NUMBERS.includes(from);
  if (isHidden && rules.blockHiddenCallerId) {
    console.info(`[${accountSid}] filterPhoneNumber: Blocking a hidden caller ID`);
    return blocked(BLOCK_REASONS.HIDDEN_CALLER_ID, NO_LINE_DATA);
  }
  // Twilio can't look up a sender that isn't a phone number, so the other rules can't apply
  if (!isPhoneNumber) return allowed(NO_LINE_DATA);

  if (!needsLookup(rules)) return allowed(NO_LINE_DATA);

  console.debug(`[SENSITIVE] [${accountSid}] filterPhoneNumber: Looking up ${from}`);
  const client = await getTwilioClient(accountSid);
  const data = await client.lookups.v2
    .phoneNumbers(from)
    .fetch({ fields: 'line_type_intelligence' });

  const lineData: LineData = {
    countryCode: data?.countryCode ?? null,
    lineType: data?.lineTypeIntelligence?.type ?? null,
    carrierName: data?.lineTypeIntelligence?.carrierName ?? null,
  };

  const blockReason = findBlockReason(rules, lineData);
  if (blockReason) {
    console.info(`[${accountSid}] filterPhoneNumber: Blocking number`, {
      blockReason,
      ...lineData,
    });
    return blocked(blockReason, lineData);
  }

  console.debug(`[${accountSid}] filterPhoneNumber: Allowing number`, lineData);
  return allowed(lineData);
};

type InvalidRequest = { statusCode: 400 };

const invalidRequest = (message: string) =>
  newErr<InvalidRequest>({ message, error: { statusCode: 400 } });

const RULE_NAMES: (keyof PhoneNumberFilterRules)[] = [
  'blockHiddenCallerId',
  'allowedCountries',
  'blockedLineTypes',
  'blockedCarriers',
];

/**
 * Reads an optional list of strings from the rules. When isValidItem is given, every item must
 * pass it, so a typo can't silently switch a rule off.
 */
const parseList = (
  rules: Record<string, unknown>,
  name: keyof PhoneNumberFilterRules,
  expected: string,
  isValidItem: (item: string) => boolean = () => true,
): Result<InvalidRequest, string[] | undefined> => {
  const value = rules[name];
  if (value === undefined) return newOk(undefined);
  if (
    !Array.isArray(value) ||
    !value.every(item => typeof item === 'string' && isValidItem(item))
  ) {
    return invalidRequest(`rules.${name} must be a list of ${expected}`);
  }
  return newOk(value);
};

const isLineType = (item: string) =>
  LINE_TYPES.some(lineType => lineType.toLowerCase() === item.toLowerCase());

const parseRules = (rules: unknown): Result<InvalidRequest, PhoneNumberFilterRules> => {
  if (rules === undefined || rules === null) return newOk({});
  if (typeof rules !== 'object' || Array.isArray(rules)) {
    return invalidRequest('rules must be an object');
  }

  const received = rules as Record<string, unknown>;
  const unknownRule = Object.keys(received).find(
    name => !RULE_NAMES.includes(name as keyof PhoneNumberFilterRules),
  );
  if (unknownRule) return invalidRequest(`rules.${unknownRule} is not a known rule`);

  const { blockHiddenCallerId } = received;
  if (blockHiddenCallerId !== undefined && typeof blockHiddenCallerId !== 'boolean') {
    return invalidRequest('rules.blockHiddenCallerId must be a boolean');
  }

  const allowedCountries = parseList(
    received,
    'allowedCountries',
    'two-letter country codes',
    item => COUNTRY_CODE_PATTERN.test(item),
  );
  if (isErr(allowedCountries)) return allowedCountries;
  const blockedLineTypes = parseList(
    received,
    'blockedLineTypes',
    `line types (${LINE_TYPES.join(', ')})`,
    isLineType,
  );
  if (isErr(blockedLineTypes)) return blockedLineTypes;
  const blockedCarriers = parseList(received, 'blockedCarriers', 'strings');
  if (isErr(blockedCarriers)) return blockedCarriers;

  return newOk({
    blockHiddenCallerId,
    allowedCountries: allowedCountries.data,
    blockedLineTypes: blockedLineTypes.data,
    blockedCarriers: blockedCarriers.data,
  });
};

export const filterPhoneNumberHandler: AccountScopedHandler = async (
  { body }: HttpRequest,
  accountSid: AccountSID,
) => {
  const { from, rules } = body ?? {};

  if (!from || typeof from !== 'string') {
    return invalidRequest('from parameter is missing');
  }

  const parsedRules = parseRules(rules);
  if (isErr(parsedRules)) return parsedRules;

  return newOk(await filterPhoneNumber(accountSid, from, parsedRules.data));
};
