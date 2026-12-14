'use server';
import { createImportService } from './service';
export async function uploadImport(form: FormData) {
  return createImportService({ baseUrl: process.env.LMS_API_BASE_URL }).upload(form);
}

export async function commitImport(input: unknown, retryReview?: unknown) {
  return createImportService({ baseUrl: process.env.LMS_API_BASE_URL }).commit(input, retryReview);
}
