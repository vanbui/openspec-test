import {
  Bell,
  BookOpen,
  ClipboardList,
  FileStack,
  FileText,
  Home,
  Inbox,
  Layers,
  LineChart,
  ListChecks,
  Server,
  ShieldAlert,
  Siren,
  Database,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { analystQueue, deriveAlerts, journey, myRisks, risksAwaiting, treatmentState } from './domain';
import type { DB, Person } from './types';

export type NavItem = { href: string; label: string; icon: LucideIcon; count?: number; match?: string[] };
export type NavGroup = { label?: string; items: NavItem[]; collapsible?: boolean };

/*
  Navigation is generated from the viewer's role, never hand-copied per layout.
  Counts show only work that waits for the viewer.
*/
export function navFor(db: DB, me: Person): NavGroup[] {
  const mine = db.requests.filter((r) => r.requestorId === me.id);
  const myReqAction = mine.filter((r) => journey(db, r).holder === 'requestor' && r.status !== 'CLOSED').length;
  const myQ = db.questionnaires.filter(
    (q) => mine.some((r) => r.id === q.requestId) && q.status === 'RELEASED',
  ).length;
  const awaiting = risksAwaiting(db, me.id);
  const myAssessmentAction = new Set(awaiting.map((r) => r.assessmentId)).size;
  const myRiskAction =
    awaiting.length +
    myRisks(db, me.id).filter(
      (r) => r.treatmentOwnerId === me.id && ['OVERDUE', 'NOT_STARTED'].includes(treatmentState(r) ?? ''),
    ).length;

  const own: NavItem[] = [
    { href: '/app/requests', label: 'Requests', icon: FileText, count: myReqAction || undefined, match: ['/app/requests'] },
    { href: '/app/questionnaires', label: 'Questionnaires', icon: ClipboardList, count: myQ || undefined, match: ['/app/questionnaires'] },
    { href: '/app/assessments', label: 'Assessments', icon: FileStack, count: myAssessmentAction || undefined, match: ['/app/assessments'] },
    { href: '/app/my-risks', label: 'My risks', icon: ListChecks, count: myRiskAction || undefined, match: ['/app/my-risks'] },
  ];

  if (me.role !== 'analyst') {
    return [
      { items: [{ href: '/app', label: 'Home', icon: Home }] },
      { label: 'My work', items: own },
    ];
  }

  const q = analystQueue(db);
  const assigned = q.filter(({ r, j }) => r.analystId === me.id && j.holder === 'analyst').length;
  const unpicked = q.filter(({ r, j }) => !r.analystId && j.index === 1).length;
  const qReview = db.questionnaires.filter((x) => x.status === 'SUBMITTED' || x.status === 'DRAFTING').length;
  const overdue = deriveAlerts(db).filter((a) => a.urgency === 'Overdue').length;

  return [
    { items: [{ href: '/app', label: 'Home', icon: Home }] },
    {
      label: 'Review',
      items: [
        { href: '/app/review/assigned', label: 'Assigned to me', icon: UserCheck, count: assigned || undefined },
        { href: '/app/review/requests', label: 'Requests', icon: Inbox, count: unpicked || undefined },
        { href: '/app/review/questionnaires', label: 'Questionnaires', icon: ClipboardList, count: qReview || undefined },
        { href: '/app/review/assessments', label: 'Assessments', icon: FileStack },
      ],
    },
    {
      label: 'Oversight',
      items: [
        { href: '/app/risks', label: 'Risk register', icon: ShieldAlert },
        { href: '/app/alerts', label: 'Alerts', icon: Siren, count: overdue || undefined },
        { href: '/app/reports', label: 'Reports', icon: LineChart },
      ],
    },
    {
      label: 'Reference data',
      items: [
        { href: '/app/admin/risk-types', label: 'Risk types', icon: Layers },
        { href: '/app/admin/controls', label: 'Controls', icon: BookOpen },
        { href: '/app/admin/information-systems', label: 'Systems', icon: Server },
        { href: '/app/admin/information-assets', label: 'Assets', icon: Database },
      ],
    },
    { label: 'My own work', collapsible: true, items: own },
  ];
}

export const notificationsIcon = Bell;
