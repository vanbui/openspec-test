import type { DB } from './types';

/*
  Learn-area changes (classes, practice, progress, announcements), as plain
  functions on a draft copy of the data, like actions.ts.
*/

/** Marks every announcement in the list as read by this person; returns how many changed */
export function markAllAnnouncementsRead(db: DB, ids: string[], personId: string) {
  let n = 0;
  for (const a of db.announcements) {
    if (!ids.includes(a.id) || a.readBy.includes(personId)) continue;
    a.readBy.push(personId);
    n += 1;
  }
  return n;
}
