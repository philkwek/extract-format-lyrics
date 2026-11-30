import { useState } from 'react'
import { shareOptions, steps, welcomeClips } from '../../lib/welcomeContent'
import { StepParagraphs } from './Chapter'
import { StepVideo } from './StepVideo'

export default function ShareStep() {
  const [selectedId, setSelectedId] = useState(shareOptions[0].id)
  const shareStep = steps.find((step) => step.id === 'share')

  if (!shareStep) return null

  const selected = shareOptions.find((option) => option.id === selectedId) ?? shareOptions[0]
  const clip = welcomeClips.find((item) => item.base === selected.clip)

  return (
    <div className="border-ui-border bg-ui-surface overflow-hidden rounded-[20px] border md:px-8 md:py-7">
      <div className="grid md:gap-6 lg:grid-cols-[5fr_7fr] lg:items-start lg:gap-9">
        <div className="flex min-w-0 flex-col gap-3 px-4 pt-5 pb-4 md:gap-3.5 md:p-0">
          <span className="text-ui-text-muted font-mono text-[12px] tracking-[0.08em] uppercase">
            {shareStep.eyebrow}
          </span>
          <h4 className="font-display text-ui-text text-[19px] leading-[1.15] font-bold">
            {shareStep.title}
          </h4>
          <StepParagraphs paragraphs={shareStep.paragraphs} />
          <div role="group" aria-label="How to share" className="mt-1 flex flex-col gap-2.5">
            {shareOptions.map((option) => {
              const isSelected = option.id === selected.id
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(option.id)}
                  className={`text-ui-text focus-visible:ring-ui-focus w-full rounded-[14px] border px-4 py-3.5 text-left text-base transition-colors focus-visible:ring-3 focus-visible:outline-none motion-reduce:transition-none ${
                    isSelected
                      ? 'border-ui-accent ring-ui-accent ring-1 ring-inset'
                      : 'border-ui-border hover:border-ui-border-strong'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>
        <div aria-live="polite" className="min-w-0">
          <div className="flex flex-col gap-4">
            <StepVideo
              key={selected.id}
              base={selected.clip}
              label={clip?.labelLight ?? selected.label}
              className="w-full"
            />
            <div className="flex flex-col gap-2.5 px-4 pt-1 pb-5 md:px-1 md:pt-0 md:pb-1">
              <StepParagraphs paragraphs={selected.paragraphs} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
