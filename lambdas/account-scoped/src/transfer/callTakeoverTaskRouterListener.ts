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

import { AccountSID } from '@tech-matters/twilio-types';
import { isErr } from '@tech-matters/result-type';
import {
  registerTaskRouterEventHandler,
  TaskRouterEventHandler,
} from '../taskrouter/taskrouterEventHandler';
import {
  RESERVATION_ACCEPTED,
  RESERVATION_REJECTED,
  RESERVATION_TIMEOUT,
} from '../taskrouter/eventTypes';
import { EventFields } from '../taskrouter';
import { patchTaskAttributes } from '../task/patchTaskAttributes';
import { TakeoverRequest } from './callTakeover';

const isSameRequest = (a: TakeoverRequest | undefined, b: TakeoverRequest | undefined) =>
  Boolean(a && b && a.requestedBy === b.requestedBy && a.requestedAt === b.requestedAt);

/**
 * Once the supervisor's reservation for a started call take over resolves, the request is cleared (accepted)
 * or marked failed (rejected / timed out).
 * Clearing it stops a later, ordinary transfer of the same call to that supervisor from being auto-accepted as a take over.
 */
const callTakeoverHandler: TaskRouterEventHandler = async (
  event: EventFields,
  accountSid: AccountSID,
) => {
  const {
    EventType: eventType,
    TaskAttributes: taskAttributesString,
    TaskChannelUniqueName: taskChannelUniqueName,
    TaskSid: taskSid,
    WorkerSid: workerSid,
  } = event;
  if (taskChannelUniqueName !== 'voice') return;
  const logPrefix = `[CallTakeover function:CallTakeoverListener ${accountSid}/${taskSid} worker: ${workerSid}, event: ${eventType}]`;
  const attributesFromRequest = JSON.parse(taskAttributesString);
  const eventTakeoverRequest: TakeoverRequest = attributesFromRequest.takeoverRequest;
  console.debug(`${logPrefix} Started.`);
  const result = await patchTaskAttributes(accountSid, taskSid, attributes => {
    const currentTakeoverRequest: TakeoverRequest | undefined =
      attributes.takeoverRequest;
    if (
      currentTakeoverRequest?.status !== 'started' ||
      currentTakeoverRequest.requestedBy !== workerSid
    ) {
      console.debug(
        `${logPrefix} Takeover request not eligible for handling:`,
        currentTakeoverRequest,
      );
      return null;
    }
    // Leave a newer request alone
    if (!isSameRequest(currentTakeoverRequest, eventTakeoverRequest)) {
      console.info(
        `${logPrefix} A different takeover request is in progress to the one associated with this event, doing nothing.`,
        currentTakeoverRequest,
        eventTakeoverRequest,
      );
      return null;
    }
    if (eventType === RESERVATION_ACCEPTED) {
      console.info(
        `${logPrefix} Takeover completed, removing request from task attributes.`,
        attributesFromRequest,
      );
      const { takeoverRequest, ...rest } = attributes;
      return rest;
    }
    console.info(
      `${logPrefix} Associated reservation fired ${eventType} event, failing takeover.`,
      attributesFromRequest,
      'updated to',
      { ...currentTakeoverRequest, status: 'failed', reason: eventType },
    );
    return {
      ...attributes,
      takeoverRequest: { ...currentTakeoverRequest, status: 'failed', reason: eventType },
    };
  });
  if (isErr(result)) {
    console.error(
      `${logPrefix}: failed to update take over request`,
      attributesFromRequest,
      result,
    );
  }
};

export { callTakeoverHandler as handleEvent };

registerTaskRouterEventHandler(
  [RESERVATION_ACCEPTED, RESERVATION_REJECTED, RESERVATION_TIMEOUT],
  callTakeoverHandler,
);
