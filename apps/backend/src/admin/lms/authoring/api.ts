import { useLmsAdminApi } from "../api";
import type { AuthoringTestInput, LoadedTestOutput } from "../../../lms/authoring/types";
import type { importDocx } from "../../../lms/docx/enrichment";
export type Imported = Awaited<ReturnType<typeof importDocx>>;
export type List = { data: { documentId: string; title: string; questionCount: number; hasSubmissions: boolean }[]; pagination: { page: number; total: number; hasMore: boolean }; targets: { modules: { documentId: string; label: string }[]; subjectLevels: { documentId: string; label: string }[] } };
export type Stats = { attempts: number; submitted: number; questions: { documentId: string; order: number; answered: number; correct: number }[] };
export function useAuthoringApi() {
  const client = useLmsAdminApi();
  return {
    list: async (page: number): Promise<List> => (await client.get<List>(`/lms/online-tests?page=${page}`)).data,
    load: async (id: string): Promise<LoadedTestOutput> => (await client.get<{ data: LoadedTestOutput }>(`/lms/online-tests/${id}`)).data.data,
    save: async (payload: AuthoringTestInput, id?: string): Promise<LoadedTestOutput> => (await (id ? client.put<{ data: LoadedTestOutput }>(`/lms/online-tests/${id}`, { data: payload }) : client.post<{ data: LoadedTestOutput }>("/lms/online-tests", { data: payload }))).data.data,
    remove: (id: string) => client.del(`/lms/online-tests/${id}`),
    stats: async (id: string): Promise<Stats> => (await client.get<{ data: Stats }>(`/lms/online-tests/${id}/stats`)).data.data,
    confirm: async (id: string): Promise<LoadedTestOutput> => (await client.post<{ data: LoadedTestOutput }>(`/lms/online-tests/${id}/confirm-answer-key`, {})).data.data,
    reset: async (id: string, payload: AuthoringTestInput): Promise<LoadedTestOutput> => (await client.post<{ data: LoadedTestOutput }>(`/lms/online-tests/${id}/reset`, { data: payload })).data.data,
    import: async (file: File, progress: (value: number) => void): Promise<Imported> => {
      const body = new FormData(); body.append("file", file);
      progress(0);
      const response = await client.post<{ data: Imported }>("/lms/online-tests/import", body);
      progress(100);
      return response.data.data;
    },
  };
}
