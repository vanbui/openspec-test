import { searchApplicableControlsAction, updateControlAction, updateInformationAssetAction, updateInformationSystemAction, updateRiskTypeAction } from '@/features/administration/administration-actions';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { UsagePanel, UsagePanelSkeleton, type UsagePanelProps } from '@/components/csrm/usage-panel';
import { notFound } from 'next/navigation';
import { administrationKinds, getAdministrationConfig, type AdministrationKind } from '@/features/administration/administration-config';
import { administrationDocumentIdSchema } from '@/features/administration/administration-schema';
import { getAdministrationControl, getInformationAsset, getInformationSystem, getReferenceUsage, getRiskType } from '@/features/administration/administration-service';
import { AdministrationForm } from '@/features/administration/administration-form';
import { AdministrationAccessDenied, AdministrationBreadcrumbs, AdministrationUnavailableState } from '@/features/administration/administration-workspace';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { listControls } from '@/features/assessments/assessment-service';
import { controlLabel } from '@/features/assessments/control-label';
import { applicableControlOptions } from '@/features/administration/applicable-controls';
import { searchActiveUsersAction } from '@/features/assessments/assessment-actions';

type Props = { params: Promise<{ collection: string; documentId: string }> };

/*
 * 20-21 (D-24; 20-UI-SPEC §11.1): Used in, after the record's fields. Its read streams in under the panel's skeleton, so
 * the form never waits on it; a read that fails shows the panel's error with Try again.
 */
/* WC-07: each kind reads its own usage shape, so a kind can never be paired with another kind's figures. */
async function usagePanelProps(kind: AdministrationKind, recordId: string): Promise<UsagePanelProps> {
  switch (kind) {
    case 'controls': {
      const result = await getReferenceUsage('controls', recordId);
      return { kind, recordId, usage: result.error ? null : result.data };
    }
    case 'risk-types': {
      const result = await getReferenceUsage('risk-types', recordId);
      return { kind, recordId, usage: result.error ? null : result.data };
    }
    case 'information-systems': {
      const result = await getReferenceUsage('information-systems', recordId);
      return { kind, recordId, usage: result.error ? null : result.data };
    }
    case 'information-assets': {
      const result = await getReferenceUsage('information-assets', recordId);
      return { kind, recordId, usage: result.error ? null : result.data };
    }
  }
}

async function UsedIn({ documentId, kind }: { documentId: string; kind: AdministrationKind }) {
  return <UsagePanel {...await usagePanelProps(kind, documentId)} />;
}

function UsedInSection({ documentId, kind }: { documentId: string; kind: AdministrationKind }) {
  return <div className="mt-8"><Suspense fallback={<UsagePanelSkeleton />}><UsedIn documentId={documentId} kind={kind} /></Suspense></div>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const collection = (await params).collection;
  if (!administrationKinds.includes(collection as AdministrationKind)) notFound();
  return { title: `${getAdministrationConfig(collection as AdministrationKind).label} Details | IdamBox CSRM` };
}

export default async function AdministrationRecordPage({ params }: Props) {
  const values = await params;
  // Read before the capability check, so a denial still names the collection it refused.
  const knownKind = administrationKinds.includes(values.collection as AdministrationKind) ? values.collection as AdministrationKind : undefined;
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('administration:manage', granted)) return <AdministrationAccessDenied kind={knownKind} />;

  if (!knownKind) notFound();
  const kind = knownKind;
  getAdministrationConfig(kind);
  const documentId = administrationDocumentIdSchema.safeParse(values.documentId);
  if (!documentId.success) return <AdministrationUnavailableState kind={kind} />;
  if (kind === 'controls') {
    const result = await getAdministrationControl(documentId.data);
    if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
    if (result.error?.status === 404) return <AdministrationUnavailableState kind="controls" />;
    if (result.error || !result.data) return <AdministrationUnavailableState error kind="controls" />;
    return <><AdministrationBreadcrumbs kind={kind} current={controlLabel(result.data)} /><AdministrationForm documentId={documentId.data} initialValues={result.data} kind="controls" mode="edit" updateAction={updateControlAction} /><UsedInSection documentId={documentId.data} kind={kind} /></>;
  }
  if (kind === 'information-systems') {
    const result = await getInformationSystem(documentId.data);
    if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
    if (result.error?.status === 404) return <AdministrationUnavailableState kind={kind} />;
    if (result.error || !result.data) return <AdministrationUnavailableState error kind={kind} />;
    return <><AdministrationBreadcrumbs kind={kind} current={result.data.name} /><AdministrationForm documentId={documentId.data} initialValues={result.data} kind={kind} mode="edit" searchOwners={searchActiveUsersAction} updateAction={updateInformationSystemAction} /><UsedInSection documentId={documentId.data} kind={kind} /></>;
  }
  if (kind === 'information-assets') {
    const result = await getInformationAsset(documentId.data);
    if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
    if (result.error?.status === 404) return <AdministrationUnavailableState kind={kind} />;
    if (result.error || !result.data) return <AdministrationUnavailableState error kind={kind} />;
    return <><AdministrationBreadcrumbs kind={kind} current={result.data.name} /><AdministrationForm documentId={documentId.data} initialValues={result.data} kind={kind} mode="edit" updateAction={updateInformationAssetAction} /><UsedInSection documentId={documentId.data} kind={kind} /></>;
  }
  const [result, controls] = await Promise.all([getRiskType(documentId.data), listControls()]);
  if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
  if (result.error?.status === 404) return <AdministrationUnavailableState />;
  if (result.error || !result.data) return <AdministrationUnavailableState error />;
  /*
   * WR-207: each saved applicable control is labelled from the library read. Without it every saved control
   * would read `Control not found` (D-36's wording for a control deleted from the library) and invite its
   * removal, so a failed read shows the page's load failure and no form, and a refused one the permission state.
   */
  if (controls.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
  if (controls.error) return <AdministrationUnavailableState error />;
  // The saved selections join the first options so each reads by its label, wherever it sits in the library (D-36).
  const initialControlOptions = applicableControlOptions(controls.data ?? [], result.data.applicableControls ?? []);
  return <><AdministrationBreadcrumbs kind={kind} current={result.data.name} /><AdministrationForm documentId={documentId.data} initialControlOptions={initialControlOptions} initialValues={result.data} kind={kind} mode="edit" searchControls={searchApplicableControlsAction} updateAction={updateRiskTypeAction} /><UsedInSection documentId={documentId.data} kind={kind} /></>;
}
