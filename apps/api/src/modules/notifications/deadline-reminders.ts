import { SYSTEM_VIEWER, type DocumentAudience } from '../../common/auth/document-access.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { DatesService } from '../dates/dates.service.js';
import { NotificationsService } from './notifications.service.js';
import { RelevanceRules } from './relevance-rules.js';

export interface DeadlineReminderOptions {
  daysAhead?: number;
  batchSize?: number;
}

export interface DeadlineReminderResult {
  checked: number;
  notified: number;
  skipped: number;
}

/**
 * Deadline reminder jobs (P7-006) — finds upcoming important dates
 * (within `daysAhead`) and creates notifications for relevant users.
 *
 * Run every hour by `startReminderSchedule`.
 */
export class DeadlineReminders {
  private readonly datesService: DatesService;
  private readonly notifications: NotificationsService;
  private readonly relevance: RelevanceRules;

  constructor(
    private readonly pool: DbPool,
    options: {
      datesService?: DatesService;
      notificationsService?: NotificationsService;
      relevanceRules?: RelevanceRules;
    } = {},
  ) {
    this.datesService = options.datesService ?? new DatesService(pool);
    this.notifications = options.notificationsService ?? new NotificationsService(pool);
    this.relevance = options.relevanceRules ?? new RelevanceRules(pool);
  }

  /**
   * Run reminder check for a given institution.
   * Finds dates in [now, now + daysAhead] and notifies relevant users.
   * Each member is reminded once about each date.
   */
  async runForInstitution(
    institutionId: string,
    options: DeadlineReminderOptions = {},
  ): Promise<DeadlineReminderResult> {
    const daysAhead = options.daysAhead ?? 3;
    const now = new Date();
    const to = new Date(now);
    to.setDate(to.getDate() + daysAhead);

    const { data: upcoming } = await this.datesService.list(institutionId, {
      from: now.toISOString(),
      to: to.toISOString(),
      limit: 100,
      viewer: SYSTEM_VIEWER,
    });

    let notified = 0;
    let skipped = 0;

    for (const entry of upcoming) {
      // Fetch document metadata for audience/department
      const docResult = await this.pool.query(
        `SELECT department_id, audience FROM documents d
         LEFT JOIN document_metadata m ON m.document_id = d.id
         WHERE d.id = $1 AND d.institution_id = $2`,
        [entry.source_document_id, institutionId],
      );
      const docRow = docResult.rows[0] as
        { department_id: string | null; audience: Record<string, unknown> | null } | undefined;
      const departmentId = docRow?.department_id ?? entry.department_id;
      const audience = (docRow?.audience as Record<string, unknown> | null) ?? null;

      const recipients = await this.relevance.resolveRecipients({
        institutionId,
        documentId: entry.source_document_id,
        departmentId,
        audience: audience as DocumentAudience | null,
      });

      // Dates have no time of day, so they must not shift with the server's time zone.
      const day = new Date(entry.date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
      const label = entry.label ?? 'Important date';
      const created = await this.notifications.notifyAboutDocument({
        institutionId,
        userIds: recipients.map((member) => member.userId),
        type: 'WARNING',
        title: `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${day}`,
        body: `${entry.source_document_title}. ${entry.context ?? ''}`.trim().slice(0, 500),
        documentId: entry.source_document_id,
      });
      notified += created;
      skipped += recipients.length - created;
    }

    return { checked: upcoming.length, notified, skipped };
  }
}
