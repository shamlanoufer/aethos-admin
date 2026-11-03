// ============================================================================================
//  pdfKit.ts — the console's own PDF writer and file-saver, shared by every "Download (PDF)" button.
//
//  A text-only A4 page needs five objects and a byte-accurate xref table, which is cheaper to write
//  once here than to pull a PDF library into the bundle for two buttons. Keeping it in one place is
//  also what lets a button labelled "(PDF)" be literally true everywhere it appears.
// ============================================================================================

/**
 * Build a genuine single-page PDF: `title` on the first line, then one `lines` entry per row at a
 * fixed leading. Non-ASCII glyphs are folded to spaces because the string length doubles as the
 * stream /Length, so every byte the writer emits has to count as one.
 */
export const buildPdf = (title: string, lines: string[]): Blob => {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, ' ');
  const content = ['BT', '/F1 13 Tf', '54 790 Td', '16 TL', `(${esc(title)}) Tj`, '/F1 9 Tf', ...lines.map((l) => `T* (${esc(l)}) Tj`), 'ET'].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
};

/** Save a blob through a throwaway anchor, releasing the object URL once the download has started. */
export const download = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

/**
 * Byte size formatted for the download lists. A hand-built text PDF is a couple of kilobytes, so the unit has to
 * follow the magnitude - a fixed MB denominator would render every real artifact as "0.0 MB".
 */
export const sizeOf = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Hex SHA-256 of the bytes a compile step just produced, so a verification stamp can describe the real artifact.
 * SubtleCrypto only exists in a secure context; null means "no digest available", and callers must say that out loud
 * rather than print a hash they did not compute.
 */
export const digestOf = async (blob: Blob): Promise<string | null> => {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const hash = await subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
};
