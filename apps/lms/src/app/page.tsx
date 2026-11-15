import { redirect } from 'next/navigation';
import { currentSession } from '@/lib/auth/session-adapter';
export const dynamic = 'force-dynamic';
export default async function HomePage() {
  redirect(await currentSession() ? '/dashboard' : '/sign-in');
}
