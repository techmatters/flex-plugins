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

import { BYPASS_NUMBERS, getTwilioClient } from '@tech-matters/twilio-configuration';
import { isErr, isOk } from '@tech-matters/result-type';
import { filterPhoneNumberHandler } from '../../../src/phoneNumber/filterPhoneNumber';
import type { HttpRequest } from '../../../src/httpTypes';
import { TEST_ACCOUNT_SID } from '../../testTwilioValues';

jest.mock('@tech-matters/twilio-configuration', () => ({
  BYPASS_NUMBERS: ['+12064083885'],
  getTwilioClient: jest.fn(),
}));

const mockGetTwilioClient = getTwilioClient as jest.MockedFunction<
  typeof getTwilioClient
>;

const TEST_US_NUMBER = '+12025551234';

const USNM_RULES = {
  blockHiddenCallerId: true,
  allowedCountries: ['US'],
  blockedLineTypes: ['fixedVoip', 'nonFixedVoip'],
  blockedCarriers: ['HD Carrier LLC'],
};

const createMockRequest = (body: any): HttpRequest => ({
  method: 'POST',
  headers: {},
  path: '/test',
  query: {},
  body,
});

type LookupData = {
  countryCode?: string;
  lineTypeIntelligence?: { type?: string; carrierName?: string } | null;
};

const mockLookup = (data: LookupData) => {
  const fetch = jest.fn().mockResolvedValue(data);
  mockGetTwilioClient.mockResolvedValue({
    lookups: { v2: { phoneNumbers: jest.fn().mockReturnValue({ fetch }) } },
  } as any);
  return fetch;
};

const filter = async (body: any) => {
  const result = await filterPhoneNumberHandler(
    createMockRequest(body),
    TEST_ACCOUNT_SID,
  );
  if (!isOk(result)) throw new Error(`Expected success, got ${result.message}`);
  return result.data;
};

