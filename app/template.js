// app/template.js — like layout.js, but React re-creates it on every navigation.
// We use that to play a short fade-up "page transition" each time a new page opens.
export default function Template({ children }) {
  return <div className="page-enter">{children}</div>;
}
