import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { FastifyPreHandler } from '../../common/auth/authorize.js';
import { actorFrom } from '../../common/auth/document-access.js';
import { AppError } from '../../common/errors.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';

import { ShareLinksService } from './share-links.service.js';

const paramsSchema = z.object({
  document_id: z.string().uuid(),
});

export interface ShareLinksModuleOptions {
  pool: DbPool;
  authorization: {
    requireMember: FastifyPreHandler[];
  };
}

export async function registerShareLinksRoutes(
  app: FastifyInstance,
  options: ShareLinksModuleOptions,
): Promise<void> {
  const service = new ShareLinksService(options.pool);

  app.post(
    '/documents/:document_id/share',
    { preHandler: options.authorization.requireMember },
    async (request, reply) => {
      const parsed = paramsSchema.safeParse(request.params);
      if (!parsed.success) {
        throw new AppError(
          'VALIDATION_ERROR',
          'One or more fields are invalid.',
          422,
          parsed.error.flatten().fieldErrors,
        );
      }
      const viewer = actorFrom(request);
      const result = await service.createShareLink(
        viewer.institutionId,
        parsed.data.document_id,
        viewer,
      );
      if (!result) {
        throw AppError.notFound('Document not found.');
      }
      return reply.status(200).send({ data: result });
    },
  );
}
