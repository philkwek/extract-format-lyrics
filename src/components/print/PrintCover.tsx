export interface PrintCoverEntry {
  title: string
  artist: string
  /** "Key G · Capo 2", or empty when neither is known. */
  meta: string
  missing: boolean
}

interface PrintCoverProps {
  name: string
  createdAt: number
  entries: PrintCoverEntry[]
}

function createdLabel(createdAt: number): string {
  return new Date(createdAt).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export default function PrintCover({ name, createdAt, entries }: PrintCoverProps) {
  const missing = entries.filter((entry) => entry.missing)

  return (
    <div className="print-cover">
      <h1 className="print-cover__name">{name}</h1>
      <p className="print-cover__date">Created {createdLabel(createdAt)}</p>
      {entries.length === 0 ? (
        <p className="print-cover__empty">This set has no songs yet.</p>
      ) : (
        <ol className="print-cover__list">
          {entries.map((entry, index) => (
            <li
              key={index}
              className={`print-cover__item${entry.missing ? 'print-cover__item--missing' : ''}`}
            >
              <span className="print-cover__number">{index + 1}</span>
              <span className="print-cover__song">
                <span className="print-cover__title">{entry.title}</span>
                {entry.artist && <span className="print-cover__artist">{entry.artist}</span>}
              </span>
              <span className="print-cover__meta">{entry.meta}</span>
            </li>
          ))}
        </ol>
      )}

      {missing.length > 0 && (
        <section className="print-cover__missing">
          <h2>Not in this PDF</h2>
          <p>These songs are not saved on this device, so their pages are missing.</p>
          <ul>
            {missing.map((entry, index) => (
              <li key={index}>{entry.title}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
