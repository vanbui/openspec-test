import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageHeader } from '@/components/csrm/page-header';
import { ErrorState } from '@/components/states/states';
import { SETTING_DESCRIPTIONS, SETTING_LABELS, isSettingKey, type SettingKey } from '@/features/configuration/configuration-domain';
import { ConfigurationPermissionState } from '@/features/configuration/configuration-index';
import { asSettingDetail } from '@/features/configuration/configuration-schema';
import { getConfigurationSetting } from '@/features/configuration/configuration-service';
import { SettingPage } from '@/features/configuration/setting-page';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';

type Props = { params: Promise<{ settingKey: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { settingKey } = await params;
  return isSettingKey(settingKey) ? { title: `${SETTING_LABELS[settingKey]} | IdamBox CSRM` } : {};
}

function SettingHeader({ settingKey }: { settingKey: SettingKey }) {
  return <PageHeader description={SETTING_DESCRIPTIONS[settingKey]} title={SETTING_LABELS[settingKey]} />;
}

/**
 * One setting's page (22-20; D-10, D-24; 22-UI-SPEC §6). An unknown key is not found; configuration:manage is checked
 * before any read, so anyone else sees §2's configuration state (SC4); Strapi refuses the read itself, and its 403 renders
 * the same.
 */
export default async function SettingRoute({ params }: Props) {
  const { settingKey } = await params;
  if (!isSettingKey(settingKey)) notFound();
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('configuration:manage', granted)) return <><SettingHeader settingKey={settingKey} /><ConfigurationPermissionState /></>;

  const result = await getConfigurationSetting(settingKey);
  if (result.error?.status === 403) return <><SettingHeader settingKey={settingKey} /><ConfigurationPermissionState /></>;
  if (result.error) {
    return (
      <>
        <SettingHeader settingKey={settingKey} />
        <ErrorState action={{ label: 'Try again', href: `/app/admin/configuration/${settingKey}` }} noun={SETTING_LABELS[settingKey]} />
      </>
    );
  }
  return <SettingPage setting={asSettingDetail(result.data.data)} />;
}
