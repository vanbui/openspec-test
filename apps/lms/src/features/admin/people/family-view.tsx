import Link from 'next/link';
import { calendarDateText } from '@/lib/format';
import { FamilyForm } from './family-forms';
import { PersonNavigation } from './person-navigation';
import { personHref } from './query';
import { consentLabels, consentText, familyControls, relationshipLabels } from './family-model';
import type { Family, FamilyPermissions, GuardianLink } from './schema';
export function FamilyView({ family, version, can, back, history = false }: { family: Family; version?: string; can: FamilyPermissions; back: string; history?: boolean }) {
  const active = family.links.filter(row => row.status === 'ACTIVE'), revoked = family.links.filter(row => row.status === 'REVOKED');
  const controls = familyControls(family, can);
  const guardian = (row: GuardianLink) => <li key={row.documentId} className="lms-card grid min-w-0 gap-3 break-words p-4"><h3 className="font-medium">{row.guardian.displayName}</h3><p>{row.guardian.email}</p>
    <p>{relationshipLabels[row.relationship]} · {row.status === 'ACTIVE' ? 'Active' : 'Revoked'}</p><p>Source: {row.source === 'CENTRE' ? 'Centre' : row.source}</p>
    <p>Linked {calendarDateText(row.linkedAt)}</p>{row.revokedAt && <p>Revoked {calendarDateText(row.revokedAt)}</p>}
    {row.status === 'ACTIVE' && can.revoke && <FamilyForm kind="revoke" family={family} link={row} self={familyControls(family, can, row).revokeSelf} />}</li>;
  return <div className="grid min-w-0 gap-6"><Link className="lms-inline-link" href={back}>Return to People</Link>
    <PersonNavigation personId={family.student.documentId} back={back} current="Family" family history={history} />
    <section aria-label="Guardians" className="grid min-w-0 gap-4"><h2 className="lms-section-title">Guardians</h2>
      {active.length ? <ul className="grid min-w-0 gap-3">{active.map(guardian)}</ul> : <p>No guardians linked to this learner.</p>}
      {can.link && <FamilyForm kind="link" family={family} version={version} self={controls.linkSelf} selfEmail={can.selfEmail} />}
      {revoked.length > 0 && <details><summary className="lms-inline-link">Show revoked links</summary><ul className="grid gap-3">{revoked.map(guardian)}</ul></details>}
    </section>
    <section aria-label="Current consents" className="grid min-w-0 gap-4"><h2 className="lms-section-title">Current consents</h2><p>These are current consent records. Choices requested on an application are separate and do not replace these records.</p>
      {family.consents.map(row => <section key={row.kind} aria-label={consentLabels[row.kind]} className="lms-card grid gap-2 p-4"><h3 className="font-medium">{consentLabels[row.kind]}</h3><p>{consentText(row)}</p>
        {row.kind === 'AI_MARKING' && <p>A Tutor reviews and decides each mark before it is shared.</p>}{row.recordedVia === 'CENTRE' && <p>Recorded by the centre</p>}</section>)}
      {can.consent && <FamilyForm kind="consent" family={family} version={version} self={controls.consentSelf} />}
      {history && <Link className="lms-inline-link" href={`${personHref(family.student.documentId, back, '/history')}&eventType=CONSENT_RECORDED`}>View consent history</Link>}
      <Link className="lms-inline-link" href="/enrol/privacy">How we use and keep your family&apos;s information</Link>
    </section></div>;
}