describe('filterPhoneNumberHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('invalid requests', () => {
    test.each([
      [{}, 'from parameter is missing'],
      [{ from: 12025551234 }, 'from parameter is missing'],
      [{ from: TEST_US_NUMBER, rules: 'US' }, 'rules must be an object'],
      [{ from: TEST_US_NUMBER, rules: ['US'] }, 'rules must be an object'],
      [
        { from: TEST_US_NUMBER, rules: { blockHiddenCallerId: 'true' } },
        'rules.blockHiddenCallerId must be a boolean',
      ],
      [
        { from: TEST_US_NUMBER, rules: { blockedLinetypes: ['landline'] } },
        'rules.blockedLinetypes is not a known rule',
      ],
      [
        { from: TEST_US_NUMBER, rules: { allowedCountries: 'US' } },
        'rules.allowedCountries must be a list of two-letter country codes',
      ],
      [
        { from: TEST_US_NUMBER, rules: { allowedCountries: ['USA'] } },
        'rules.allowedCountries must be a list of two-letter country codes',
      ],
      [
        { from: TEST_US_NUMBER, rules: { blockedLineTypes: ['landline', 1] } },
        expect.stringMatching(/^rules\.blockedLineTypes must be a list of line types/),
      ],
      [
        { from: TEST_US_NUMBER, rules: { blockedLineTypes: ['voip'] } },
        expect.stringMatching(/^rules\.blockedLineTypes must be a list of line types/),
      ],
      [
        { from: TEST_US_NUMBER, rules: { blockedCarriers: [true] } },
        'rules.blockedCarriers must be a list of strings',
      ],
    ])('returns 400 for %j', async (body, message) => {
      const result = await filterPhoneNumberHandler(
        createMockRequest(body),
        TEST_ACCOUNT_SID,
      );

      expect(isErr(result)).toBe(true);
      if (isErr(result)) {
        expect(result.error).toEqual({ statusCode: 400 });
        expect(result.message).toEqual(message);
      }
      expect(mockGetTwilioClient).not.toHaveBeenCalled();
    });
  });

  test('allows bypass numbers without a lookup', async () => {
    const data = await filter({ from: BYPASS_NUMBERS[0], rules: USNM_RULES });

    expect(data).toEqual({
      blocked: false,
      blockReason: null,
      bypassed: true,
      countryCode: null,
      lineType: null,
      carrierName: null,
    });
    expect(mockGetTwilioClient).not.toHaveBeenCalled();
  });

  test('blocks a hidden caller ID when the rule is set, without a lookup', async () => {
    const data = await filter({ from: 'anonymous', rules: USNM_RULES });

    expect(data).toMatchObject({ blocked: true, blockReason: 'hidden_caller_id' });
    expect(mockGetTwilioClient).not.toHaveBeenCalled();
  });

  test.each([
    '+266696687',
    '+7378742833',
    '+2562533',
    '+8656696',
    '+86282452253',
    '+464',
  ])(
    "blocks Twilio's withheld caller ID number %s when the rule is set, without a lookup",
    async from => {
      const data = await filter({ from, rules: USNM_RULES });

      expect(data).toMatchObject({ blocked: true, blockReason: 'hidden_caller_id' });
      expect(mockGetTwilioClient).not.toHaveBeenCalled();
    },
  );

  test('looks up a withheld caller ID number when blockHiddenCallerId is not set', async () => {
    mockLookup({ countryCode: 'LS' });

    const data = await filter({
      from: '+266696687',
      rules: { allowedCountries: ['US'] },
    });

    expect(data).toMatchObject({ blocked: true, blockReason: 'country_not_allowed' });
  });

  test('allows a hidden caller ID when the rule is not set, without a lookup', async () => {
    const data = await filter({
      from: 'anonymous',
      rules: { allowedCountries: ['US'] },
    });

    expect(data).toMatchObject({ blocked: false, blockReason: null });
    expect(mockGetTwilioClient).not.toHaveBeenCalled();
  });

  test.each([undefined, null, {}, { blockHiddenCallerId: true, blockedLineTypes: [] }])(
    'allows without a lookup when no rule needs one (rules: %j)',
    async rules => {
      const data = await filter({ from: TEST_US_NUMBER, rules });

      expect(data).toMatchObject({ blocked: false, blockReason: null, lineType: null });
      expect(mockGetTwilioClient).not.toHaveBeenCalled();
    },
  );

  test('only requests line type intelligence from the lookup', async () => {
    const fetch = mockLookup({ countryCode: 'US', lineTypeIntelligence: null });

    await filter({ from: TEST_US_NUMBER, rules: USNM_RULES });

    expect(fetch).toHaveBeenCalledWith({ fields: 'line_type_intelligence' });
  });

  test.each([
    ['a country not on the allowed list', { countryCode: 'GB' }, 'country_not_allowed'],
    ['a lookup without a country', {}, 'country_not_allowed'],
    [
      'a blocked line type',
      { countryCode: 'US', lineTypeIntelligence: { type: 'nonFixedVoip' } },
      'line_type_blocked',
    ],
    [
      'a blocked line type in a different case',
      { countryCode: 'US', lineTypeIntelligence: { type: 'FIXEDVOIP' } },
      'line_type_blocked',
    ],
    [
      'a blocked carrier',
      {
        countryCode: 'US',
        lineTypeIntelligence: { type: 'mobile', carrierName: 'HD Carrier LLC' },
      },
      'carrier_blocked',
    ],
  ])('blocks %s', async (_, lookup: LookupData, blockReason) => {
    mockLookup(lookup);

    const data = await filter({ from: TEST_US_NUMBER, rules: USNM_RULES });

    expect(data).toMatchObject({ blocked: true, blockReason, bypassed: false });
  });

  test('checks the country before the line type and carrier', async () => {
    mockLookup({
      countryCode: 'GB',
      lineTypeIntelligence: { type: 'nonFixedVoip', carrierName: 'HD Carrier LLC' },
    });

    const data = await filter({ from: TEST_US_NUMBER, rules: USNM_RULES });

    expect(data.blockReason).toBe('country_not_allowed');
  });

  test('returns the line data with the decision', async () => {
    mockLookup({
      countryCode: 'US',
      lineTypeIntelligence: { type: 'landline', carrierName: 'Pacific Bell' },
    });

    const data = await filter({ from: TEST_US_NUMBER, rules: USNM_RULES });

    expect(data).toEqual({
      blocked: false,
      blockReason: null,
      bypassed: false,
      countryCode: 'US',
      lineType: 'landline',
      carrierName: 'Pacific Bell',
    });
  });

  test('blocks landlines when the flow asks for it (post-call SMS survey)', async () => {
    mockLookup({
      countryCode: 'US',
      lineTypeIntelligence: { type: 'landline', carrierName: 'Pacific Bell' },
    });

    const data = await filter({
      from: TEST_US_NUMBER,
      rules: { blockedLineTypes: ['landline'] },
    });

    expect(data).toMatchObject({
      blocked: true,
      blockReason: 'line_type_blocked',
      lineType: 'landline',
    });
  });

  test('allows a number with no line type intelligence when only line types are blocked', async () => {
    mockLookup({ countryCode: 'US', lineTypeIntelligence: null });

    const data = await filter({
      from: TEST_US_NUMBER,
      rules: { blockedLineTypes: ['landline'] },
    });

    expect(data).toMatchObject({ blocked: false, lineType: null, carrierName: null });
  });

  test('throws when the lookup fails', async () => {
    mockGetTwilioClient.mockResolvedValue({
      lookups: {
        v2: {
          phoneNumbers: jest.fn().mockReturnValue({
            fetch: jest.fn().mockRejectedValue(new Error('Lookup failure')),
          }),
        },
      },
    } as any);

    await expect(
      filterPhoneNumberHandler(
        createMockRequest({ from: TEST_US_NUMBER, rules: USNM_RULES }),
        TEST_ACCOUNT_SID,
      ),
    ).rejects.toThrow('Lookup failure');
  });
});
