import type { Metadata } from 'next';

import { PageHeader } from '@/components/csrm/page-header';
import { CONFIGURATION_DESCRIPTION, CONFIGURATION_HEADING } from '@/features/configuration/configuration-domain';
import { ConfigurationIndex, ConfigurationIndexError, ConfigurationPermissionState } from '@/features/configuration/configuration-index';
import { asSettingSummary } from '@/features/configuration/configuration-schema';
import { listConfigurationSettings } from '@/features/configuration/configuration-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

export const metadata: Metadata = { title: `${CONFIGURATION_HEADING} | IdamBox CSRM` };

function ConfigurationHeader() {
  return <PageHeader description={CONFIGURATION_DESCRIPTION} title={CONFIGURATION_HEADING} />;
}

/**
 * The configuration index (22-20; D-24; 22-UI-SPEC §5). configuration:manage is checked before any read, so anyone else
 * sees §2's configuration state and the page reads nothing (SC4); Strapi refuses the read itself, and its 403 renders the
 * same.
 */
export default async function ConfigurationPage() {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('configuration:manage', granted)) return <><ConfigurationHeader /><ConfigurationPermissionState /></>;

  const result = await listConfigurationSettings();
  if (result.error?.status === 403) return <><ConfigurationHeader /><ConfigurationPermissionState /></>;
  if (result.error) return <><ConfigurationHeader /><ConfigurationIndexError /></>;
  return <><ConfigurationHeader /><ConfigurationIndex settings={result.data.data.map(asSettingSummary)} /></>;
}
