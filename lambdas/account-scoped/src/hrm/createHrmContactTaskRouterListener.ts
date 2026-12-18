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

/* eslint-disable global-require */
/* eslint-disable import/no-dynamic-require */
import { populateHrmContactFormFromTaskByKeys } from './populateHrmContactFormFromTaskByKeys';
import { registerTaskRouterEventHandler } from '../taskrouter/taskrouterEventHandler';
import { RESERVATION_ACCEPTED } from '../taskrouter/eventTypes';
import type { EventFields } from '../taskrouter';
import twilio from 'twilio';
import { AccountSID, TaskSID, WorkerSID, channelTypes } from '@tech-matters/twilio-types';
import { getWorkspaceSid, getTwilioClient } from '@tech-matters/twilio-configuration';
import {
  patchOnInternalHrmEndpoint,
  postToInternalHrmEndpoint,
} from './internalHrmRequest';
import { isErr, isOk } from '@tech-matters/result-type';
import { inferHrmAccountId, HrmAccountId } from './hrmAccountId';
import { sanitizeIdentifierFromTask } from './sanitizeIdentifier';
import { HrmContact } from '@tech-matters/hrm-types';
import { populateHrmContactFormFromTaskByMappings } from './populateHrmContactFormFromTaskByMappings';
import { parseISO } from 'date-fns';
import { HttpClientError } from '../httpErrors';
import { getExternalRecordingS3Location } from '../conversation/getExternalRecordingS3Location';
import { patchTaskAttributes } from '../task/patchTaskAttributes';
import { getExternalTaskMappingFunction } from './populateHrmContactFormFromExternalTask';

// Temporarily copied to this repo, will share the flex types when we move them into the same repo

const BLANK_CONTACT: HrmContact = {
  id: '',
  definitionVersion: '',
  timeOfContact: '',
  taskId: null,
  helpline: '',
  rawJson: {
    childInformation: {},
    callerInformation: {},
    caseInformation: {},
    callType: '' as any,
    contactlessTask: {
      channel: '' as any,
      date: '',
      time: '',
      createdOnBehalfOf: '',
      helpline: '',
    },
    categories: {},
  },
  channelSid: '',
  serviceSid: '',
  channel: 'default',
  createdBy: '',
  createdAt: '',
  updatedBy: '',
  updatedAt: '',
  queueName: '',
  number: '',
  conversationDuration: 0,
  csamReports: [],
  conversationMedia: [],
};

const addConversationMedia = async ({
  accountSid,
  channel,
  callSid,
  contactId,
  hrmApiVersion,
  hrmAccountId,
}: {
  accountSid: AccountSID;
  channel: HrmContact['channel'];
  contactId: HrmContact['id'];
  callSid: string;
  hrmAccountId: HrmAccountId;
  hrmApiVersion: string;
}) => {
  console.info(
    `Channel type is ${channel}, adding conversation media with call sid ${callSid}`,
  );
  const recordingResult = await getExternalRecordingS3Location({
    accountSid,
    callSid,
  });

  if (isErr(recordingResult)) {
    return recordingResult;
  }

  const conversationMedia = [
    {
      storeType: 'S3',
      storeTypeSpecificData: {
        type: 'recording',
        location: {
          bucket: recordingResult.data.bucket,
          key: recordingResult.data.key,
        },
      },
    },
  ];

  const conversationMediaResult = await postToInternalHrmEndpoint<
    HrmContact['conversationMedia'],
    HrmContact
  >(
    hrmAccountId,
    hrmApiVersion,
    `contacts/${contactId}/conversationMedia`,
    conversationMedia,
  );
  console.debug(
    `Conversation media result ${conversationMediaResult.status} ${isOk(conversationMediaResult) ? JSON.stringify(conversationMediaResult.data) : JSON.stringify(conversationMediaResult.error)}`,
  );

  return conversationMediaResult;
};

