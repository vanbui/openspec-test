import { PageHeader } from '@/components/csrm/page-header';
import { ErrorState, PermissionDeniedState } from '@/components/states/states';
import { RequestForm } from '@/features/requests/request-form';
import { getRequestFormMetadata, searchInformationAssets, searchInformationSystems } from '@/features/requests/request-service';
import { pageHeadings, routeTitle } from '@/config/navigation/page-headings';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { draftOwnerKey } from '@/lib/session-drafts/draft-owner-key';

export const metadata = { title: routeTitle(pageHeadings.newRequest) };

export default async function NewRequestPage() {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('assessment-request:create', granted)) {
    return <><PageHeader description="Save a structured draft now and submit it when it is ready for assessment." title={pageHeadings.newRequest} /><PermissionDeniedState area="create requests" /></>;
  }

  /* 22-29 (D-19; 22-UI-SPEC §7.3): Division and Business unit choose from the Admin's lists. */
  const [systems, assets, lists] = await Promise.all([searchInformationSystems(), searchInformationAssets(), getRequestFormMetadata()]);
  const error = systems.error ?? assets.error ?? lists.error;

  return (
    <>
      <PageHeader description="Save a structured draft now and submit it when it is ready for assessment." title={pageHeadings.newRequest} />
      {error ? error.status === 403 ? <PermissionDeniedState /> : <ErrorState /> : (
        /* 14-UI-SPEC §2.1 (D-26): files chosen with the request are kept in the tab under the signed-in person's key. */
        <RequestForm assets={assets.data ?? []} divisions={lists.data ?? []} draftOwnerKey={session ? draftOwnerKey(session) : null} mode="create" systems={systems.data ?? []} />
      )}
    </>
  );
}
