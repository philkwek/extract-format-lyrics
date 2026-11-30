import { CircleQuestionMark } from 'lucide-react'
import type { ReactNode } from 'react'
import { chapters, journeyCopy, steps, welcomeClips, type StepCopy } from '../../lib/welcomeContent'
import Chapter, { StepParagraphs } from './Chapter'
import ShareStep from './ShareStep'
import { StepVideo } from './StepVideo'

const railItems = [
  { href: '#ch-1', label: '1 · Prepare', dot: 'welcome-rail-dot--1' },
  { href: '#ch-2', label: '2 · Share', dot: 'welcome-rail-dot--2' },
  { href: '#ch-3', label: '3 · Play', dot: 'welcome-rail-dot--3' },
]

const railLinkClass =
  'text-ui-text hover:bg-[var(--welcome-tint)] focus-visible:ring-ui-focus flex items-center gap-2 rounded-full border border-ui-border px-3.5 py-2.5 font-mono text-[12px] tracking-[0.08em] uppercase no-underline outline-none focus-visible:ring-3'

function StepCard({ step }: { step: StepCopy }) {
  const clip = welcomeClips.find((item) => item.base === step.clip)

  return (
    <div className="border-ui-border bg-ui-surface flex flex-col gap-4 overflow-hidden rounded-[20px] border md:gap-6 md:p-5">
      {step.clip && clip ? (
        <StepVideo
          base={step.clip}
          label={clip.labelLight}
          className="w-full md:mx-auto md:max-w-[720px]"
        />
      ) : null}
      <div className="flex flex-col gap-2.5 px-4 pt-1 pb-5 md:px-1 md:pt-0 md:pb-1">
        <span className="text-ui-text-muted font-mono text-[12px] tracking-[0.08em] uppercase">
          {step.eyebrow}
        </span>
        <h4 className="font-display text-ui-text text-[19px] leading-[1.15] font-bold">
          {step.title}
        </h4>
        <StepParagraphs paragraphs={step.paragraphs} />
      </div>
    </div>
  )
}

function Connector() {
  return (
    <div aria-hidden="true" className="welcome-connector">
      <div className="welcome-connector__arc" />
      <div className="welcome-connector__turn" />
      <svg width="16" height="10" viewBox="0 0 16 10" className="welcome-connector__arrow">
        <path d="M1 1l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    </div>
  )
}

export default function Journey({ padStep }: { padStep: ReactNode }) {
  const fullScreenStep = steps.find((step) => step.id === 'full-screen')

  return (
    <section
      id="journey"
      aria-labelledby="journey-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-5 pt-12 pb-6 font-sans md:gap-8 md:px-12 md:pt-[72px]"
    >
      <div className="flex max-w-[980px] flex-col gap-3 md:gap-5">
        <p className="text-ui-accent-strong font-mono text-[12px] tracking-[0.08em] uppercase">
          {journeyCopy.eyebrow}
        </p>
        <h2 id="journey-heading" className="welcome-h2 text-ui-text">
          {journeyCopy.heading}
        </h2>
        <p className="text-ui-text-muted max-w-[600px] text-base leading-[1.55]">
          {journeyCopy.body}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_168px]">
        <div className="flex min-w-0 flex-col gap-5 lg:gap-0">
          <Chapter chapter={chapters[0]}>
            {steps
              .filter((step) => step.chapter === 1)
              .map((step) => (
                <StepCard key={step.id} step={step} />
              ))}
          </Chapter>

          <Connector />

          <Chapter chapter={chapters[1]}>
            <ShareStep />
          </Chapter>

          <Connector />

          <Chapter chapter={chapters[2]}>
            {padStep}
            {fullScreenStep ? <StepCard step={fullScreenStep} /> : null}
          </Chapter>
        </div>

        <nav aria-label="Chapters" className="sticky top-[84px] hidden flex-col gap-2.5 lg:flex">
          <span className="text-ui-text-muted px-1 pb-1.5 font-mono text-[12px] tracking-[0.08em] uppercase">
            Chapters
          </span>
          {railItems.map((item) => (
            <a key={item.href} href={item.href} className={railLinkClass}>
              <span aria-hidden="true" className={`welcome-rail-dot ${item.dot}`} />
              {item.label}
            </a>
          ))}
          <a href="#questions" className={`${railLinkClass} mt-3.5`}>
            <CircleQuestionMark size={14} aria-hidden="true" />
            Questions
          </a>
        </nav>
      </div>
    </section>
  )
}
