'use client';

import { useEffect } from 'react';

/*
  Next puts the layout's default title back after a client navigation, so
  the title is held here and re-applied when the head changes. A layout and
  its page may both name a title; one list and one observer mean they never
  fight: the title set last wins.
*/
const titles: { title: string }[] = [];
let observer: MutationObserver | null = null;

function apply() {
  const top = titles[titles.length - 1];
  if (top && document.title !== top.title) document.title = top.title;
}

/** Sets the browser tab title: "To do · LMS" */
export function usePageTitle(title: string) {
  useEffect(() => {
    const entry = { title: `${title} · LMS` };
    titles.push(entry);
    apply();
    if (!observer) {
      observer = new MutationObserver(apply);
      observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    }
    return () => {
      const i = titles.indexOf(entry);
      if (i >= 0) titles.splice(i, 1);
      if (titles.length) apply();
      else {
        observer?.disconnect();
        observer = null;
      }
    };
  }, [title]);
}
