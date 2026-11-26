import { Suspense } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, routeRegistry } from '@/features/access/route-registry';
import { getProfile, profileIdentity, showsLearnerDetails } from '@/features/profile/profile-service';
import { LearnerDetails, ProfileSkeleton, ProfileView } from '@/features/profile/profile-view';
import { SectionRefusal, StatePanel } from '@/features/shell/state-panel';
import { AccessRecovery } from '../error';

async function retryLearnerDetails() {
  'use server';
  const shell = await getShellAccess();
  if (shell.status === 'refused') return <SectionRefusal dashboardAllowed={false} />;
  if (shell.status !== 'available') return <StatePanel message="We couldn’t check your LMS access. Please try again." retryLabel="Retry access" retry={retryLearnerDetails} rateLimited={shell.status === 'rate-limited'} retryAt={shell.status === 'rate-limited' ? shell.retryAt : undefined} />;
  const dashboardAllowed = hasCapability(shell.access, routeRegistry[0]);
  if (!hasCapability(shell.access, routeRegistry.find(route => route.href === '/profile')!)) return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (!showsLearnerDetails(shell.access, shell.membership)) return null;
  return <LearnerDetails result={await getProfile()} retry={retryLearnerDetails} dashboardAllowed={dashboardAllowed} />;
}

async function ProfileContent() {
  const result = await getShellAccess();
  if (result.status !== 'available') return null;
  if (!hasCapability(result.access, routeRegistry.find(route => route.href === '/profile')!)) return <AccessRecovery refused dashboardAllowed={hasCapability(result.access, routeRegistry[0])} />;
  const learner = showsLearnerDetails(result.access, result.membership) ? await getProfile() : undefined;
  return <ProfileView identity={profileIdentity(result.session, result.access.displayName)} learner={learner} retry={retryLearnerDetails} dashboardAllowed={hasCapability(result.access, routeRegistry[0])} />;
}

export default function ProfilePage() {
  return <Suspense fallback={<ProfileSkeleton />}><ProfileContent /></Suspense>;
}
