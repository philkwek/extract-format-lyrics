import type { ReactNode } from 'react'

interface PrintPageProps {
  pageNumber: number
  pageCount: number
  bodyKind?: 'cover' | 'song'
  headerLeft?: ReactNode
  headerRight?: ReactNode
  footerLeft?: ReactNode
  children: ReactNode
}

export default function PrintPage({
  pageNumber,
  pageCount,
  bodyKind = 'song',
  headerLeft,
  headerRight,
  footerLeft,
  children,
}: PrintPageProps) {
  return (
    <article className="print-page" aria-label={`Page ${pageNumber} of ${pageCount}`}>
      <header className="print-page__header">
        <span>{headerLeft}</span>
        <span>{headerRight}</span>
      </header>
      <div className="print-page__body" data-print-body={bodyKind}>
        {children}
      </div>
      <footer className="print-page__footer">
        <span>{footerLeft}</span>
        <span>
          Page {pageNumber} of {pageCount}
        </span>
      </footer>
    </article>
  )
}
