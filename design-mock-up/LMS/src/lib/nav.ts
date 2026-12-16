import {
  Award,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  House,
  ListTodo,
  Megaphone,
  Target,
  UserCheck,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  announcementsFor,
  childrenOf,
  classesOfTutor,
  isEnrolled,
  markingQueue,
  practiceDue,
  rollState,
  sessionsFor,
  unreadCount,
  workFor,
} from './domain';
import type { DB, Person } from './types';

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  count?: number;
  /** What the count means, for screen readers: "12 to mark" */
  countLabel?: string;
  /** Paths this entry owns, for the current-page marker */
  match?: string[];
  /** Only the exact path counts as current */
  exact?: boolean;
};
export type NavGroup = { label?: string; items: NavItem[]; collapsible?: boolean };

/*
  Navigation is generated from the viewer's roles, never hand-copied per
  layout. Counts show only work that waits for the viewer.
*/
export function navFor(db: DB, me: Person): NavGroup[] {
  const groups: NavGroup[] = [];
  const home: NavItem = { href: '/dashboard', label: 'Home', icon: House, exact: true };

  if (me.roles.includes('tutor')) {
    const toMark = markingQueue(db, me.id).filter((x) => x.state === 'TO_MARK').length;
    const rollsDue = sessionsFor(
      db,
      classesOfTutor(db, me.id).map((c) => c.id),
    ).filter((s) => rollState(db, s).kind === 'due').length;
    const unread = unreadCount(db, me);
    groups.push({
      items: [home, { href: '/marking', label: 'Marking', icon: ClipboardCheck, count: toMark || undefined, countLabel: 'to mark' }],
    });
    groups.push({
      label: 'Teach',
      items: [
        { href: '/classes', label: 'Classes', icon: BookOpen, match: ['/classes', '/materials', '/recordings', '/homework-videos'] },
        { href: '/timetable', label: 'Timetable', icon: CalendarDays, count: rollsDue || undefined, countLabel: 'rolls to take' },
        { href: '/students', label: 'Students', icon: Users },
        { href: '/teaching/tests', label: 'Tests', icon: ClipboardList, match: ['/teaching/tests', '/tests'] },
        { href: '/announcements', label: 'Announcements', icon: Megaphone, count: unread || undefined, countLabel: 'unread' },
      ],
    });
    return groups;
  }

  if (me.roles.includes('parent')) {
    const kids = childrenOf(db, me.id);
    groups.push({ items: [home] });
    groups.push({
      label: 'Family',
      items: [
        ...kids.map(({ child }) => ({
          href: `/children/${child.id}`,
          label: child.firstName,
          icon: UserRound,
          match: [`/children/${child.id}`],
        })),
        { href: '/children', label: 'My children', icon: Users, exact: true },
      ],
    });
    return groups;
  }

  if (!isEnrolled(db, me.id)) {
    groups.push({ items: [home] });
    groups.push({
      label: 'Learn',
      items: [{ href: '/classes', label: 'Classes', icon: BookOpen }],
    });
    return groups;
  }

  const work = workFor(db, me.id);
  const todo = work.filter((w) => w.open).length;
  const due = practiceDue(db, me.id).length;
  const unread = announcementsFor(db, me).filter((a) => !a.readBy.includes(me.id)).length;
  groups.push({ items: [home] });
  groups.push({
    label: 'Work',
    items: [
      { href: '/todo', label: 'To do', icon: ListTodo, count: todo || undefined, countLabel: 'open', match: ['/todo', '/homework', '/tests', '/submissions'] },
      { href: '/results', label: 'Results', icon: Award },
    ],
  });
  groups.push({
    label: 'Learn',
    items: [
      { href: '/classes', label: 'Classes', icon: BookOpen, match: ['/classes', '/materials', '/recordings', '/homework-videos'] },
      { href: '/timetable', label: 'Timetable', icon: CalendarDays },
      { href: '/announcements', label: 'Announcements', icon: Megaphone, count: unread || undefined, countLabel: 'unread' },
      { href: '/practice', label: 'Practice', icon: Target, count: due || undefined, countLabel: 'due' },
      { href: '/progress', label: 'Progress', icon: ChartNoAxesCombined },
      { href: '/attendance', label: 'Attendance', icon: UserCheck },
    ],
  });
  return groups;
}

/** Where "Home" points, for links and redirects */
export const HOME = '/dashboard';

/*
  Phone tab bar: the few places each role goes most, kept in thumb reach.
  Everything else stays one tap away under More.
*/
export function tabsFor(groups: NavGroup[], me: Person): NavItem[] {
  const all = groups.flatMap((g) => g.items);
  const pick = (hrefs: string[]) => hrefs.map((h) => all.find((i) => i.href === h)).filter((x): x is NavItem => !!x);
  if (me.roles.includes('tutor')) return pick(['/dashboard', '/marking', '/timetable', '/classes']);
  if (me.roles.includes('parent')) return all.filter((i) => i.href === '/dashboard' || i.href.startsWith('/children/')).slice(0, 4);
  return pick(['/dashboard', '/todo', '/classes', '/practice']);
}
