/*
  Word-level diff (longest common subsequence over words and the spaces
  between them), for "Show changes" between a student's writing and the
  tutor's correction. Spaces sandwiched between two changes fold into them,
  so "its" → "it is" reads as one change, not three.
*/

export type DiffPart = { type: 'same' | 'add' | 'del'; text: string };

const tokens = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];

export function wordDiff(before: string, after: string): DiffPart[] {
  const A = tokens(before);
  const B = tokens(after);

  // Common prefix and suffix need no table
  let start = 0;
  while (start < A.length && start < B.length && A[start] === B[start]) start++;
  let endA = A.length;
  let endB = B.length;
  while (endA > start && endB > start && A[endA - 1] === B[endB - 1]) {
    endA--;
    endB--;
  }
  const a = A.slice(start, endA);
  const b = B.slice(start, endB);
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const dp = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }

  const raw: DiffPart[] = [];
  const push = (type: DiffPart['type'], text: string) => {
    if (!text) return;
    const last = raw[raw.length - 1];
    if (last && last.type === type) last.text += text;
    else raw.push({ type, text });
  };
  push('same', A.slice(0, start).join(''));
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('same', a[i]);
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
      push('del', a[i++]);
    } else {
      push('add', b[j++]);
    }
  }
  while (i < n) push('del', a[i++]);
  while (j < m) push('add', b[j++]);
  push('same', A.slice(endA).join(''));

  // Fold whitespace-only runs between changes into the change
  const out: DiffPart[] = [];
  let k = 0;
  while (k < raw.length) {
    const p = raw[k];
    if (p.type === 'same') {
      out.push(p);
      k++;
      continue;
    }
    let del = '';
    let add = '';
    while (k < raw.length) {
      const q = raw[k];
      if (q.type === 'del') del += q.text;
      else if (q.type === 'add') add += q.text;
      else if (/^\s+$/.test(q.text) && k + 1 < raw.length && raw[k + 1].type !== 'same') {
        del += q.text;
        add += q.text;
      } else break;
      k++;
    }
    // Spaces both sides share stay outside the highlight
    const lead = del && add ? (del.match(/^\s+/)?.[0] ?? '') : '';
    const sharedLead = lead && add.startsWith(lead) ? lead : '';
    const trail = del && add ? (del.match(/\s+$/)?.[0] ?? '') : '';
    const sharedTrail = trail && add.endsWith(trail) && del.length > trail.length && add.length > trail.length ? trail : '';
    if (sharedLead) {
      del = del.slice(sharedLead.length);
      add = add.slice(sharedLead.length);
      appendSame(out, sharedLead);
    }
    if (sharedTrail) {
      del = del.slice(0, -sharedTrail.length);
      add = add.slice(0, -sharedTrail.length);
    }
    if (del) out.push({ type: 'del', text: del });
    if (add) out.push({ type: 'add', text: add });
    if (sharedTrail) appendSame(out, sharedTrail);
  }
  // Merge neighbouring unchanged runs created above
  return out.reduce<DiffPart[]>((acc, p) => {
    const last = acc[acc.length - 1];
    if (last && last.type === 'same' && p.type === 'same') last.text += p.text;
    else acc.push({ ...p });
    return acc;
  }, []);
}

function appendSame(out: DiffPart[], text: string) {
  const last = out[out.length - 1];
  if (last && last.type === 'same') last.text += text;
  else out.push({ type: 'same', text });
}

/** Number of separate changes (a replacement counts once) */
export function changeCount(parts: DiffPart[]) {
  let n = 0;
  for (let k = 0; k < parts.length; k++) {
    if (parts[k].type === 'same') continue;
    n++;
    if (parts[k].type === 'del' && parts[k + 1]?.type === 'add') k++;
  }
  return n;
}
