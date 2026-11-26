import 'server-only';

import type { ParticipantViewFacts } from '@/features/assessments/assessment-server-schema';

import { panelFilterFromSearchParams } from './contest-domain';
import type { ContestPointList } from './contest-schema';
import { listContestPoints } from './contest-service';

/*
 * Phase 17.2 (17.2-11; D-16, D-23, D-25; 17.2-UI-SPEC §4): the participant page's first page of contest points, read on
 * the server once the projection shows an acceptance round (open or closed, recalled or returned), with the address's
 * panel filter. Before any round there is no panel and no read. A failed read is null, which the panel shows as its
 * error state. The raise act is the served one (viewerContestActs), never derived here.
 */

export type ParticipantContestPoints = {
  initial: ContestPointList | null;
  canRaise: boolean;
  roundNumbers: number[];
};

type ParticipantFacts = {
  acceptanceRound?: { number: number } | null;
  viewerContestActs?: ParticipantViewFacts['viewerContestActs'] | undefined;
};

export async function participantContestPoints(
  assessmentId: string,
  participation: ParticipantFacts,
  searchParams: Readonly<Record<string, string | readonly string[] | undefined>>,
  /** 17.2-13 (ruling 32): the risks the page shows, so `targetRisk` reads the served riskId for one of them only. */
  riskIds: readonly string[] = [],
  /** WC-04: the target keys the page names (contestTargetLabels), so `target` reads one of them only. */
  targetKeys?: readonly string[],
): Promise<ParticipantContestPoints | null> {
  const round = participation.acceptanceRound;
  if (!round) return null;
  const filter = panelFilterFromSearchParams(searchParams, 'participant', riskIds, targetKeys);
  const result = await listContestPoints(assessmentId, {
    points: filter.points,
    ...(filter.round === null ? {} : { round: filter.round }),
    ...(filter.mine ? { mine: true } : {}),
    ...(filter.target === null ? {} : { target: filter.target }),
    ...(filter.targetRisk === null ? {} : { riskId: filter.targetRisk }),
  });
  return {
    initial: result.error || !result.data ? null : result.data,
    canRaise: participation.viewerContestActs?.raise.allowed ?? false,
    roundNumbers: Array.from({ length: round.number }, (_, index) => index + 1),
  };
}