const assignTaskControlForTransfer = async (accountSid: AccountSID, workerSid: WorkerSID, taskSid: TaskSID, transferTargetType: string) => {

  if (transferTargetType) {
    console.debug(
        `Task ${taskSid} was created to receive a ${transferTargetType} transfer. The original contact will be used so a new one will not be created.`,
    );
    const client = await getTwilioClient(accountSid)
    const taskContext = client.taskrouter.v1.workspaces
        .get(await getWorkspaceSid(accountSid))
        .tasks.get(taskSid);
    const reservations = await taskContext.reservations.list();
    const thisWorkersReservation = reservations.find(r => r.workerSid === workerSid);
    if (thisWorkersReservation) {
      const result = await patchTaskAttributes(accountSid, taskSid, currentAttributes => ({
        ...currentAttributes,
        hrmContactReassignedTo: { taskSid, workerSid },
        transferMeta: {
          ...currentAttributes.transferMeta,
          sidWithTaskControl: thisWorkersReservation.sid,
        },
      }));
      if (isErr(result)) throw new Error(result.message);
      console.info(
          `Set sidWithTaskControl to ${thisWorkersReservation.sid} for task ${taskSid}, giving control of it to worker ${workerSid}, who is accepting the transfer.`,
      );
    } else
      console.warn(
          `Could not find reservation on task ${taskSid} for worker ${workerSid}, even though they are accepting the task. Cannot set sidWithTaskControl to complete transfer.`,
      );

  } else {
    await patchTaskAttributes(accountSid, taskSid, attributes => {
      // This kicks another task updated event off on any flex client waiting to load the contact,
      return {
        ...attributes,
        hrmContactReassignedTo: { taskSid, workerSid },
      };
    });
  }
}

