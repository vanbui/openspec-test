import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

/*
 * Phase 21 (21-10; D-25, F-B23; Phase 7 D-16, T-07-07-01; 07 §6.3): the one capability check every report page reads,
 * moved unchanged from the report page so the report page and the records page decide the permission state one way.
 * Each page resolves it before the key is even read, in the page and in its metadata, so a viewer who may not read
 * reports gets the same header, state and document title at every report and records URL, cannot tell a real key from
 * an invented one, and issues no analyst read. Presentation only: Strapi authorises every read itself.
 */

/** The one title a viewer who may not read reports sees on every report URL, and an analyst on an unknown key. */
export const reportsMetadataTitle = 'Reports | IdamBox CSRM';

/** The session's capabilities, or none without a session. */
export async function reportSessionCapabilities(): Promise<ReadonlySet<Capability>> {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  return session ? sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
}

export async function canReadReports(): Promise<boolean> {
  return can('assessment:review', await reportSessionCapabilities());
}
