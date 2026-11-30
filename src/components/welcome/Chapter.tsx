import type { ReactNode } from 'react'
import type { ChapterCopy, Paragraph } from '../../lib/welcomeContent'

interface ChapterProps {
  chapter: ChapterCopy
  children: ReactNode
}

export function StepParagraphs({ paragraphs }: { paragraphs: Paragraph[] }) {
  return (
    <>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="text-ui-text-muted text-[15px] leading-[1.55]">
          {paragraph.map((part, partIndex) =>
            part.bold ? (
              <strong key={partIndex}>{part.text}</strong>
            ) : (
              <span key={partIndex}>{part.text}</span>
            ),
          )}
        </p>
      ))}
    </>
  )
}

export default function Chapter({ chapter, children }: ChapterProps) {
  return (
    <article id={chapter.id} className={`welcome-chapter welcome-chapter--${chapter.number}`}>
      <div className="welcome-chapter-number" aria-hidden="true">
        {chapter.number}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        <p className="welcome-chapter-eyebrow font-mono text-[12px] tracking-[0.08em] uppercase">
          {chapter.eyebrow}
        </p>
        <h3 className="welcome-h3">{chapter.title}</h3>
      </div>
      <div className="col-span-full flex min-w-0 flex-col gap-4 md:gap-5">{children}</div>
    </article>
  )
}
