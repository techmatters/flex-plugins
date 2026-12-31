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
import { Agent, setGlobalDispatcher } from 'undici';
import qs from 'querystring';
import type { ALBEvent, ALBResult } from 'aws-lambda';
import { lookupRoute } from './router';
import { isErr, newErr, ResultError } from '@tech-matters/result-type';
import {
  convertHttpErrorResultToALBResult,
  notFoundResponse,
  okJsonResponse,
  okTextResponse,
  okXmlResponse,
} from './albResponses';

// Use HTTP/2, this optimizes loading form definitions
setGlobalDispatcher(new Agent({ allowH2: true }));

const parseBody = ({
  body,
  contentTypeHeader,
  isBase64Encoded,
}: {
  contentTypeHeader: string | null;
  body: string | null;
  isBase64Encoded: boolean;
}) => {
  if (!body || !contentTypeHeader) {
    return body;
  }

  if (contentTypeHeader.includes('application/x-www-form-urlencoded')) {
    if (isBase64Encoded) {
      const data = Buffer.from(body, 'base64').toString();
      return qs.parse(data);
    }

    return qs.parse(body);
  }

  if (contentTypeHeader === 'application/json') {
    return JSON.parse(body || 'null');
  }
};

export const handler = async (event: ALBEvent): Promise<ALBResult> => {
  console.info('twilio/account-scoped: Triggered by path:', event.path);
  console.debug('[SENSITIVE] twilio/account-scoped event:', JSON.stringify(event));
  try {
    const request = {
      method: event.httpMethod,
      path: event.path,
      query: event.queryStringParameters ?? {},
      body: parseBody({
        body: event.body,
        contentTypeHeader: event.headers?.['content-type'] || null,
        isBase64Encoded: event.isBase64Encoded,
      }),
      headers: event.headers ?? {},
    };
    if (request.method === 'OPTIONS') {
      return okJsonResponse();
    }
    const route = await lookupRoute(request);
    if (route) {
      let processedRequest = request;
      for (const step of route.requestPipeline) {
        const stepResult = await step(processedRequest, route);
        if (isErr(stepResult)) {
          return convertHttpErrorResultToALBResult(stepResult);
        }
        processedRequest = stepResult.unwrap();
      }
      // TODO: Rethink types around pipelines & handlers so this cast isn't necessary
      const result = await route.handler(processedRequest as any, route.accountSid);
      if (isErr(result)) {
        console.error(
          `handler for path ${event.path} resulted in error ${result.message}`,
          result.error,
        );
        return convertHttpErrorResultToALBResult(result);
      }
      switch (route.responseType) {
        case 'json':
          return okJsonResponse(result.unwrap());
        case 'text':
          return okTextResponse(result.unwrap());
        case 'xml':
          return okXmlResponse(result.unwrap().toString());
      }
    }
    return notFoundResponse(event);
  } catch (err) {
    const error = err as Error;
    console.error('Unhandled Exception', error);
    // If the Error was a ResultError, i.e. wrapping an error Result type, log the wrapped result
    if (error instanceof ResultError) {
      console.error(`ResultError cause:`, error.errorResult);
    }
    return convertHttpErrorResultToALBResult(
      newErr({ error: { statusCode: 500, cause: error }, message: error.message }),
    );
  }
};
