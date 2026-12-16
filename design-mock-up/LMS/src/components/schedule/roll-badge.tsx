import { CheckCircle2, ClipboardCheck, Clock, Lock } from 'lucide-react';
import { StatusBadge, type Tone } from '@/components/ui/badge';
import { rollLabel, type RollState } from '@/lib/domain';

/* Roll state as a badge: Roll due · 12 of 14 marked · Roll opens 10:30 am · Roll taken · 14 */
export function RollBadge({ r, className }: { r: RollState; className?: string }) {
  if (r.kind === 'cancelled') return null;
  const tone: Tone = r.kind === 'due' ? 'warning' : r.kind === 'done' ? 'success' : 'neutral';
  const icon = r.kind === 'done' ? CheckCircle2 : r.kind === 'not-yet' ? Clock : r.kind === 'closed' ? Lock : ClipboardCheck;
  return (
    <StatusBadge tone={tone} icon={icon} className={className}>
      {rollLabel(r)}
    </StatusBadge>
  );
}
