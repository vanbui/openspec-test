import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * The saved views' Server Actions (18-UI-SPEC §12 X4; D-09): each validates its input, calls the one service function,
 * and answers with the data or X4's sentence for the refusal, never the served message. Strapi's rules are 18-10's.
 */

const service = vi.hoisted(() => ({
  listSavedViews: vi.fn(),
  createSavedView: vi.fn(),
  updateSavedView: vi.fn(),
  deleteSavedView: vi.fn(),
}));
vi.mock('./saved-views-service', () => service);

const { createSavedViewAction, deleteSavedViewAction, listSavedViewsAction, updateSavedViewAction } = await import('./saved-views-actions');

const DEFINITION = { schemaVersion: 1, columns: [{ key: 'riskNumber' }], sort: [], filters: [] };
const VIEW = {
  id: 'view-1', viewKey: 'assessment-risks', name: 'High risks by date', visibility: 'personal', owner: { documentId: 'bob', displayName: 'Bob Doe' },
  mine: true, definition: DEFINITION, updatedAt: '2026-11-21T00:00:00.000Z',
};
const refused = (status: number, reason?: string) => ({ data: null, error: { message: 'CSRM saved view refused.', status, ...(reason ? { reason } : {}) } });

beforeEach(() => {
  for (const fn of Object.values(service)) fn.mockReset();
});

describe('the saved views actions (X4)', () => {
  it('lists, creates, updates and deletes through the service', async () => {
    service.listSavedViews.mockResolvedValue({ data: [VIEW], error: null });
    service.createSavedView.mockResolvedValue({ data: VIEW, error: null });
    service.updateSavedView.mockResolvedValue({ data: { ...VIEW, visibility: 'analysts' }, error: null });
    service.deleteSavedView.mockResolvedValue({ data: undefined, error: null });
    expect(await listSavedViewsAction({ viewKey: 'assessment-risks' })).toEqual({ ok: true, data: [VIEW] });
    expect(await createSavedViewAction({ viewKey: 'assessment-risks', name: '  High risks by date ', definition: DEFINITION })).toEqual({ ok: true, data: VIEW });
    expect(service.createSavedView).toHaveBeenCalledWith({ viewKey: 'assessment-risks', name: 'High risks by date', definition: DEFINITION });
    expect(await updateSavedViewAction({ viewId: 'view-1', changes: { visibility: 'analysts' } })).toMatchObject({ ok: true });
    expect(await deleteSavedViewAction({ viewId: 'view-1' })).toEqual({ ok: true, data: null });
  });

  it('maps 403 NOT_VIEW_OWNER to X4 with the owner’s name', async () => {
    service.updateSavedView.mockResolvedValue(refused(403, 'NOT_VIEW_OWNER'));
    expect(await updateSavedViewAction({ viewId: 'view-sam', changes: { name: 'Mine now' }, context: { ownerName: 'Sam Doe' } })).toEqual({
      ok: false, status: 403, reason: 'NOT_VIEW_OWNER', message: 'Only Sam Doe can change this view. Save it as your own view instead.',
    });
    service.deleteSavedView.mockResolvedValue(refused(403, 'NOT_VIEW_OWNER'));
    expect(await deleteSavedViewAction({ viewId: 'view-sam', context: { ownerName: 'Sam Doe' } })).toMatchObject({
      message: 'Only Sam Doe can change this view. Save it as your own view instead.',
    });
  });

  it('maps a name clash, a missing view and anything else to X4', async () => {
    service.createSavedView.mockResolvedValue(refused(409, 'SAVED_VIEW_NAME_TAKEN'));
    expect(await createSavedViewAction({ viewKey: 'assessment-risks', name: 'High risks by date', definition: DEFINITION })).toMatchObject({
      ok: false, reason: 'SAVED_VIEW_NAME_TAKEN', message: 'You already have a view called “High risks by date”.',
    });
    service.deleteSavedView.mockResolvedValue(refused(404));
    expect(await deleteSavedViewAction({ viewId: 'gone' })).toMatchObject({ ok: false, status: 404, message: 'That view is no longer available. Showing Standard.' });
    service.createSavedView.mockResolvedValue(refused(409, 'SAVED_VIEW_LIMIT'));
    expect(await createSavedViewAction({ viewKey: 'assessment-risks', name: 'Fifty-first', definition: DEFINITION })).toMatchObject({ message: 'We couldn’t save the view. Try again.' });
    service.listSavedViews.mockResolvedValue({ data: null, error: { message: 'Network failure' } });
    expect(await listSavedViewsAction({ viewKey: 'assessment-risks' })).toMatchObject({ ok: false, message: 'We couldn’t save the view. Try again.' });
  });

  it('refuses an invalid input before any call', async () => {
    expect(await createSavedViewAction({ viewKey: 'other-table', name: 'x', definition: DEFINITION })).toMatchObject({ ok: false, status: 400 });
    expect(await createSavedViewAction({ viewKey: 'assessment-risks', name: '   ', definition: DEFINITION })).toMatchObject({ ok: false, status: 400 });
    expect(await createSavedViewAction({ viewKey: 'assessment-risks', name: 'x'.repeat(81), definition: DEFINITION })).toMatchObject({ ok: false, status: 400 });
    expect(await updateSavedViewAction({ viewId: 'view-1', changes: {} })).toMatchObject({ ok: false, status: 400 });
    expect(await updateSavedViewAction({ viewId: 'view-1', changes: { owner: 'sam' } })).toMatchObject({ ok: false, status: 400 });
    expect(service.createSavedView).not.toHaveBeenCalled();
    expect(service.updateSavedView).not.toHaveBeenCalled();
  });
});
