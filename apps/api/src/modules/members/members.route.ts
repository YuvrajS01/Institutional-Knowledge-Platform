import { ROLES, type Capability } from '@ikp/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { FastifyPreHandler } from '../../common/auth/authorize.js';
import { AppError } from '../../common/errors.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';
import type { AuditLogService } from '../audit/audit-log.service.js';
import { MembersService, memberChangesSchema, type MembersActor } from './members.service.js';

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  role: z.enum(ROLES).optional(),
  department_id: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
});
const paramsSchema = z.object({ user_id: z.string().uuid() });
/** Hashing passwords is slow on purpose, so long lists are sent in several requests. */
const addSchema = z.object({ users: z.array(z.unknown()).min(1).max(50) });

const READ_RATE_LIMIT = { max: 300, timeWindow: '1 minute' } as const;
const WRITE_RATE_LIMIT = { max: 60, timeWindow: '1 minute' } as const;

export interface MembersModuleOptions {
  pool: DbPool;
  audit: AuditLogService;
  authorization: { guard: (capability: Capability) => FastifyPreHandler[] };
}

function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(
      'VALIDATION_ERROR',
      'One or more fields are invalid.',
      422,
      parsed.error.flatten().fieldErrors as Record<string, unknown>,
    );
  }
  return parsed.data as z.output<T>;
}

function actorOf(request: FastifyRequest): MembersActor {
  return {
    institutionId: request.institution!.id,
    userId: request.user!.id,
    role: request.institution!.role,
  };
}

export async function registerMembersRoutes(
  app: FastifyInstance,
  options: MembersModuleOptions,
): Promise<void> {
  const service = new MembersService(options.pool, options.audit);
  const preHandler = options.authorization.guard('users.manage');
  const read = { preHandler, config: { rateLimit: READ_RATE_LIMIT } };
  const write = { preHandler, config: { rateLimit: WRITE_RATE_LIMIT } };

  app.get('/admin/users', read, async (request, reply) => {
    const { page, limit, ...filter } = parse(listQuerySchema, request.query);
    const { rows, total } = await service.list(actorOf(request), {
      ...filter,
      limit,
      offset: (page - 1) * limit,
    });
    return reply.send({ data: rows, meta: { page, limit, total } });
  });

  app.post('/admin/users', write, async (request, reply) => {
    const { users } = parse(addSchema, request.body);
    const data = await service.add(actorOf(request), users);
    // The answer contains passwords.
    return reply.status(200).header('cache-control', 'no-store').send({ data });
  });

  app.patch('/admin/users/:user_id', write, async (request, reply) => {
    const { user_id } = parse(paramsSchema, request.params);
    const changes = parse(memberChangesSchema, request.body);
    return reply.send({ data: await service.update(actorOf(request), user_id, changes) });
  });

  app.delete('/admin/users/:user_id', write, async (request, reply) => {
    const { user_id } = parse(paramsSchema, request.params);
    await service.remove(actorOf(request), user_id);
    return reply.status(204).send();
  });

  app.post('/admin/users/:user_id/reset-password', write, async (request, reply) => {
    const { user_id } = parse(paramsSchema, request.params);
    const password = await service.resetPassword(actorOf(request), user_id);
    return reply
      .header('cache-control', 'no-store')
      .send({ data: { temporary_password: password } });
  });
}
