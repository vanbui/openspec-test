import type { Page } from '@playwright/test';
import type { Target } from './targets';

type Listed = { ID: string; To: { Address: string }[] };

/**
 * The single set-password link Keycloak sent this person, or null while it has not arrived. Read from a browser tab
 * on Mailpit's own origin, so the audience sees the inbox, and because only browsers resolve `*.localhost` by
 * themselves (03-CONTEXT D-02).
 */
export async function findSetPasswordLink(mailbox: Page, target: Target, recipient: string): Promise<string | null> {
  if (new URL(mailbox.url()).origin !== target.mail) await mailbox.goto(`${target.mail}/`);
  else await mailbox.reload();
  const answer = await mailbox.evaluate(async (to) => {
    const read = async (path: string) => {
      const response = await fetch(path, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`showcase: Mailpit answered ${path.split('?')[0]} with ${response.status}`);
      return response.json();
    };
    const { messages } = await read(`/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`) as { messages: Listed[] };
    const mine = messages.filter((message) => message.To.length === 1 && message.To[0].Address === to);
    if (mine.length !== 1) return { count: mine.length, body: '' };
    const { Text, HTML } = await read(`/api/v1/message/${encodeURIComponent(mine[0].ID)}`) as { Text?: string; HTML?: string };
    return { count: 1, body: `${Text ?? ''}\n${HTML ?? ''}` };
  }, recipient);
  if (answer.count === 0) return null;
  if (answer.count > 1) throw new Error('showcase: more than one email reached this run\'s person');
  const links = new Set((answer.body.match(/https:\/\/[^\s<>"']+/g) ?? [])
    .filter((link) => link.includes('/login-actions/action-token')).map((link) => link.replaceAll('&amp;', '&')));
  if (links.size !== 1) throw new Error('showcase: the email does not carry exactly one set-password link');
  const [link] = links;
  if (new URL(link).origin !== target.auth) throw new Error('showcase: the set-password link does not point at this target\'s Keycloak');
  return link;
}
