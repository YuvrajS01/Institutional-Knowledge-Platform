import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { DeadlineReminders } from './deadline-reminders.js';

const HOUR_MS = 60 * 60 * 1000;

interface ReminderScheduleDeps {
  pool: DbPool;
  /** Claims this hour's run. Returns false when another API server already has it. */
  claim: (key: string, ttlSeconds: number) => Promise<boolean>;
  logger: {
    info: (details: object, message: string) => void;
    error: (details: object, message: string) => void;
  };
}

/** Reminds members of deadlines in every active institution. */
export async function runReminders({ pool, claim, logger }: ReminderScheduleDeps): Promise<void> {
  const hour = new Date().toISOString().slice(0, 13);
  if (!(await claim(`ikp:deadline-reminders:${hour}`, HOUR_MS / 1000))) return;
  const reminders = new DeadlineReminders(pool);
  const institutions = await pool.query("SELECT id FROM institutions WHERE status = 'ACTIVE'");
  for (const { id } of institutions.rows as Array<{ id: string }>) {
    try {
      const { notified } = await reminders.runForInstitution(id);
      if (notified > 0) logger.info({ institutionId: id, notified }, 'deadline reminders sent');
    } catch (error) {
      logger.error({ err: error, institutionId: id }, 'deadline reminders failed');
    }
  }
}

/** Runs the reminders now and then every hour. Returns a function that stops them. */
export function startReminderSchedule(deps: ReminderScheduleDeps): () => void {
  const run = () =>
    void runReminders(deps).catch((error: unknown) =>
      deps.logger.error({ err: error }, 'deadline reminders failed'),
    );
  run();
  const timer = setInterval(run, HOUR_MS);
  return () => clearInterval(timer);
}
