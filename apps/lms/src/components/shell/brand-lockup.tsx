import Image from 'next/image';
import { compiledTheme } from '@/lib/theme/build-theme';
import bprotonMark from '@/lib/theme/bproton-icon.png';

/*
 * Logo lockup as in CSRM's sign-in card: the mark on a foreground tile, then the
 * wordmark. The BProton mark belongs to BProton builds only; EdBright has no mark
 * of its own yet, so its lockup is the wordmark alone. The mark is decorative:
 * the visible word carries the name.
 */
export function BrandLockup() {
  const bproton = compiledTheme() === 'bproton';
  return <>
    {bproton && <span className="lms-wordmark-tile">
      {/* unoptimized: a 20px static mark gains nothing from resizing, and resizing writes into the build output at run time. */}
      <Image alt="" className="lms-wordmark-mark" height={20} preload src={bprotonMark} unoptimized width={20} />
    </span>}
    {bproton ? 'BProton' : 'EdBright'}
  </>;
}
