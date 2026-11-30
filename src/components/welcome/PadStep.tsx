import { useEffect, useState } from 'react'
import type { PadKey } from '../../lib/ambientPadPlayer'
import type { PadKeyMode } from '../../lib/sessionStore'
import { steps } from '../../lib/welcomeContent'
import { StepParagraphs } from './Chapter'
import PadControls from '../PadControls'
import { useWelcomePad } from './WelcomePadContext'

export default function PadStep() {
  const pad = useWelcomePad()
  const { setKey } = pad
  const [padKeyMode, setPadKeyMode] = useState<PadKeyMode>('custom')
  const [customPadKey, setCustomPadKey] = useState<PadKey>('A')
  const effectivePadKey = padKeyMode === 'custom' ? customPadKey : 'G'
  const step = steps.find((item) => item.id === 'pad')

  useEffect(() => {
    setKey('step', effectivePadKey)
  }, [effectivePadKey, setKey])

  if (!step) return null

  return (
    <div className="border-ui-border bg-ui-surface flex flex-col gap-4 rounded-[20px] border md:gap-5 md:p-5 lg:grid lg:grid-cols-[1.8fr_1fr] lg:items-center lg:gap-9">
      <div className="bg-ui-surface-muted mx-3 mt-3 flex min-h-[220px] items-start justify-center rounded-[14px] px-4 pt-8 pb-24 md:m-0">
        <PadControls
          currentKey="G"
          padKeyMode={padKeyMode}
          customPadKey={customPadKey}
          onChangePadKeyMode={setPadKeyMode}
          onSelectCustomPadKey={(key) => {
            setCustomPadKey(key)
            setPadKeyMode('custom')
          }}
          isPadPlaying={pad.isPlayingFor('step')}
          isPadLoading={pad.isLoadingFor('step')}
          onTogglePad={() => pad.toggle('step', effectivePadKey)}
        />
      </div>
      <div className="flex flex-col gap-2.5 px-4 pt-1 pb-5 md:px-1 md:pt-0 md:pb-1 lg:pr-3">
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
