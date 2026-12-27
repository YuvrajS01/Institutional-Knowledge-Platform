import { createCanvas } from '@napi-rs/canvas';
import type { RenderParameters } from 'pdfjs-dist/types/src/display/api.js';

import { withPdf } from './open-pdf.js';

/** About 150 dpi for an A4 page: enough for printed text without using much memory. */
const TARGET_WIDTH_PX = 1700;
/** Keeps an oddly shaped page (a long strip, say) from needing a huge image. */
const MAX_HEIGHT_PX = 4000;

/** Turns the pages of a scanned PDF into PNG images, one at a time, for OCR. */
export function rasterizePdf(buffer: Buffer, maxPages: number): AsyncGenerator<Buffer> {
  return withPdf(buffer, async function* (pdf) {
    for (let number = 1; number <= Math.min(pdf.numPages, maxPages); number++) {
      const page = await pdf.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(TARGET_WIDTH_PX / size.width, MAX_HEIGHT_PX / size.height),
      });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({
        canvas: canvas as unknown as RenderParameters['canvas'],
        viewport,
        background: 'white',
      }).promise;
      page.cleanup();
      yield await canvas.encode('png');
    }
  });
}
