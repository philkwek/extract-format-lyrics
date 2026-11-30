import { sourcesBand } from '../../lib/welcomeContent'

export default function SourcesBand() {
  return (
    <section
      aria-label="Supported chord sites"
      className="border-ui-border border-y bg-[var(--welcome-tint)] font-sans"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start gap-3 px-5 py-5 md:flex-row md:items-center md:gap-10 md:px-12">
        <span className="text-ui-text-muted font-mono text-[12px] tracking-[0.08em] uppercase">
          {sourcesBand.label}
        </span>
        <ul className="font-display flex list-none flex-wrap gap-x-5 gap-y-1.5 text-[17px] leading-tight font-semibold tracking-[-0.01em] md:text-[18px]">
          {sourcesBand.sites.map((site, index) => (
            <li key={site} className="flex items-center gap-2">
              {index > 0 && (
                <span aria-hidden="true" className="hidden md:inline">
                  ·
                </span>
              )}
              <span>{site}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
