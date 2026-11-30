import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { installStore, useInstallNotice, type InstallPromptStore } from '../../lib/installPrompt'
import { closingCopy } from '../../lib/welcomeContent'
import InstallStepsDialog from '../InstallStepsDialog'

export default function Closing({
  install: store = installStore,
}: {
  install?: InstallPromptStore
}) {
  const install = useInstallNotice(store)
  const [stepsOpen, setStepsOpen] = useState(false)

  return (
    <section
      aria-labelledby="closing-heading"
      className="border-ui-border border-t bg-[var(--welcome-tint)]"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start gap-4 px-5 py-12 md:gap-5 md:px-12 md:py-[72px]">
        <h2
          id="closing-heading"
          className="font-display text-ui-text max-w-[820px] text-[32px] leading-[1.08] font-bold tracking-[-0.03em] md:text-[46px] md:leading-[1.04]"
        >
          {closingCopy.heading}
        </h2>
        <p className="text-ui-text-muted max-w-[560px] text-base leading-[1.55] md:text-[17px]">
          {closingCopy.body}
        </p>
        <div className="mt-1 flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-5">
          <Link to="/" className="ui-button ui-button--md ui-button--primary w-full sm:w-auto">
            {closingCopy.primaryLabel}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {!install.installed && (
            <button
              type="button"
              onClick={() => {
                if (install.canPrompt) void install.promptInstall()
                else setStepsOpen(true)
              }}
              className="text-ui-text-muted hover:text-ui-text focus-visible:ring-ui-focus w-full rounded-md py-2 text-center text-[15px] font-medium underline underline-offset-4 outline-none focus-visible:ring-3 sm:w-auto"
            >
              {closingCopy.secondaryLabel}
            </button>
          )}
        </div>
      </div>
      <InstallStepsDialog
        isOpen={stepsOpen}
        platform={install.platform}
        onClose={() => setStepsOpen(false)}
      />
    </section>
  )
}
