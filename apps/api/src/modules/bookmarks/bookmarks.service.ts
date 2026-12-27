import { canViewDocument, type DocumentViewer } from '../../common/auth/document-access.js';
import { AppError } from '../../common/errors.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';

import { BookmarksRepository } from './bookmarks.repository.js';
import { DocumentMetadataRepository } from '../documents/document-metadata.repository.js';
import { DocumentsRepository } from '../documents/documents.repository.js';

export interface BookmarkActor extends DocumentViewer {
  institutionId: string;
}

export class BookmarksService {
  private readonly bookmarks: BookmarksRepository;
  private readonly documents: DocumentsRepository;
  private readonly metadata: DocumentMetadataRepository;

  constructor(pool: DbPool) {
    this.bookmarks = new BookmarksRepository(pool);
    this.documents = new DocumentsRepository(pool);
    this.metadata = new DocumentMetadataRepository(pool);
  }

  async list(actor: BookmarkActor) {
    const rows = await this.bookmarks.list(actor.institutionId, actor.userId);
    // Access can change after a document was saved, so it is checked again here.
    return rows.flatMap(({ audience, created_by, ...bookmark }) =>
      canViewDocument(actor, { status: bookmark.document_status, created_by }, audience)
        ? [bookmark]
        : [],
    );
  }

  async add(actor: BookmarkActor, documentId: string) {
    const doc = await this.documents.findById(actor.institutionId, documentId);
    if (!doc) {
      throw AppError.notFound('Document not found.');
    }
    const metadata = await this.metadata.findByDocumentId(actor.institutionId, documentId);
    if (!canViewDocument(actor, doc, metadata?.audience)) {
      throw AppError.notFound('Document not found.');
    }
    return this.bookmarks.create(actor.institutionId, actor.userId, documentId);
  }

  async remove(actor: BookmarkActor, documentId: string) {
    const removed = await this.bookmarks.delete(actor.institutionId, actor.userId, documentId);
    if (!removed) {
      throw AppError.notFound('Bookmark not found.');
    }
  }
}
