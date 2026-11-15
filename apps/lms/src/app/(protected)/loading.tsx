export default function ProtectedLoading() {
  return <section aria-busy="true" aria-label="Loading page">
    <p role="status" aria-live="polite">Loading page</p>
    <div className="lms-nav-list" aria-hidden="true">{[0, 1, 2].map(row => <div key={row} className="lms-nav-skeleton" />)}</div>
  </section>;
}
