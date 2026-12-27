import type { DocumentStatus, DocumentType } from '@ikp/shared';

export interface DocumentListItem {
  id: string;
  title: string;
  document_type: DocumentType;
  department: { id: string; name: string } | null;
  status: DocumentStatus;
  published_at: string | null;
}

export interface ExtractedDate {
  raw: string;
  isoDate?: string | null;
  iso_date?: string | null;
  label: string | null;
  type: string | null;
  context: string | null;
}

/** Who a document is for. A member who matches any entry can read it; empty means everyone. */
export interface Audience {
  roles?: string[];
  courses?: string[];
  semesters?: number[];
  departments?: string[];
}

export interface DocumentFile {
  name: string;
  mime_type: string;
  size_bytes: number;
  page_count: number | null;
}

export interface DocumentDetail extends DocumentListItem {
  is_current: boolean;
  effective_from: string | null;
  effective_to: string | null;
  superseded_by: { id: string; title: string } | null;
  superseded_at: string | null;
  superseded_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  summary: string | null;
  file: DocumentFile | null;
  metadata: {
    academic_year: string | null;
    course: string | null;
    semester: number | null;
    audience: Audience;
    tags: string[];
    extracted_dates: ExtractedDate[];
  };
}

export interface DocumentVersion {
  id: string;
  version_number: number;
  created_at: string;
  is_current: boolean;
}

export interface ProcessingEntry {
  id: string;
  version_number: number;
  processing_status: string;
  ocr_status: string | null;
  page_count: number | null;
  has_extracted_text: boolean;
}

export interface ImportantDate {
  id: string;
  date: string;
  label: string | null;
  context: string | null;
  source_document_id: string;
  source_document_title: string;
}

export interface Bookmark {
  id: string;
  document_id: string;
  document_title: string;
  document_type: DocumentType;
  document_status: DocumentStatus;
  published_at: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  status: string;
}
