import type { Draft } from '@/components/risk/decide';

/*
  Unfinished decisions are kept for the browser tab, so leaving the desk
  (back, a nav link, a reload) never throws away what was typed. A draft is
  dropped when its decision is recorded.
*/

const KEY = 'csrm-decision-drafts';

type Stored = Record<string, Draft>;

const keyOf = (meId: string, riskId: string) => `${meId}:${riskId}`;

function readAll(): Stored {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : {};
  } catch {
    return {};
  }
}

/** Drafts this person left on these risks, by risk id */
export function loadDrafts(meId: string, riskIds: string[]): Record<string, Draft> {
  const all = readAll();
  const out: Record<string, Draft> = {};
  for (const id of riskIds) {
    const d = all[keyOf(meId, id)];
    if (d) out[id] = d;
  }
  return out;
}

/** Replace this person's drafts for these risks with the ones given */
export function saveDrafts(meId: string, riskIds: string[], drafts: Record<string, Draft>) {
  try {
    const all = readAll();
    for (const id of riskIds) {
      if (drafts[id]) all[keyOf(meId, id)] = drafts[id];
      else delete all[keyOf(meId, id)];
    }
    window.sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: drafts still live in the desk while it is open */
  }
}
