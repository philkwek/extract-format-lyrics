import { printColumnWidthCh, type PrintSongPage } from '../../lib/printLayout'
import PrintSection from './PrintSection'

interface PrintSongProps {
  title: string
  artist: string
  meta: string[]
  page: PrintSongPage
  /** Only the first page of a song carries its title block. */
  showTitle: boolean
  charWidthAt16Px: number
}

export default function PrintSong({
  title,
  artist,
  meta,
  page,
  showTitle,
  charWidthAt16Px,
}: PrintSongProps) {
  const widthCh = printColumnWidthCh(page.fontSizePx, page.columns, charWidthAt16Px)

  return (
    <div className="print-song" style={{ fontSize: `${page.fontSizePx}px` }}>
      {showTitle && (
        <div className="print-song__title-block">
          <h2 className="print-song__title">{title}</h2>
          <p className="print-song__meta">{[artist, ...meta].filter(Boolean).join(' · ')}</p>
        </div>
      )}
      <div className={`print-song__columns print-song__columns--${page.columns}`}>
        {page.columnsData.map((column, columnIndex) => (
          <div className="print-song__column" key={columnIndex}>
            {column.map((section, sectionIndex) => (
              <PrintSection key={sectionIndex} section={section} widthCh={widthCh} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
