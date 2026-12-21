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

import type { ALBEvent } from 'aws-lambda';
import { newErr } from '@tech-matters/result-type';

// ASELO_VERSION is read from the environment when the module loads, so each test sets the
// variables first and then imports a fresh copy of the module.
const loadAlbResponses = () => import('../../src/albResponses');

describe('X-Aselo-Version response header', () => {
  beforeEach(() => {
    jest.resetModules();
    delete process.env.ASELO_GIT_REF;
    delete process.env.ASELO_GIT_SHA;
  });

  afterAll(() => {
    delete process.env.ASELO_GIT_REF;
    delete process.env.ASELO_GIT_SHA;
  });

  test('reports the git ref and short commit sha baked into the image', async () => {
    process.env.ASELO_GIT_REF = 'branch/master';
    process.env.ASELO_GIT_SHA = 'abc1234def5678';
    const { okJsonResponse } = await loadAlbResponses();

    expect(okJsonResponse().headers).toMatchObject({
      'X-Aselo-Version': 'branch/master+abc1234',
      'Access-Control-Expose-Headers': 'X-Aselo-Version',
    });
  });

  test('keeps slashes in branch names and replaces characters unsafe in a header', async () => {
    process.env.ASELO_GIT_REF = 'branch/alejandro-c/usnm/añadir "test"';
    process.env.ASELO_GIT_SHA = 'abc1234def5678';
    const { okJsonResponse } = await loadAlbResponses();

    expect(okJsonResponse().headers?.['X-Aselo-Version']).toBe(
      'branch/alejandro-c/usnm/a_adir__test_+abc1234',
    );
  });

  test('reports unknown when the image has no build identity', async () => {
    const { okJsonResponse } = await loadAlbResponses();

    expect(okJsonResponse().headers?.['X-Aselo-Version']).toBe('unknown+unknown');
  });

  test('is sent on text, xml, not found and error responses too', async () => {
    process.env.ASELO_GIT_REF = 'tag/v2.72.0';
    process.env.ASELO_GIT_SHA = 'fedcba9876543';
    const {
      okTextResponse,
      okXmlResponse,
      notFoundResponse,
      convertHttpErrorResultToALBResult,
    } = await loadAlbResponses();
    const expectedVersion = 'tag/v2.72.0+fedcba9';

    expect(okTextResponse().headers?.['X-Aselo-Version']).toBe(expectedVersion);
    expect(okXmlResponse().headers?.['X-Aselo-Version']).toBe(expectedVersion);
    expect(
      notFoundResponse({ httpMethod: 'GET', path: '/missing' } as ALBEvent).headers?.[
        'X-Aselo-Version'
      ],
    ).toBe(expectedVersion);
    expect(
      convertHttpErrorResultToALBResult(
        newErr({ message: 'boom', error: { statusCode: 500 } }),
      ).headers?.['X-Aselo-Version'],
    ).toBe(expectedVersion);
  });
});
