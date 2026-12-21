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

import { ErrorResult } from '@tech-matters/result-type';
import { HttpError } from './httpTypes';
import type { ALBEvent, ALBResult } from 'aws-lambda';

// Build identity baked into the image by the lambda CI (see lambdas/Dockerfile): the ref that was pushed
// and built, plus the short commit SHA, e.g. "branch/master+abc1234". Release tags re-tag an existing
// image rather than rebuilding it, so a released build still shows the branch it was built from; the
// SHA is the reliable identifier. Sent on every response so callers (browser DevTools, support tooling)
// can see which build answered. Characters that aren't safe in a header value are replaced.
export const ASELO_VERSION = `${process.env.ASELO_GIT_REF ?? 'unknown'}+${(
  process.env.ASELO_GIT_SHA ?? 'unknown'
).slice(0, 7)}`.replace(/[^\w./+-]/g, '_');

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'OPTIONS,POST,GET,PUT,DELETE,PATCH,HEAD',
  'Access-Control-Allow-Headers':
    'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,ui-version,webchat-version,x-twilio-sec-webchatinfo,x-twilio-sec-usersettings,x-twilio-sec-decoders',
  // Browsers hide non-standard response headers from cross-origin callers unless they are listed here
  'Access-Control-Expose-Headers': 'X-Aselo-Version',
  'X-Aselo-Version': ASELO_VERSION,
};

export const okJsonResponse = (body: any = {}): ALBResult => ({
  headers: {
    ...CORS_HEADERS,
    'Content-Type': 'application/json',
  },
  statusCode: 200,
  body: JSON.stringify(body),
});

export const okTextResponse = (body: string = ''): ALBResult => ({
  headers: {
    ...CORS_HEADERS,
    'Content-Type': 'text/plain',
  },
  statusCode: 200,
  body,
});

export const okXmlResponse = (body: string = ''): ALBResult => ({
  headers: {
    ...CORS_HEADERS,
    'Content-Type': 'application/xml',
  },
  statusCode: 200,
  body,
});

export const notFoundResponse = (event: ALBEvent): ALBResult => ({
  statusCode: 404,
  headers: {
    ...CORS_HEADERS,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    message: `Route not found ${event.httpMethod} - ${event.path}`,
  }),
});

export const convertHttpErrorResultToALBResult = (
  result: ErrorResult<HttpError>,
): ALBResult => ({
  headers: {
    ...CORS_HEADERS,
    'Content-Type': 'application/json',
  },
  statusCode: result.error.statusCode,
  body: JSON.stringify({
    message: result.message,
    cause: {
      message: result.error.cause?.message,
      stack: result.error.cause?.stack,
    },
  }),
});
