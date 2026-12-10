'use client';

import { Printer } from 'lucide-react';

import { Button } from '@/components/ui/button';

/*
 * Phase 21 (21-17; D-19; X-73; 21-UI-SPEC §3.4): `Print` on the Reports index and every report page, an outline pill with
 * `Printer` in the form of the history's Print, which opens the browser's print dialog. The page prints as it stands on
 * the A4 report page (X-31) through the existing print hooks. Printing happens in the browser and is not observed.
 */
export function PrintButton() {
  return (
    <Button onClick={() => window.print()} size="sm" type="button" variant="outline">
      <Printer aria-hidden="true" />
      Print
    </Button>
  );
}
