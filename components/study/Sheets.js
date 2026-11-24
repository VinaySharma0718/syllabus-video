// components/study/Sheets.js — the printable study sheets. The same components are shown on
// screen and printed (A4), so what you see is what you download.

function SheetHeader({ kind, course, topic }) {
  return (
    <header className="sheet-header">
      <span className="sheet-kind">{kind}</span>
      <h2 className="sheet-title">{topic}</h2>
      {course && <span className="sheet-course">{course}</span>}
    </header>
  );
}

const Footer = () => <footer className="sheet-footer">Made with LUMa</footer>;

/** One-page revision sheet: dense, two columns. */
export function CheatSheet({ notes, course, topic }) {
  return (
    <article className="sheet sheet-cheat">
      <SheetHeader kind="A4 cheat sheet" course={course} topic={topic} />
      <div className="sheet-columns">
        {notes.cheatSheet.map((s, i) => (
          <section key={i} className="sheet-section">
            <h3>{s.heading}</h3>
            <ul>{s.points.map((p, j) => <li key={j}>{p}</li>)}</ul>
          </section>
        ))}
      </div>
      <Footer />
    </article>
  );
}

/** Fuller notes organised for quick look-up during an open-note exam. */
export function OpenNoteSheet({ notes, course, topic }) {
  return (
    <article className="sheet sheet-open">
      <SheetHeader kind="Open-note exam notes" course={course} topic={topic} />
      <ol className="sheet-toc">
        {notes.openNote.map((s, i) => <li key={i}>{s.heading}</li>)}
      </ol>
      {notes.openNote.map((s, i) => (
        <section key={i} className="sheet-section">
          <h3><span className="sheet-num">{i + 1}</span> {s.heading}</h3>
          <ul>{s.points.map((p, j) => <li key={j}>{p}</li>)}</ul>
        </section>
      ))}
      <Footer />
    </article>
  );
}

/** One-line takeaways. */
export function ShortNotesSheet({ notes, course, topic }) {
  return (
    <article className="sheet sheet-short">
      <SheetHeader kind="Short notes" course={course} topic={topic} />
      <ol className="sheet-short-list">{notes.short.map((p, i) => <li key={i}>{p}</li>)}</ol>
      <Footer />
    </article>
  );
}

/** Summary: overview, key points, key terms. */
export function SummarySheet({ summary, course, topic }) {
  return (
    <article className="sheet sheet-summary">
      <SheetHeader kind="Summary" course={course} topic={topic} />
      <p className="sheet-overview">{summary.overview}</p>
      {summary.points.length > 0 && (
        <section className="sheet-section">
          <h3>Key points</h3>
          <ul>{summary.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </section>
      )}
      {summary.keyTerms.length > 0 && (
        <section className="sheet-section">
          <h3>Key terms</h3>
          <dl className="sheet-terms">
            {summary.keyTerms.map((k, i) => (
              <div key={i}>
                <dt>{k.term}</dt>
                <dd>{k.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <Footer />
    </article>
  );
}
