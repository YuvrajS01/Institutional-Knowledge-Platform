import mammoth from 'mammoth';

import { withPdf } from './open-pdf.js';
import {
  MIME_DOCX,
  MIME_PDF,
  MIME_PLAIN_TEXT,
  type ExtractionMethod,
  type TextExtractionInput,
  type TextExtractionResult,
  type TextExtractor,
} from './text-extractor.js';

/**
 * PDF text extraction via PDF.js, which runs fully locally (ADR-007 local-first).
 *
 * Plain text is returned as it is, and Word (.docx) files through `mammoth`. For
 * everything else (e.g.
 * scanned images) the adapter reports `method: 'none'` and the orchestration
 * layer decides whether OCR is required.
 */
export class PdfTextExtractor implements TextExtractor {
  async extract(input: TextExtractionInput): Promise<TextExtractionResult> {
    if (input.mimeType === MIME_PLAIN_TEXT) {
      const text = input.buffer.toString('utf8');
      return { text, pages: [text], pageCount: 1, method: 'plaintext' };
    }

    if (input.mimeType === MIME_PDF) {
      return this.extractPdf(input.buffer);
    }

    if (input.mimeType === MIME_DOCX) {
      const { value } = await mammoth.extractRawText({ buffer: input.buffer });
      const text = value.trim();
      // Word files have no fixed pages; they depend on the fonts of whoever opens them.
      return { text, pages: [], pageCount: null, method: 'docx' };
    }

    return { text: '', pages: [], pageCount: null, method: 'none' };
  }

  private async extractPdf(buffer: Buffer): Promise<TextExtractionResult> {
    // Blank pages stay in the list: a page's position is its page number.
    const pages: string[] = [];
    const texts = withPdf(buffer, async function* (pdf) {
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const { items } = await page.getTextContent();
        page.cleanup();
        yield items
          .map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ''}` : ''))
          .join('');
      }
    });
    for await (const text of texts) pages.push(text.trim());

    return {
      text: pages.filter((page) => page.length > 0).join('\n\n'),
      pages,
      pageCount: pages.length,
      method: 'native',
    };
  }
}

export function createTextExtractor(): TextExtractor {
  return new PdfTextExtractor();
}

export type { ExtractionMethod, TextExtractionResult };
