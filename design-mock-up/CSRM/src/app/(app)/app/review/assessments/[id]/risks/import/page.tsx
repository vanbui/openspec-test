'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Lock } from 'lucide-react';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Dot, EmptyState, Page, PageHeader } from '@/components/csrm/page';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { ImportWizard, type ImportField } from '@/components/csrm/import-wizard';
import { mutate, useDB, useSession } from '@/lib/store';
import { assessmentRisks, stageInfo } from '@/lib/domain';
import { checkRiskImport, commitRiskImport, riskImportFields, riskSampleCsv, type RiskImportCheck } from '@/lib/admin';

export default function RiskImportPage() {
  return (
    <AnalystOnly>
      <RiskImport />
    </AnalystOnly>
  );
}

function RiskImport() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const a = db.assessments.find((x) => x.id === id);
  // Keep the sample stable while the wizard is open, even after the import adds risks
  const sample = React.useMemo(() => riskSampleCsv(db, id), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return <RecordNotFound noun="assessment" back="/app/review/assessments" backLabel="Assessments" />;
  const req = db.requests.find((r) => r.id === a.requestId);
  const back = `/app/review/assessments/${a.id}`;
  const stage = stageInfo[a.stage];
  const count = assessmentRisks(db, a.id).length;

  const fields: ImportField[] = riskImportFields.map((f) => ({ key: f.key, label: f.label, required: f.required, aliases: f.aliases, format: f.format }));

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Assessments', href: '/app/review/assessments' },
          { label: a.number, href: back },
          { label: 'Import risks' },
        ]}
        eyebrow={a.number}
        title="Import risks"
        description={
          req
            ? `For “${req.title}”.${a.stage === 'DRAFTING' ? ' Imported risks count as confirmed by you, not as AI proposals.' : ''}`
            : undefined
        }
        meta={
          <>
            <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
            <Dot />
            <span className="tabular">
              {count} risk{count === 1 ? '' : 's'} now
            </span>
          </>
        }
        actions={
          <Button asChild variant="ghost">
            <Link href={back}>Back to assessment</Link>
          </Button>
        }
      />
      <ImportWizard<RiskImportCheck>
        noun="risk"
        nounPlural="risks"
        keyLabel="Risk"
        fields={fields}
        sample={sample}
        rules={[
          'Likelihood and consequence take 1 to 5 or their names, so Likely and 4 are the same.',
          'Importing marks the assessment as not yet reviewed, like any other change to its risks.',
        ]}
        check={(rows) => checkRiskImport(db, a.id, rows)}
        commit={(rows) => {
          let res = { created: 0, updated: 0 };
          mutate((d) => {
            res = commitRiskImport(d, a.id, me.id, rows);
          });
          return res;
        }}
        done={{ href: back, label: 'Back to assessment' }}
        blocked={
          a.stage === 'DRAFTING' ? undefined : (
            <EmptyState
              icon={Lock}
              title="Risks can only be imported while the assessment is drafted"
              body={
                a.stage === 'RELEASED'
                  ? `${a.number} is released, so its risks are managed from the risk register.`
                  : `${a.number} is in its ${stage.label.toLowerCase()}. Recall the round first if the risks need to change.`
              }
              action={
                <Button asChild variant="outline">
                  <Link href={back}>Open {a.number}</Link>
                </Button>
              }
            />
          )
        }
      />
    </Page>
  );
}