export const handleEvent = async (
  {
    TaskAttributes: taskAttributesString,
    TaskSid: taskSid,
    WorkerSid: workerSid,
    WorkerName: workerName,
    WorkerAttributes: workerAttributesString,
    TaskChannelUniqueName: taskChannel,
  }: EventFields,
  accountSid: AccountSID,
  client: twilio.Twilio,
): Promise<void> => {
  console.debug(
    'Creating HRM contact for task on reservation accepted handler invoked',
    taskSid,
  );
  const taskAttributes = taskAttributesString ? JSON.parse(taskAttributesString) : {};
  const {
    channelSid,
    isContactlessTask,
    transferTargetType,
    channelType,
    customChannelType,
    conference,
    direction,
    contactId,
  } = taskAttributes;

  if (isContactlessTask) {
    console.debug(
      `Task ${taskSid} is a contactless task, contact was already created in Flex.`,
    );
    return;
  }

  const serviceConfig = await client.flexApi.v1.configuration.get().fetch();

  const {
    definitionVersion,
    hrm_api_version: hrmApiVersion,
    feature_flags: { use_prepopulate_mappings: usePrepopulateMappings },
  } = serviceConfig.attributes;

  const hrmAccountId = inferHrmAccountId(accountSid, workerName);


  if (contactId) {
    console.debug(
      `Accepting task ${taskSid} that already has contactId ${contactId} attached. Ensuring this contact is owned by accepting worker ${workerSid}`,
    );
    const responseResult = await patchOnInternalHrmEndpoint<
      Partial<HrmContact>,
      HrmContact
    >(hrmAccountId, hrmApiVersion, `contacts/${contactId}`, {
      twilioWorkerId: workerSid as WorkerSID,
      taskId: taskSid as TaskSID,
    });
    if (isErr(responseResult)) {
      console.error(
        `Failed to update HRM contact for task ${taskSid}`,
        responseResult.message,
        responseResult.error,
      );
      const { error } = responseResult;
      if (error instanceof HttpClientError && error.statusCode === 404) {
        console.info(
          `Contact ${contactId} not found for task ${taskSid} - attempting to create a new one`,
        );
      } else {
        return;
      }
    } else {
      await assignTaskControlForTransfer(accountSid, workerSid, taskSid, transferTargetType);
      return;
    }
  }

  await assignTaskControlForTransfer(accountSid, workerSid, taskSid, transferTargetType);

  console.debug('Creating HRM contact for task', taskSid, 'Hrm Account:', hrmAccountId);

  const isOutboundVoiceTask = direction === 'outbound' && Boolean(conference);

  const channel = (customChannelType ||
    (isOutboundVoiceTask && 'voice') ||
    channelType ||
    'default') as HrmContact['channel'];

  const identifierResult = sanitizeIdentifierFromTask({
    channelType: channel,
    taskAttributes,
  });

  if (isErr(identifierResult)) {
    console.warn(`Couldn't retrieve identifier for task ${taskSid}, using empty`);
  }
  const identifier = isOk(identifierResult) ? identifierResult.data : '';

  const timeOfContactDate = new Date();
  const workerAttributes = workerAttributesString
    ? JSON.parse(workerAttributesString)
    : {};

  const newContact: HrmContact = {
    ...BLANK_CONTACT,
    helpline: taskAttributes.helpline || workerAttributes.helpline || '',
    definitionVersion,
    channel,
    rawJson: {
      definitionVersion,
      ...(channel === 'voice' ? { hangUpBy: 'Customer' } : {}),
      ...BLANK_CONTACT.rawJson,
    },
    twilioWorkerId: workerSid as HrmContact['twilioWorkerId'],
    taskId: taskSid as HrmContact['taskId'],
    channelSid: channelSid ?? '',
    serviceSid: (channelSid && serviceConfig.chatServiceInstanceSid) ?? '',
    // We set createdBy to the workerSid because the contact is 'created' by the worker who accepts the task
    createdBy: workerSid as HrmContact['createdBy'],
    timeOfContact: timeOfContactDate.toISOString(),
    number: identifier,
  };

  console.debug('Creating HRM contact with timeOfContact:', newContact.timeOfContact);

  const getPopulateFunction = async () => {
    if (taskChannel === channelTypes.EXTERNAL) {
      console.debug(
        `Using external task to populate for taskSid ${taskSid} accountSid ${accountSid}`,
      );
      return getExternalTaskMappingFunction({ accountSid });
    }

    if (usePrepopulateMappings) {
      console.debug(
        `Using mappings on task to populate for taskSid ${taskSid} accountSid ${accountSid}`,
      );
      return populateHrmContactFormFromTaskByMappings;
    }

    console.debug(
      `Using keys on task to populate for taskSid ${taskSid} accountSid ${accountSid}`,
    );
    return populateHrmContactFormFromTaskByKeys;
  };
  const prepopulate = await getPopulateFunction();

  const populatedContactResult = await prepopulate({
    taskAttributes,
    contact: newContact,
    accountSid,
  });
  if (isErr(populatedContactResult)) {
    console.warn(`Populating contact ${newContact.id} failed, creating blank contact`);
  }
  const responseResult = await postToInternalHrmEndpoint<HrmContact, HrmContact>(
    hrmAccountId,
    hrmApiVersion,
    'contacts',
    isOk(populatedContactResult) ? populatedContactResult.data : newContact,
  );
  if (isErr(responseResult)) {
    console.error(
      `Failed to create HRM contact for task ${taskSid}`,
      responseResult.message,
      responseResult.error,
    );
    return;
  }
  const { id, timeOfContact: savedTimeOfContactString } = responseResult.data;
  const savedTimeOfContactDate = parseISO(savedTimeOfContactString);
  console.info(`Created HRM contact with id ${id} for task ${taskSid}`);

  if (channel === channelTypes.VOICEMAIL) {
    await addConversationMedia({
      accountSid,
      callSid: taskAttributes.callSid,
      channel,
      contactId: id,
      hrmAccountId,
      hrmApiVersion,
    });
  }

  await patchTaskAttributes(accountSid, taskSid, currentTaskAttributes => ({
    ...currentTaskAttributes,
    contactId: id.toString(),
    outboundVoiceTaskStartMillis: isOutboundVoiceTask
      ? timeOfContactDate.getTime()
      : null,
    timeOfContactMillis: savedTimeOfContactDate.getTime(),
  }));
};

registerTaskRouterEventHandler([RESERVATION_ACCEPTED], handleEvent);
