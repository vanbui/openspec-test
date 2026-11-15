import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { ClassCardModel } from './classes-service';

export function ClassMetadata({ item }: { item: ClassCardModel }) {
  return <dl className="grid gap-2 lms-metadata"><div><dt>Subject / level</dt><dd>{item.subjectLevel}</dd></div><div><dt>Period</dt><dd>{item.period}</dd></div><div><dt>Schedule</dt><dd>{item.schedule}</dd></div></dl>;
}
export function ClassCard({ item }: { item: ClassCardModel }) {
  const content = <><div className="flex min-w-0 items-start justify-between gap-4"><h2 className={item.href ? 'lms-section-title lms-inline-link' : 'lms-section-title'}>{item.title}</h2>{item.href && <ChevronRight className="lms-icon" aria-hidden="true" />}</div><ClassMetadata item={item} /></>;
  return <Card className="h-full">{item.href ? <Link className="grid min-w-0 gap-4 wrap-anywhere text-foreground" href={item.href}>{content}</Link> : <div className="grid min-w-0 gap-4 wrap-anywhere">{content}</div>}</Card>;
}
