import type { Metadata } from 'next';

import { PageHeader } from '@/components/csrm/page-header';
import { ErrorState, PermissionDeniedState } from '@/components/states/states';
import {
  CONFIGURATION_PERMISSION_DESCRIPTION,
  CONFIGURATION_PERMISSION_TITLE,
  DIVISIONS_DESCRIPTION,
  DIVISIONS_HEADING,
} from '@/features/configuration/configuration-domain';
import { ListEditor } from '@/features/lists/list-editor';
import { parseListShow } from '@/features/lists/lists-domain';
import { asListDivision } from '@/features/lists/lists-schema';
import { listDivisions } from '@/features/lists/lists-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

export const metadata: Metadata = { title: `${DIVISIONS_HEADING} | IdamBox CSRM` };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function DivisionsHeader() {
  return <PageHeader description={DIVISIONS_DESCRIPTION} title={DIVISIONS_HEADING} />;
}

function DivisionsPermissionState() {
  return <PermissionDeniedState description={CONFIGURATION_PERMISSION_DESCRIPTION} title={CONFIGURATION_PERMISSION_TITLE} />;
}

/**
 * Divisions and business units (22-21; D-19, D-24; 22-UI-SPEC §1.2, §2, §7). configuration:manage is checked before any
 * read, so anyone else sees §2's configuration state and the page reads nothing (SC4); Strapi refuses the read itself
 * (22-10), and its 403 renders the same. `Show` is kept in the address (`?show=retired`).
 */
export default async function DivisionsPage({ searchParams }: Props) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('configuration:manage', granted)) return <><DivisionsHeader /><DivisionsPermissionState /></>;

  const result = await listDivisions();
  if (result.error?.status === 403) return <><DivisionsHeader /><DivisionsPermissionState /></>;
  if (result.error) {
    return <><DivisionsHeader /><ErrorState action={{ label: 'Try again', href: '/app/admin/divisions' }} noun="the divisions" /></>;
  }
  const { show } = await searchParams;
  return (
    <ListEditor
      description={DIVISIONS_DESCRIPTION}
      divisions={result.data.data.map(asListDivision)}
      show={parseListShow(show)}
      title={DIVISIONS_HEADING}
    />
  );
}
