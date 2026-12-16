/*
  Word diff between the student's essay and a corrected copy: words keep
  their trailing space, so a change reads as "alot → a lot" and whitespace
  alone never counts as a change.
*/

export type DiffPart = { type: 'same' | 'del' | 'ins'; text: string };

const tokens = (s: string) => s.match(/\s*\S+\s*/g) ?? [];
const key = (t: string) => t.trim();

export function diffWords(a: string, b: string): DiffPart[] {
  const A = tokens(a);
  const B = tokens(b);
  // Trim the common start and end so the table stays small
  let start = 0;
  while (start < A.length && start < B.length && key(A[start]) === key(B[start])) start++;
  let endA = A.length;
  let endB = B.length;
  while (endA > start && endB > start && key(A[endA - 1]) === key(B[endB - 1])) {
    endA--;
    endB--;
  }
  const a2 = A.slice(start, endA);
  const b2 = B.slice(start, endB);
  const n = a2.length;
  const m = b2.length;
  // Longest common subsequence, filled from the end
  const w = m + 1;
  const L = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i * w + j] = key(a2[i]) === key(b2[j]) ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    }
  }
  const out: DiffPart[] = [];
  const push = (type: DiffPart['type'], text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += text;
    else out.push({ type, text });
  };
  for (const t of B.slice(0, start)) push('same', t);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (key(a2[i]) === key(b2[j])) {
      push('same', b2[j]);
      i++;
      j++;
    } else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) {
      push('del', a2[i++]);
    } else {
      push('ins', b2[j++]);
    }
  }
  while (i < n) push('del', a2[i++]);
  while (j < m) push('ins', b2[j++]);
  for (const t of B.slice(endB)) push('same', t);
  return out;
}

/** Number of separate changes (a removal next to an insertion counts once) */
export function changeCount(parts: DiffPart[]) {
  let n = 0;
  let inChange = false;
  for (const p of parts) {
    if (p.type === 'same') inChange = false;
    else if (!inChange) {
      n++;
      inChange = true;
    }
  }
  return n;
}
