import { expect, type BrowserContext, type Page, type Request } from '@playwright/test';

/** Capture the framework's real wire format; replay with the context's current cookies. */
export async function captureStudentAction(page: Page, invoke: () => Promise<unknown>): Promise<Request> {
  const sent = page.waitForRequest(request => request.method() === 'POST' && Boolean(request.headers()['next-action']));
  await invoke();
  const action = await sent;
  expect(action.postDataBuffer()?.length).toBeGreaterThan(0);
  return action;
}
export async function replayStudentAction(context: BrowserContext, action: Request) {
  const original = action.headers();
  const response = await context.request.post(action.url(), {
    headers: { 'next-action': original['next-action']!, 'content-type': original['content-type']!, origin: new URL(action.url()).origin, referer: action.url() },
    data: action.postDataBuffer()!,
  });
  expect(response.status()).toBe(200);
  return response.text();
}
