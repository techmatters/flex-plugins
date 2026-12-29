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

import {
  AccountSID,
  ChatServiceSID,
  WorkflowSID,
  WorkspaceSID,
} from '@tech-matters/twilio-types';
import { getSsmParameter, SsmParameterNotFound } from '@tech-matters/ssm-cache';
import twilio, { Twilio } from 'twilio';

export type { Twilio };

export const BYPASS_NUMBERS = [
  '+12064083885', // Aselo Development Number, used to dial in for voice E2E tests
  '+19047064372', // Aselo Staging Number, used for testing USNM staging
  '+17406253006', // Aselo Staging Number, used for testing USNM staging
  '+18382311961', // Aselo Staging Number, used by Aselo Tester as a second helpseeker number
];

export const getWorkspaceSid = async (accountSid: AccountSID): Promise<WorkspaceSID> =>
  (await getSsmParameter(
    `/${process.env.NODE_ENV}/twilio/${accountSid}/workspace_sid`,
  )) as WorkspaceSID;

export const getChatServiceSid = async (
  accountSid: AccountSID,
): Promise<ChatServiceSID> =>
  (await getSsmParameter(
    `/${process.env.NODE_ENV}/twilio/${accountSid}/chat_service_sid`,
  )) as ChatServiceSID;

export const getMasterWorkflowSid = async (
  accountSid: AccountSID,
): Promise<WorkflowSID> =>
  (await getSsmParameter(
    `/${process.env.NODE_ENV}/twilio/${accountSid}/chat_workflow_sid`,
  )) as WorkflowSID;

export const getAccountAuthToken = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/auth_token`);

export const getSurveyWorkflowSid = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/survey_workflow_sid`);

export const getHelplineCode = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/short_helpline`);

export const getAccountSid = async (shortCode: string): Promise<AccountSID> =>
  (await getSsmParameter(
    `/${process.env.NODE_ENV}/twilio/${shortCode.toUpperCase()}/account_sid`,
  )) as AccountSID;

export const getSyncServiceSid = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/sync_sid`);

export const getFlexProxyServiceSid = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/flex_proxy_service_sid`);

export const getOperatingInfoKey = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/operating_info_key`);

export const areOperatingHoursEnforced = async (
  accountSid: AccountSID,
  from: string | undefined,
): Promise<boolean> => {
  console.debug(
    `[SENSITIVE] Checking if number bypasses operating hours. Checking ${from} against these bypass numbers: ${BYPASS_NUMBERS}`,
  );
  if (from && BYPASS_NUMBERS.includes(from)) {
    console.info(`Bypassing number for operation hours check`);
    return false;
  }
  try {
    const overrideText = await getSsmParameter(
      `/${process.env.NODE_ENV}/twilio/${accountSid}/operating_hours_enforced_override`,
    );
    if (overrideText.toLowerCase() === 'true') return true;
    if (overrideText.toLowerCase() === 'false') return false;
  } catch (error) {
    // fall back to default behaviour silently if parameter not found - this is the normal case
    if (!(error instanceof SsmParameterNotFound)) {
      console.error(
        'Error looking up operating hours override in SSM, falling back to default',
        error,
      );
    }
  }
  // Only enforce operating hours in prod by default
  return process.env.NODE_ENV === 'production';
};

export const getSwitchboardQueueSid = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/twilio/${accountSid}/switchboard_queue_sid`);

export const getConversationsTransferWorkflow = (
  accountSid: AccountSID,
): Promise<string> =>
  getSsmParameter(
    `/${process.env.NODE_ENV}/twilio/${accountSid}/conversations_chat_transfer_workflow_sid`,
  );

export const getServerlessBaseUrl = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/serverless/${accountSid}/base_url`);

export const getDocsBucketName = (accountSid: AccountSID): Promise<string> =>
  getSsmParameter(`/${process.env.NODE_ENV}/s3/${accountSid}/docs_bucket_name`);

const twilioClients = new Map<AccountSID, Twilio>();

export const getPrivateTwilioClient = async (accountSid: AccountSID): Promise<Twilio> => {
  const authToken = await getAccountAuthToken(accountSid);
  return twilio(accountSid, authToken);
};

export const getTwilioClient = async (accountSid: AccountSID): Promise<Twilio> => {
  const cachedClient = twilioClients.get(accountSid);
  if (cachedClient) return cachedClient;

  const client = await getPrivateTwilioClient(accountSid);
  const existingClient = twilioClients.get(accountSid);
  if (existingClient) return existingClient;

  twilioClients.set(accountSid, client);
  return client;
};
