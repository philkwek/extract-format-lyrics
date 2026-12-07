import type { ReactNode } from 'react'

interface PrintPageProps {
  pageNumber: number
  pageCount: number
  headerLeft?: ReactNode
  headerRight?: ReactNode
  footerLeft?: ReactNode
  children: ReactNode
}

export default function PrintPage({
  pageNumber,
  pageCount,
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
      <div className="print-page__body" data-print-body>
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
