import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { ClassCardModel } from './classes-service';
import { DescriptionList } from '@/components/page/description-list';
import { Badge } from '@/components/ui/badge';

/** Missing class details are hidden rather than printed as "Not provided" (P13-13). */
const shown = (value: string) => value === 'Not provided' ? undefined : value;
export function ClassMetadata({ item }: { item: ClassCardModel }) {
  return <DescriptionList className="lms-metadata gap-2" items={[{ term: 'Subject / level', value: shown(item.subjectLevel) }, { term: 'Period', value: shown(item.period) }, { term: 'Schedule', value: shown(item.schedule) }]} />;
}
/**
 * One link per card, on the title (P14-05, UX-13). Its ::after stretches the hit area over the card, so the whole card
 * stays clickable while the metadata stays out of the link's accessible name and keeps its own colour in forced colours.
 */
export function ClassCard({ item }: { item: ClassCardModel }) {
  return <Card className={item.href ? 'lms-stretched-card grid h-full min-w-0 gap-4 wrap-anywhere' : 'grid h-full min-w-0 gap-4 wrap-anywhere'}>
    <div className="flex min-w-0 items-start justify-between gap-4">
      <h2 className="lms-section-title">{item.href ? <Link className="lms-inline-link lms-stretched-link inline-block min-h-6" href={item.href}>{item.title}</Link> : item.title}</h2>
      {item.href && <ChevronRight className="lms-icon" aria-hidden="true" />}
    </div>
    {item.past && <p><Badge>Past term</Badge></p>}
    <ClassMetadata item={item} />
  </Card>;
}
