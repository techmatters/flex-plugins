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
  registerTaskRouterEventHandler,
  TaskRouterEventHandler,
} from '../taskrouter/taskrouterEventHandler';
import { AccountSID, TaskSID } from '@tech-matters/twilio-types';
import { Twilio } from 'twilio';
import {
  EventType,
  TASK_CANCELED,
  TASK_COMPLETED,
  TASK_DELETED,
  TASK_SYSTEM_DELETED,
  TASK_WRAPUP,
} from '../taskrouter/eventTypes';
import { EventFields } from '../taskrouter';
import { retrieveFeatureFlags } from '../configuration/aseloConfiguration';
import { chatChannelJanitor } from './chatChannelJanitor';
import { hasTaskControl } from '../transfer/hasTaskControl';
import { isChatCaptureControlTask } from '../channelCapture/channelCaptureHandlers';
import { ChatChannelSID, ConversationSID } from '@tech-matters/twilio-types';
import { getCurrentDefinitionVersion } from '../hrm/formDefinitionsCache';
import { ChannelType, isAseloCustomChannelType } from '@tech-matters/twilio-types';
import { isErr } from '@tech-matters/result-type';

const isCleanupBotCapture = (
  eventType: EventType,
  taskAttributes: { isChatCaptureControl?: boolean },
) => eventType === TASK_CANCELED && isChatCaptureControlTask(taskAttributes);

const isHandledByOtherListener = async (
  client: Twilio,
  accountSid: AccountSID,
  taskSid: TaskSID,
  taskAttributes: { isChatCaptureControl?: boolean },
) => {
  if (isChatCaptureControlTask(taskAttributes)) {
    console.debug('isHandledByOtherListener? - Yes, isChatCaptureControl');
    return true;
  }
  const res = await hasTaskControl({ client, accountSid, taskSid });
  if (isErr(res)) {
    console.debug(
      'isHandledByOtherListener? - No, task could no longer be found',
      taskAttributes,
    );
    return false;
  }
  if (!res.data) {
    console.debug(
      'isHandledByOtherListener? - Yes, does not have task control',
      taskAttributes,
    );
    return true;
  }
  console.debug('isHandledByOtherListener? - No, not handled by other listener');

  return false;
};

const isCleanupCustomChannel = async (
  eventType: EventType,
  client: Twilio,
  accountSid: AccountSID,
  taskSid: TaskSID,
  taskAttributes: {
    channelType?: ChannelType;
    customChannelType?: ChannelType;
    isChatCaptureControl?: boolean;
  },
) => {
  if (![TASK_DELETED, TASK_SYSTEM_DELETED, TASK_CANCELED].includes(eventType as any)) {
    return false;
  }

  if (await isHandledByOtherListener(client, accountSid, taskSid, taskAttributes)) {
    return false;
  }

  return isAseloCustomChannelType(
    taskAttributes.customChannelType || taskAttributes.channelType,
  );
};

const wait = (ms: number): Promise<void> =>
  new Promise(resolve => {
    setTimeout(resolve, ms);
  });

const janitorHandler: TaskRouterEventHandler = async (
  event: EventFields,
  accountSid: AccountSID,
  client: Twilio,
) => {
  const featureFlags = await retrieveFeatureFlags(client);

  if (!featureFlags.use_twilio_lambda_janitor) {
    console.debug(
      `JanitorTaskRouterListener skipped for account ${accountSid} - use_twilio_lambda_janitor flag not enabled`,
    );
    return;
  }

  try {
    const {
      EventType: eventType,
      TaskAttributes: taskAttributesString,
      TaskSid: taskSid,
      TaskChannelUniqueName: taskChannelUniqueName,
    } = event;

    if (!['chat', 'survey'].includes(taskChannelUniqueName)) return;

    console.debug(
      `JanitorListener executing for account ${accountSid}, task ${taskSid}, event: ${eventType}`,
    );

    if (taskChannelUniqueName === 'survey' && eventType !== TASK_CANCELED) {
      console.debug(
        `Survey task ${taskSid} (account ${accountSid}) skipped on event ${eventType} - only handled on ${TASK_CANCELED}`,
      );
      return;
    }

    const taskAttributes = JSON.parse(taskAttributesString || '{}');
    const { channelSid, conversationSid } = taskAttributes;

    if (isCleanupBotCapture(eventType, taskAttributes)) {
      await wait(3000);

      await chatChannelJanitor(accountSid, {
        channelSid: channelSid as ChatChannelSID,
        conversationSid: conversationSid as ConversationSID,
      });

      console.debug(
        `JanitorListener: bot capture clean up finished for account ${accountSid}, task ${taskSid}`,
      );
      return;
    }

    if (
      await isCleanupCustomChannel(
        eventType,
        client,
        accountSid,
        taskSid as TaskSID,
        taskAttributes,
      )
    ) {
      console.debug(
        `JanitorListener: handling custom channel clean up for account ${accountSid}, task ${taskSid}`,
      );

      await chatChannelJanitor(accountSid, {
        channelSid: taskAttributes.channelSid as ChatChannelSID,
      });

      console.debug(
        `JanitorListener: custom channel clean up finished for account ${accountSid}, task ${taskSid}`,
      );
      return;
    }

    if (!(await isHandledByOtherListener(client, accountSid, taskSid, taskAttributes))) {
      // TaskRouter can only cancel a task before it is assigned, so a canceled chat task was never
      // accepted: it never wraps up and the post survey never starts, so the janitor must close it
      const isCanceledChatTask =
        eventType === TASK_CANCELED && taskChannelUniqueName === 'chat';
      if (featureFlags.enable_post_survey && !isCanceledChatTask) {
        const definition = await getCurrentDefinitionVersion({ accountSid });
        const postSurveyConfigSpecs = definition?.insights?.postSurveySpecs;
        // prevent janitor from cleanup if post survey is enabled and definition is valid
        if (postSurveyConfigSpecs?.length) {
          return;
        }
      }

      console.debug(
        `JanitorListener: deactivating conversation orchestration for account ${accountSid}, task ${taskSid}`,
      );

      await chatChannelJanitor(accountSid, {
        channelSid: channelSid as ChatChannelSID,
        conversationSid: conversationSid as ConversationSID,
      });

      console.debug(
        `JanitorListener: conversation orchestration deactivated for account ${accountSid}, task ${taskSid}`,
      );
      return;
    }

    console.debug(
      `JanitorListener finished successfully for account ${accountSid}, task ${taskSid}, event: ${eventType}`,
    );
  } catch (err) {
    console.error(
      `JanitorListener failed for account ${accountSid}, task ${event.TaskSid}`,
      err,
    );
    throw err;
  }
};

export { janitorHandler as handleEvent };

registerTaskRouterEventHandler(
  [TASK_CANCELED, TASK_WRAPUP, TASK_COMPLETED, TASK_DELETED, TASK_SYSTEM_DELETED],
  janitorHandler,
);
