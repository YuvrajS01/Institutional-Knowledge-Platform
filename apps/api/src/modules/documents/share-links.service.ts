import {
  canViewDocument,
  isReader,
  type DocumentViewer,
} from '../../common/auth/document-access.js';
import { DocumentMetadataRepository } from './document-metadata.repository.js';
import { DocumentsRepository } from './documents.repository.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';

export class ShareLinksService {
  private readonly documents: DocumentsRepository;
  private readonly metadata: DocumentMetadataRepository;

  constructor(pool: DbPool) {
    this.documents = new DocumentsRepository(pool);
    this.metadata = new DocumentMetadataRepository(pool);
  }

  async createShareLink(
    institutionId: string,
    documentId: string,
    viewer: DocumentViewer,
  ): Promise<{ share_url: string; document_id: string; title: string } | null> {
    const doc = await this.documents.findById(institutionId, documentId);
    if (!doc) return null;
    if (isReader(viewer.role) && doc.status !== 'PUBLISHED') return null;
    const metadata = await this.metadata.findByDocumentId(institutionId, documentId);
    if (!canViewDocument(viewer, doc, metadata?.audience)) return null;
    const base = process.env.APP_URL ?? 'http://localhost:3000';
    return {
      share_url: `${base.replace(/\/$/, '')}/documents/${doc.id}`,
      document_id: doc.id,
      title: doc.title,
    };
  }
}
