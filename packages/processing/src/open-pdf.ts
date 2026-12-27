import { createRequire } from 'node:module';
import path from 'node:path';

import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const root = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));

/**
 * Opens a PDF with PDF.js, runs `use`, and frees its memory. Everything that
 * reads PDFs goes through here: PDF.js keeps its worker in a global, so a second
 * copy in the same process (as in `unpdf`) breaks the first.
 */
export async function* withPdf<T>(
  buffer: Buffer,
  use: (pdf: Awaited<ReturnType<typeof getDocument>['promise']>) => AsyncGenerator<T>,
): AsyncGenerator<T> {
  const loading = getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
    // For PDFs that rely on fonts or Asian character maps they don't include.
    standardFontDataUrl: `${path.join(root, 'standard_fonts')}/`,
    cMapUrl: `${path.join(root, 'cmaps')}/`,
    cMapPacked: true,
  });
  try {
    yield* use(await loading.promise);
  } finally {
    await loading.destroy();
  }
}
