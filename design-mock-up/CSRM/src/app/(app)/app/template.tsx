// Templates re-mount on navigation, so each page fades in softly.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-fade">{children}</div>;
}
