'use server';
import type { ConsentInput } from './family-schema';
import { saveChildConsents } from './family-service';

export async function saveConsents(input: ConsentInput) {
  return saveChildConsents(input);
}
