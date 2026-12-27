import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { createAuthenticate } from '../../common/auth/authenticate.js';
import { AppError } from '../../common/errors.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { AuthService } from './auth.service.js';
import type { TokenConfig } from './tokens.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  password: z.string().min(1).max(1024),
});

const refreshSchema = z.object({
  refresh_token: z.string().min(1).max(512),
});

const passwordSchema = z.object({
  current_password: z.string().min(1).max(1024),
  new_password: z
    .string()
    .min(10, 'Use at least 10 characters.')
    // bcrypt ignores everything after 72 bytes.
    .refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 characters.'),
});

const AUTH_RATE_LIMIT = { max: 10, timeWindow: '1 minute' } as const;
/** How many times the per-account limit one address may use, as a whole campus can share one. */
const SHARED_ADDRESS_FACTOR = 30;

export interface AuthModuleOptions {
  pool: DbPool;
  tokenConfig: TokenConfig;
  /** Overrides the default 10/min per-route limit (used by tests). */
  rateLimit?: { max: number; timeWindow: string };
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: AuthModuleOptions,
): Promise<void> {
  const authService = new AuthService({ pool: options.pool, tokenConfig: options.tokenConfig });
  const authenticate = createAuthenticate(options.tokenConfig.secret);
  const rateLimitConfig = options.rateLimit ?? AUTH_RATE_LIMIT;
  const addressRateLimit = {
    ...rateLimitConfig,
    max: rateLimitConfig.max * SHARED_ADDRESS_FACTOR,
  };
  const checkAddress = app.createRateLimit({
    ...addressRateLimit,
    keyGenerator: (request) => `login:${request.ip}`,
  });
  // Counted per account as well as address. This needs the body, so it can't run any earlier.
  const loginRateLimit = {
    ...rateLimitConfig,
    hook: 'preHandler' as const,
    keyGenerator: (request: FastifyRequest) => {
      const email = (request.body as { email?: unknown } | null)?.email;
      return `${request.ip}:${typeof email === 'string' ? email.trim().toLowerCase().slice(0, 320) : ''}`;
    },
  };

  app.post('/auth/login', { config: { rateLimit: loginRateLimit } }, async (request, reply) => {
    const address = await checkAddress(request);
    if (!address.isAllowed && address.isExceeded) {
      throw new AppError('RATE_LIMITED', 'Too many requests, please try again later.', 429);
    }
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        'One or more fields are invalid.',
        422,
        parsed.error.flatten().fieldErrors,
      );
    }
    const data = await authService.login(parsed.data.email, parsed.data.password);
    return reply.status(200).send({ data });
  });

  app.post('/auth/refresh', { config: { rateLimit: addressRateLimit } }, async (request, reply) => {
    const parsed = refreshSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        'One or more fields are invalid.',
        422,
        parsed.error.flatten().fieldErrors,
      );
    }
    const data = await authService.refresh(parsed.data.refresh_token);
    return reply.status(200).send({ data });
  });

  app.post('/auth/logout', { config: { rateLimit: addressRateLimit } }, async (request, reply) => {
    const parsed = refreshSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        'One or more fields are invalid.',
        422,
        parsed.error.flatten().fieldErrors,
      );
    }
    await authService.logout(parsed.data.refresh_token);
    return reply.status(204).send();
  });

  app.post(
    '/auth/change-password',
    { preHandler: authenticate, config: { rateLimit: rateLimitConfig } },
    async (request, reply) => {
      const parsed = passwordSchema.safeParse(request.body);
      if (!parsed.success) {
        const { fieldErrors } = parsed.error.flatten();
        throw new AppError(
          'VALIDATION_ERROR',
          fieldErrors.new_password?.[0] ?? 'One or more fields are invalid.',
          422,
          fieldErrors,
        );
      }
      const data = await authService.changePassword(
        request.user!.id,
        parsed.data.current_password,
        parsed.data.new_password,
      );
      return reply.status(200).header('cache-control', 'no-store').send({ data });
    },
  );

  app.get(
    '/auth/me',
    { preHandler: authenticate, config: { rateLimit: addressRateLimit } },
    async (request, reply) => {
      const data = await authService.me(request.user!.id);
      return reply.status(200).send({ data });
    },
  );
}
