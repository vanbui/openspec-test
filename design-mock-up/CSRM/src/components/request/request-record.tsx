'use client';

import * as React from 'react';
import { Card, Facts, Section } from '@/components/csrm/page';
import { FileList, NotesThread, RailBlock, RelatedLink } from '@/components/csrm/record';
import { JourneyLine } from '@/components/csrm/journey';
import { Tag } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { addFiles, addNote } from '@/lib/actions';
import { classLabel, critLabel, journey, personName, questionnaireStatus, stageInfo, typeLabel } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import { mutate } from '@/lib/store';
import type { AssessmentRequest, DB } from '@/lib/types';

/* Shared body of a request record: the requestor's page and the analyst's triage page show the same facts */

export const requestSections = [
  { id: 'details', label: 'Details' },
  { id: 'scope', label: 'Systems and data' },
  { id: 'notes', label: 'Notes' },
  { id: 'files', label: 'Files' },
];

export function JourneyCard({ db, r }: { db: DB; r: AssessmentRequest }) {
  const j = journey(db, r);
  return (
    <Card className="px-4 py-4 sm:px-5">
      <JourneyLine j={j} variant="full" />
    </Card>
  );
}

export function RequestBody({ db, r, meId }: { db: DB; r: AssessmentRequest; meId: string }) {
  const toast = useToast();
  const open = r.status !== 'CLOSED';
  return (
    <>
      <Section index="01" id="details" title="Details">
        <Card className="p-5">
          <Facts
            columns={2}
            items={[
              { label: 'Description', value: r.description || '—', wide: true },
              { label: 'Business purpose', value: r.businessPurpose || '—', wide: true },
              { label: 'Type', value: typeLabel[r.assessmentType] },
              { label: 'Criticality', value: r.businessCriticality ? critLabel[r.businessCriticality] : '—' },
              { label: 'Division', value: r.division || '—' },
              { label: 'Business unit', value: r.businessUnit || '—' },
              { label: 'Requested by', value: personName(db, r.requestorId) },
              { label: 'Needed by', value: r.dueDate ? fmtDate(r.dueDate) : 'No date' },
            ]}
          />
        </Card>
      </Section>

      <Section index="02" id="scope" title="Systems and data">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-3 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Systems</h3>
            {r.systemIds.length ? (
              <ul className="flex flex-col gap-3">
                {r.systemIds.map((id) => {
                  const s = db.systems.find((x) => x.id === id);
                  if (!s) return null;
                  return (
                    <li key={id}>
                      <p className="text-sm font-medium text-ink">{s.name}</p>
                      <p className="mt-0.5 flex flex-wrap gap-1.5">
                        <Tag>{s.deploymentModel === 'SAAS' ? 'SaaS' : s.deploymentModel === 'CLOUD' ? 'Cloud' : 'On premises'}</Tag>
                        {s.internetFacing ? <Tag>Internet facing</Tag> : null}
                        <Tag>{critLabel[s.businessCriticality]}</Tag>
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">None named. Treated as a new system.</p>
            )}
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Information</h3>
            {r.assetIds.length ? (
              <ul className="flex flex-col gap-3">
                {r.assetIds.map((id) => {
                  const a = db.assets.find((x) => x.id === id);
                  if (!a) return null;
                  return (
                    <li key={id}>
                      <p className="text-sm font-medium text-ink">{a.name}</p>
                      <p className="mt-0.5 flex flex-wrap gap-1.5">
                        <Tag>{classLabel[a.dataClassification]}</Tag>
                        {a.containsPersonalData ? <Tag>Personal data</Tag> : null}
                        {a.containsCreditCardData ? <Tag>Card data</Tag> : null}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">None named.</p>
            )}
          </Card>
          <Card className="p-5 lg:col-span-2">
            <Facts
              columns={2}
              items={[
                { label: 'Third party', value: r.thirdPartyInvolvement ? r.thirdPartyDetails || 'Yes, not described' : 'None' },
                { label: 'Regulation', value: r.regulatoryRequirements || 'None given' },
              ]}
            />
          </Card>
        </div>
      </Section>

      <Section index="03" id="notes" title="Notes" description="Shared between the requestor and security.">
        <Card className="p-5">
          <NotesThread
            notes={r.notes}
            db={db}
            meId={meId}
            canAdd={open}
            onAdd={(body) => {
              mutate((d) => addNote(d, r.id, meId, body));
              toast({ tone: 'success', title: 'Note posted' });
            }}
          />
        </Card>
      </Section>

      <Section index="04" id="files" title="Files">
        <FileList
          files={r.files}
          db={db}
          canAdd={open}
          onAdd={(files) => {
            mutate((d) => addFiles(d, r.id, meId, files));
            toast({ tone: 'success', title: files.length === 1 ? 'File added' : `${files.length} files added` });
          }}
        />
      </Section>
    </>
  );
}

/** Links to the questionnaire and assessment that grew from this request */
export function RequestRelated({ db, r, side }: { db: DB; r: AssessmentRequest; side: 'requestor' | 'analyst' }) {
  const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined;
  const a = r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : undefined;
  if (!q && !a) return null;
  return (
    <RailBlock title="Related">
      <div className="flex flex-col gap-2">
        {q ? (
          <RelatedLink
            href={side === 'analyst' ? `/app/review/questionnaires/${q.id}` : `/app/questionnaires/${q.id}`}
            label={`${q.number} · Questionnaire`}
            meta={questionnaireStatus[q.status].label}
          />
        ) : null}
        {a && (side === 'analyst' || a.stage !== 'DRAFTING') ? (
          <RelatedLink
            href={side === 'analyst' ? `/app/review/assessments/${a.id}` : `/app/assessments/${a.id}`}
            label={`${a.number} · Assessment`}
            meta={stageInfo[a.stage].label}
          />
        ) : null}
      </div>
    </RailBlock>
  );
}
