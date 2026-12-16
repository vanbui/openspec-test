import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-3 px-6">
      <p className="font-mono text-xs text-muted">404</p>
      <h1 className="font-serif text-3xl font-medium tracking-tight">Nothing here</h1>
      <p className="text-sm text-ink-2">The page or record does not exist, or you do not have access to it.</p>
      <Link href="/dashboard" className="link text-sm">Go to Home</Link>
    </main>
  );
}
