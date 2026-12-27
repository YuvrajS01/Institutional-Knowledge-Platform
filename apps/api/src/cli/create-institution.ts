/**
 * Sets up a new institution and its first admin, who can add everyone else.
 *
 *   node dist/cli/create-institution.js --name "Example College" \
 *     --admin-name "Asha Rao" --admin-email asha@example.edu
 */
import { parseArgs } from 'node:util';

import { loadEnvFile } from '@ikp/config';
import { z } from 'zod';

import { createPool } from '../infrastructure/db/pool.js';
import { slugify } from '../modules/documents/slug.js';
import { createInstitution } from '../modules/institutions/create-institution.js';

const argumentsSchema = z.object({
  name: z.string().trim().min(1),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  timezone: z.string().default('Asia/Kolkata'),
  'admin-name': z.string().trim().min(1),
  'admin-email': z.string().trim().toLowerCase().email(),
});

async function main(): Promise<void> {
  const option = { type: 'string' } as const;
  const { values } = parseArgs({
    options: {
      name: option,
      slug: option,
      timezone: option,
      'admin-name': option,
      'admin-email': option,
    },
  });
  const parsed = argumentsSchema.safeParse(values);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => `--${issue.path.join('.')}`).join(', ');
    throw new Error(`Missing or invalid: ${names}`);
  }
  loadEnvFile();
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');

  const pool = createPool(process.env.DATABASE_URL);
  try {
    const { password } = await createInstitution(pool, {
      name: parsed.data.name,
      slug: parsed.data.slug ?? slugify(parsed.data.name),
      timezone: parsed.data.timezone,
      adminName: parsed.data['admin-name'],
      adminEmail: parsed.data['admin-email'],
    });
    console.log(`${parsed.data.name} is ready.`);
    console.log(
      password
        ? `${parsed.data['admin-email']} can sign in with this temporary password: ${password}`
        : `${parsed.data['admin-email']} already had an account and signs in with its password.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
