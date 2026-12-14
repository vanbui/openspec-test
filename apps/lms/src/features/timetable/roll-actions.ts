'use server';
import type { RollInput } from './timetable-schema';
import { saveRoll } from './timetable-service';

export async function saveSessionRoll(input: RollInput) {
  return saveRoll(input);
}
