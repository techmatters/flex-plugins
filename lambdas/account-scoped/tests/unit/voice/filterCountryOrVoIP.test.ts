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

import { filterCountryOrVoIPHandler } from '../../../src/voice/filterCountryOrVoIP';
import { BYPASS_NUMBERS, getTwilioClient } from '@tech-matters/twilio-configuration';
import { isErr, isOk } from '@tech-matters/result-type';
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
const TEST_NON_US_NUMBER = '+447911123456';

const createMockRequest = (body: any): HttpRequest => ({
  method: 'POST',
  headers: {},
  path: '/test',
  query: {},
  body,
});

const createMockPhoneNumberFetch = (
  data: Partial<{
    countryCode: string;
    lineTypeIntelligence: { type: string; carrierName: string } | null;
  }>,
) => jest.fn().mockResolvedValue(data);

const createMockClient = (fetchData: any) => ({
  lookups: {
    v2: {
      phoneNumbers: jest.fn().mockReturnValue({
        fetch: createMockPhoneNumberFetch(fetchData),
      }),
    },
  },
});

describe('filterCountryOrVoIPHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return 400 when from is missing', async () => {
    const request = createMockRequest({});
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isErr(result)).toBe(true);
    if (isErr(result)) {
      expect(result.error.statusCode).toBe(400);
      expect(result.message).toContain('from');
    }
  });

  it('should block calls from non-US countries', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({ countryCode: 'GB', lineTypeIntelligence: null }) as any,
    );

    const request = createMockRequest({ from: TEST_NON_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data).toEqual({ blockIncoming: true, blockReason: 'non_us_country' });
    }
  });

  it('should block hidden caller IDs as hidden_caller_id without a lookup', async () => {
    const request = createMockRequest({ from: 'anonymous' });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(mockGetTwilioClient).not.toHaveBeenCalled();
    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data).toEqual({
        blockIncoming: true,
        blockReason: 'hidden_caller_id',
      });
    }
  });

  it('should only request line type intelligence from the lookup', async () => {
    const client = createMockClient({ countryCode: 'US', lineTypeIntelligence: null });
    mockGetTwilioClient.mockResolvedValue(client as any);

    await filterCountryOrVoIPHandler(
      createMockRequest({ from: TEST_US_NUMBER }),
      TEST_ACCOUNT_SID,
    );

    const { fetch } = client.lookups.v2.phoneNumbers.mock.results[0].value;
    expect(fetch).toHaveBeenCalledWith({ fields: 'line_type_intelligence' });
  });

  it('should allow bypass numbers without performing a lookup', async () => {
    const request = createMockRequest({ from: BYPASS_NUMBERS[0] });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    expect(mockGetTwilioClient).not.toHaveBeenCalled();
    if (isOk(result)) {
      expect(result.data.blockIncoming).toBe(false);
    }
  });

  it('should allow calls from the US with no line type intelligence', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({ countryCode: 'US', lineTypeIntelligence: null }) as any,
    );

    const request = createMockRequest({ from: TEST_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data.blockIncoming).toBe(false);
    }
  });

  it.each(['nonFixedVoip', 'fixedVoip'])('should block %s calls', async type => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { type, carrierName: 'Some VoIP Carrier' },
      }) as any,
    );

    const request = createMockRequest({ from: TEST_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data).toEqual({ blockIncoming: true, blockReason: 'voip' });
    }
  });

  it('should block VoIP calls regardless of casing in line type', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { type: 'NonFixedVoIP', carrierName: 'Some VoIP Carrier' },
      }) as any,
    );

    const request = createMockRequest({ from: TEST_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data.blockIncoming).toBe(true);
    }
  });

  // Changed when this route moved onto phoneNumber/filter: it used to block any type containing
  // 'voip'. Lookup v2 only returns fixedVoip / nonFixedVoip, so this doesn't change real calls.
  it('no longer blocks a plain "voip" line type, which Lookup v2 never returns', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { type: 'voip', carrierName: 'Some VoIP Carrier' },
      }) as any,
    );

    const result = await filterCountryOrVoIPHandler(
      createMockRequest({ from: TEST_US_NUMBER }),
      TEST_ACCOUNT_SID,
    );

    expect(isOk(result) && result.data).toEqual({ blockIncoming: false });
  });

  // Changed when this route moved onto phoneNumber/filter: the carrier used to be checked only
  // when Lookup returned a line type
  it('blocks a blocked carrier even when Lookup returns no line type', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { carrierName: 'HD Carrier LLC' } as any,
      }) as any,
    );

    const result = await filterCountryOrVoIPHandler(
      createMockRequest({ from: TEST_US_NUMBER }),
      TEST_ACCOUNT_SID,
    );

    expect(isOk(result) && result.data).toEqual({
      blockIncoming: true,
      blockReason: 'blocked_carrier',
    });
  });

  // Changed when this route moved onto phoneNumber/filter: Twilio's withheld caller ID numbers
  // used to go to Lookup (and get blocked as non_us_country, or let through if Lookup failed)
  it("blocks Twilio's withheld caller ID number as hidden_caller_id without a lookup", async () => {
    const result = await filterCountryOrVoIPHandler(
      createMockRequest({ from: '+266696687' }),
      TEST_ACCOUNT_SID,
    );

    expect(mockGetTwilioClient).not.toHaveBeenCalled();
    expect(isOk(result) && result.data).toEqual({
      blockIncoming: true,
      blockReason: 'hidden_caller_id',
    });
  });

  it('should allow US landlines', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { type: 'landline', carrierName: 'Pacific Bell' },
      }) as any,
    );

    const request = createMockRequest({ from: TEST_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data).toEqual({ blockIncoming: false });
    }
  });

  it('should block calls from HD Carrier LLC', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { type: 'mobile', carrierName: 'HD Carrier LLC' },
      }) as any,
    );

    const request = createMockRequest({ from: TEST_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data).toEqual({
        blockIncoming: true,
        blockReason: 'blocked_carrier',
      });
    }
  });

  it('should allow calls from US mobile numbers not on the blocked carriers list', async () => {
    mockGetTwilioClient.mockResolvedValue(
      createMockClient({
        countryCode: 'US',
        lineTypeIntelligence: { type: 'mobile', carrierName: 'Verizon' },
      }) as any,
    );

    const request = createMockRequest({ from: TEST_US_NUMBER });
    const result = await filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID);

    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.data.blockIncoming).toBe(false);
    }
  });

  it('should throw when getTwilioClient fails', async () => {
    mockGetTwilioClient.mockRejectedValue(new Error('Twilio client failure'));

    const request = createMockRequest({ from: TEST_US_NUMBER });

    await expect(filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID)).rejects.toThrow(
      'Twilio client failure',
    );
  });

  it('should throw when Twilio lookup fails', async () => {
    mockGetTwilioClient.mockResolvedValue({
      lookups: {
        v2: {
          phoneNumbers: jest.fn().mockReturnValue({
            fetch: jest.fn().mockRejectedValue(new Error('Lookup failure')),
          }),
        },
      },
    } as any);

    const request = createMockRequest({ from: TEST_US_NUMBER });

    await expect(filterCountryOrVoIPHandler(request, TEST_ACCOUNT_SID)).rejects.toThrow(
      'Lookup failure',
    );
  });
});
