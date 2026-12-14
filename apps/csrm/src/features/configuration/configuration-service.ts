import 'server-only';

import {
  createStrapiClient,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import type { SettingKey, SettingValue } from './configuration-domain';
import {
  configurationSettingDetailResponseSchema,
  configurationSettingListResponseSchema,
  type ConfigurationSettingDetailResponse,
  type ConfigurationSettingList,
} from './configuration-schema';

/*
 * Phase 22 (22-20; D-10, D-24): the Admin's configuration through the typed API layer. Strapi refuses everyone without the
 * configuration operations before anything is read (22-05), and the pages check configuration:manage first. The write
 * carries the version the Admin read and a reason; Strapi's parser decides it.
 */

export const responseParserModule = {
  modulePath: 'features/configuration/configuration-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'configuration.listConfigurationSettings', component: 'ConfigurationSettingListResponse', parser: configurationSettingListResponseSchema },
    { label: 'configuration.getConfigurationSetting', component: 'ConfigurationSettingDetailResponse', parser: configurationSettingDetailResponseSchema },
    { label: 'configuration.updateConfigurationSetting', component: 'ConfigurationSettingDetailResponse', parser: configurationSettingDetailResponseSchema },
  ] as const satisfies readonly ContractResponseParser[],
};

type ClientResponse = { data?: unknown; error?: unknown; response: { status: number } };

async function request<T>(
  invoke: (client: StrapiClient) => Promise<ClientResponse>,
  parse: (payload: unknown) => T,
): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await invoke(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

/** The five settings, in their fixed order. */
export async function listConfigurationSettings(): Promise<TransportResult<ConfigurationSettingList>> {
  return request(
    (client) => client.GET('/v1/configuration_settings'),
    (payload) => configurationSettingListResponseSchema.parse(payload),
  );
}

/** One setting with its five latest changes. */
export async function getConfigurationSetting(key: SettingKey): Promise<TransportResult<ConfigurationSettingDetailResponse>> {
  return request(
    (client) => client.GET('/v1/configuration_settings/{settingKey}', { params: { path: { settingKey: key } } }),
    (payload) => configurationSettingDetailResponseSchema.parse(payload),
  );
}

/**
 * The Admin's change to one setting: the whole new value, the version read and the reason. A stale version is 409
 * CONFIGURATION_CHANGED with the setting as it stands (`current`); a refused value is 400 CONFIGURATION_INVALID with its
 * `problems`; the transport keeps both beside their reason only.
 */
export async function updateConfigurationSetting(
  key: SettingKey,
  input: { value: SettingValue; expectedVersion: number; reason: string },
): Promise<TransportResult<ConfigurationSettingDetailResponse>> {
  return request(
    (client) => client.PUT('/v1/configuration_settings/{settingKey}', {
      params: { path: { settingKey: key } },
      body: { value: input.value, expectedVersion: input.expectedVersion, reason: input.reason },
    }),
    (payload) => configurationSettingDetailResponseSchema.parse(payload),
  );
}
