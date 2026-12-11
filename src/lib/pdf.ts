// PDF text extraction with PDF.js. Loaded lazily so the main bundle stays small.
export async function extractPdfText(file: File, onProgress?: (page: number, total: number) => void): Promise<{ text: string; pages: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const total = doc.numPages;
  const max = Math.min(total, 300);
  let text = '';
  for (let i = 1; i <= max; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let line = '';
    for (const it of content.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = it.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 4) {
        text += line.trimEnd() + '\n';
        if (Math.abs(y - lastY) > 18) text += '\n';
        line = '';
      }
      line += it.str + (it.hasEOL ? '' : ' ');
      lastY = y;
    }
    text += line.trimEnd() + '\n\n';
    onProgress?.(i, max);
  }
  return { text: text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), pages: total };
}
