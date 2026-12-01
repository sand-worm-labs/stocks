import { Injectable } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { settings } from '@/config/settings';
import { createSandwormClient, SandwormError, type SandwormClient } from '@/infrastructure/sandworm/sandworm.client';

import { SandwormSession } from './sandworm-session.service';

// All of Sandworm's API, as the person who is asking. A feature that needs something from Sandworm asks here for a client and calls it
// (`client.request("GET", "/workspaces")` or `client.graphql(...)`), so how a person is signed in there, and renewed, is in one place.
@Injectable()
export class SandwormApi {
  constructor(private readonly session: SandwormSession) {}

  /// The client for the person making this request. Their login is renewed if it has run out; if Sandworm no longer takes it, they have to
  /// sign in again, which is said as a 401.
  async as(request: FastifyRequest, reply: FastifyReply): Promise<SandwormClient> {
    const baseUrl = settings().sandworm.apiUrl;
    if (!baseUrl) throw new SandwormError('Sandworm is not set up here (SANDWORM_API_URL)', 503);

    const token = await this.session.tokenOf(request, reply);
    if (!token) throw new SandwormError('Sandworm has signed you out. Sign in again', 401);

    return createSandwormClient({ baseUrl, token });
  }
}
