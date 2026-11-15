/** Small valid two-page document; large boundary bytes are generated only at runtime. */
export function privatePdfFixture({ scan = false, atCap = false }: { scan?: boolean; atCap?: boolean } = {}): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...[1, 2].map(page => {
      const content = scan ? '' : `BT /F1 18 Tf 50 700 Td (Private material page ${page}) Tj ET`;
      return `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    }),
  ];
  function build(padding: number) {
    const parts = [Buffer.from('%PDF-1.7\n')];
    if (padding) {
      const filler = Buffer.alloc(padding);
      for (let index = 0; index < filler.length; index++) filler[index] = index % 128 === 0 ? 37 : index % 128 === 127 || index === filler.length - 1 ? 10 : 65 + index % 26;
      parts.push(filler);
    }
    const offsets = [0]; let length = parts.reduce((total, part) => total + part.length, 0);
    for (const [index, object] of objects.entries()) {
      offsets.push(length); const part = Buffer.from(`${index + 1} 0 obj\n${object}\nendobj\n`); parts.push(part); length += part.length;
    }
    const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
    parts.push(Buffer.from(xref)); return Buffer.concat(parts);
  }
  if (!atCap) return build(0);
  let padding = 26214400 - build(0).length;
  for (;;) { const bytes = build(padding); if (bytes.length === 26214400) return bytes; padding += 26214400 - bytes.length; }
}
