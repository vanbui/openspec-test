import type { ConfigurationSettingKey, SettingValueByKey } from "./configuration-settings";

/*
 * Phase 22 (22-05; D-10; docs/contract-gaps/phase-22-configuration-and-change-log.md "The store"): the Admin's settings
 * as committed, one in-memory store per Strapi process (R-08-36). The boot loads it once from the setting rows
 * (`loadConfigurationStore`), and a committed change replaces one key's entry from the transaction's `onCommit`, so a
 * rolled-back change never reaches it. A key with no entry has no stored row and reads its code default. The
 * configuration points (22-06) import this module alone, so they stay free of Strapi and of any import cycle: it imports
 * types only.
 *
 * `resetConfigurationStore` is for tests only: it empties the store so a test starts as a fresh database does.
 */

export type StoredSettingChangedBy = { documentId: string; displayName: string };

export type StoredSetting<K extends ConfigurationSettingKey = ConfigurationSettingKey> = {
  key: K;
  value: SettingValueByKey[K];
  version: number;
  changedAt: string;
  changedBy: StoredSettingChangedBy | null;
};

const store = new Map<ConfigurationSettingKey, StoredSetting>();

/** The committed setting of `key`, or undefined when no row is stored. */
export function storedSetting<K extends ConfigurationSettingKey>(key: K): StoredSetting<K> | undefined {
  return store.get(key) as StoredSetting<K> | undefined;
}

/** The committed value of `key`, or undefined when no row is stored. */
export function storedSettingValue<K extends ConfigurationSettingKey>(key: K): SettingValueByKey[K] | undefined {
  return storedSetting(key)?.value;
}

/** Replaces one key's entry; called from a committed transaction's `onCommit` and by the boot load. */
export function replaceStoredSetting<K extends ConfigurationSettingKey>(stored: StoredSetting<K>): void {
  store.set(stored.key, stored as unknown as StoredSetting);
}

/** Tests only: empties the store, as a fresh database reads. */
export function resetConfigurationStore(): void {
  store.clear();
}
