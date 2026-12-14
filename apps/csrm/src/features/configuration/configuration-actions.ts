'use server';

import { revalidatePath } from 'next/cache';

import { configurationRefusal } from '../../lib/api/refusal-copy';
import { BOUNDS, type SettingDetail, type SettingProblem } from './configuration-domain';
import { asSettingDetail, asSettingProblems, configurationSettingDetailSchema, settingUpdateInputSchema, settingValueSchemas } from './configuration-schema';
import { updateConfigurationSetting } from './configuration-service';

/*
 * Phase 22 (22-20; D-10, D-25; X-74; 22-UI-SPEC §12 AA1): the Admin's one write per setting. The input is checked here as
 * Strapi will check it, so a value that is not its key's envelope or a missing reason never leaves the server; Strapi's
 * parser decides the rest. A stale version answers the setting as it now stands, parsed by its own closed parser, so the
 * page keeps the edits beside it (X-56); refused values answer each problem at its field; anything else is AA1's sentence.
 */

export type UpdateSettingResult =
  | { ok: true; data: SettingDetail }
  | { ok: false; kind: 'conflict'; current: SettingDetail }
  | { ok: false; kind: 'invalid'; problems: SettingProblem[] }
  | { ok: false; formError: string };

function reasonProblem(reason: string): SettingProblem | null {
  const trimmed = reason.trim();
  if (trimmed.length === 0) return { path: 'reason', code: 'required' };
  if (trimmed.length > BOUNDS.reasonMaxLength) return { path: 'reason', code: 'too-long' };
  return null;
}

export async function updateSettingAction(input: unknown): Promise<UpdateSettingResult> {
  const parsed = settingUpdateInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, formError: configurationRefusal().message };
  const { key, expectedVersion, reason } = parsed.data;
  const problem = reasonProblem(reason);
  if (problem) return { ok: false, kind: 'invalid', problems: [problem] };
  const value = settingValueSchemas[key].safeParse(parsed.data.value);
  if (!value.success) return { ok: false, formError: configurationRefusal().message };

  const result = await updateConfigurationSetting(key, { value: value.data, expectedVersion, reason: reason.trim() });
  if (result.error) {
    const { status, reason: refused, current, problems } = result.error;
    if (refused === 'CONFIGURATION_CHANGED') {
      const newer = configurationSettingDetailSchema.safeParse(current);
      if (newer.success && newer.data.key === key) return { ok: false, kind: 'conflict', current: asSettingDetail(newer.data) };
    }
    if (refused === 'CONFIGURATION_INVALID' && problems) return { ok: false, kind: 'invalid', problems: asSettingProblems([...problems]) };
    return { ok: false, formError: configurationRefusal(status, refused).message };
  }
  revalidatePath('/app/admin/configuration');
  revalidatePath(`/app/admin/configuration/${key}`);
  return { ok: true, data: asSettingDetail(result.data.data) };
}
