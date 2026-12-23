import { Fragment } from 'react'
import type { Line, Section } from '../../types/song'
import { chordLineGaps } from '../../lib/chords'
import { wrapLyricLine } from '../../lib/lyricWrap'
import LyricLine from '../sheet/LyricLine'

function PrintLine({ line, widthCh }: { line: Line; widthCh: number }) {
  if (line.kind === 'tab') {
    return <div className="print-line print-line--tab">{line.raw}</div>
  }

  if (line.kind === 'chords-only') {
    const gaps = chordLineGaps(line)
    return (
      <div className="print-line print-line--chords">
        {gaps[0]}
        {line.chords.map((chord, index) => (
          <Fragment key={index}>
            <span className="print-chord font-bold">{chord}</span>
            {gaps[index + 1]}
          </Fragment>
        ))}
      </div>
    )
  }

  if (!line.text.trim() && line.chords.length === 0) {
    return <div className="print-line print-line--blank" />
  }

  const rows = wrapLyricLine(line, widthCh)

  return (
    <div className="print-line print-line--lyric">
      {rows.map((row, index) => (
        <LyricLine key={index} tone="print" text={row.text} chords={row.chords} />
      ))}
    </div>
  )
}

interface PrintSectionProps {
  section: Section
  /** Width of one column, in character cells. */
  widthCh: number
}

export default function PrintSection({ section, widthCh }: PrintSectionProps) {
  return (
    <section className="print-section">
      <h3 className="print-section__label">{section.label}</h3>
      <div className="print-section__lines">
        {section.lines.map((line, index) => (
          <PrintLine key={index} line={line} widthCh={widthCh} />
        ))}
      </div>
    </section>
  )
}
