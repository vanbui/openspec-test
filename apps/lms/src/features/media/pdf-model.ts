/** User controls never permit fractional pages or out-of-range scales. */
export function pdfPage(value: string, count: number): number | undefined {
  const page = /^[1-9]\d*$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(page) && page <= count ? page : undefined;
}
export function pdfZoom(value: number, direction: -1 | 1): number {
  return Math.max(50, Math.min(200, value + direction * 25));
}
export function pdfHasText(items: readonly unknown[]): boolean {
  return items.some(item => !!item && typeof item === 'object' && 'str' in item && typeof item.str === 'string' && item.str.trim().length > 0);
}

type ReadingNode = { children: ReadingNode[]; role?: string } | { id: string; type?: string };
/** Follow tagged content order when supplied, retaining all untagged text as a fallback. */
export function pdfReadingText(items: readonly unknown[], tree?: ReadingNode | null): string[] {
  const groups: Array<{ id?: string; text: string }> = [];
  const stack: Array<string | undefined> = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if ('type' in item && item.type === 'beginMarkedContentProps') stack.push('id' in item && typeof item.id === 'string' ? item.id : undefined);
    else if ('type' in item && item.type === 'beginMarkedContent') stack.push(undefined);
    else if ('type' in item && item.type === 'endMarkedContent') stack.pop();
    else if ('str' in item && typeof item.str === 'string' && item.str.trim()) groups.push({ id: [...stack].reverse().find(Boolean), text: item.str });
  }
  const ordered: number[] = [];
  const visit = (node: ReadingNode) => {
    if ('children' in node) node.children.forEach(visit);
    else groups.forEach((group, index) => { if (group.id === node.id && !ordered.includes(index)) ordered.push(index); });
  };
  if (tree) visit(tree);
  groups.forEach((_, index) => { if (!ordered.includes(index)) ordered.push(index); });
  return ordered.map(index => groups[index].text);
}
