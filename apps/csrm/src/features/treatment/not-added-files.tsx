import { Alert, AlertDescription } from '@/components/ui/alert';

/*
 * Phase 20 (20-17; WT-10, WT-11; X-20; 20-UI-SPEC §3.5): the evidence files that weren't added, each by name with why, in
 * one alert: from the evidence field, a progress note or a completion.
 */
export type NotAddedFile = Readonly<{ name: string; message: string }>;

/** WT-10: each file that wasn't added, by name, with why. */
export function NotAddedFiles({ files }: { files: readonly NotAddedFile[] }) {
  if (files.length === 0) return null;
  return (
    <Alert role="alert" variant="destructive">
      <AlertDescription>
        <ul className="grid gap-1">
          {files.map((item, index) => <li className="grid [overflow-wrap:anywhere]" key={`${item.name}-${index}`}><span className="font-medium">{item.name}</span><span>{item.message}</span></li>)}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
