import { searchApplicableControlsAction, updateControlAction, updateInformationAssetAction, updateInformationSystemAction, updateRiskTypeAction } from '@/features/administration/administration-actions';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { UsagePanel, UsagePanelSkeleton, type UsagePanelProps } from '@/components/csrm/usage-panel';
import { notFound } from 'next/navigation';
import { administrationKinds, getAdministrationConfig, type AdministrationKind } from '@/features/administration/administration-config';
import { administrationDocumentIdSchema } from '@/features/administration/administration-schema';
import { getAdministrationControl, getInformationAsset, getInformationSystem, getReferenceUsage, getRiskType, listApplicableControlOptions } from '@/features/administration/administration-service';
import { AdministrationForm } from '@/features/administration/administration-form';
import { AdministrationAccessDenied, AdministrationBreadcrumbs, AdministrationUnavailableState, RiskTypeStatusAction } from '@/features/administration/administration-workspace';
import { StatusBadge } from '@/components/csrm/status-badge';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { controlLabel } from '@/features/assessments/control-label';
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

/* 22-30 (D-06; UI-D12; 22-UI-SPEC §4.1): the Admin reads the figures plain; the lists they open are the analysts'. */
async function UsedIn({ documentId, kind, plain }: { documentId: string; kind: AdministrationKind; plain: boolean }) {
  return <UsagePanel {...await usagePanelProps(kind, documentId)} plain={plain} />;
}

function UsedInSection({ documentId, kind, plain }: { documentId: string; kind: AdministrationKind; plain: boolean }) {
  return <div className="mt-8"><Suspense fallback={<UsagePanelSkeleton />}><UsedIn documentId={documentId} kind={kind} plain={plain} /></Suspense></div>;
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
  if (!can('reference-data:read', granted)) return <AdministrationAccessDenied kind={knownKind} />;
  // Phase 22 (22-18; D-06; 22-UI-SPEC §4.1): a reader sees the details with no Edit or Save; the Admin changes them.
  const readOnly = !can('reference-data:manage', granted);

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
    return <><AdministrationBreadcrumbs kind={kind} current={controlLabel(result.data)} /><AdministrationForm documentId={documentId.data} initialValues={result.data} kind="controls" mode="edit" readOnly={readOnly} updateAction={updateControlAction} /><UsedInSection documentId={documentId.data} kind={kind} plain={!readOnly} /></>;
  }
  if (kind === 'information-systems') {
    const result = await getInformationSystem(documentId.data);
    if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
    if (result.error?.status === 404) return <AdministrationUnavailableState kind={kind} />;
    if (result.error || !result.data) return <AdministrationUnavailableState error kind={kind} />;
    return <><AdministrationBreadcrumbs kind={kind} current={result.data.name} /><AdministrationForm documentId={documentId.data} initialValues={result.data} kind={kind} mode="edit" readOnly={readOnly} searchOwners={searchActiveUsersAction} updateAction={updateInformationSystemAction} /><UsedInSection documentId={documentId.data} kind={kind} plain={!readOnly} /></>;
  }
  if (kind === 'information-assets') {
    const result = await getInformationAsset(documentId.data);
    if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
    if (result.error?.status === 404) return <AdministrationUnavailableState kind={kind} />;
    if (result.error || !result.data) return <AdministrationUnavailableState error kind={kind} />;
    return <><AdministrationBreadcrumbs kind={kind} current={result.data.name} /><AdministrationForm documentId={documentId.data} initialValues={result.data} kind={kind} mode="edit" readOnly={readOnly} searchOwners={searchActiveUsersAction} updateAction={updateInformationAssetAction} /><UsedInSection documentId={documentId.data} kind={kind} plain={!readOnly} /></>;
  }
  const result = await getRiskType(documentId.data);
  if (result.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
  if (result.error?.status === 404) return <AdministrationUnavailableState />;
  if (result.error || !result.data) return <AdministrationUnavailableState error />;
  // The saved selections join the first options so each reads by its label, wherever it sits in the library (D-36),
  // through the Administration list read the Admin and analysts both hold (22-18).
  const controls = await listApplicableControlOptions(result.data.applicableControls ?? []);
  /*
   * WR-207: each saved applicable control is labelled from the library read. Without it every saved control
   * would read `Control not found` (D-36's wording for a control deleted from the library) and invite its
   * removal, so a failed read shows the page's load failure and no form, and a refused one the permission state.
   */
  if (controls.error?.status === 403) return <AdministrationAccessDenied kind={kind} />;
  if (controls.error) return <AdministrationUnavailableState error />;
  const initialControlOptions = controls.data ?? [];
  // Phase 22 (22-22; 22-UI-SPEC §4.1, §4.2): the Admin retires or reinstates the type here; a reader sees only its Retired badge.
  const isActive = result.data.isActive !== false;
  const statusAction = readOnly
    ? (isActive ? undefined : <StatusBadge family="referenceEntry" value="retired" />)
    : <RiskTypeStatusAction documentId={documentId.data} isActive={isActive} name={result.data.name} />;
  return <><AdministrationBreadcrumbs kind={kind} current={result.data.name} /><AdministrationForm documentId={documentId.data} initialControlOptions={initialControlOptions} initialValues={result.data} kind={kind} mode="edit" readOnly={readOnly} searchControls={searchApplicableControlsAction} statusAction={statusAction} updateAction={updateRiskTypeAction} /><UsedInSection documentId={documentId.data} kind={kind} plain={!readOnly} /></>;
}
