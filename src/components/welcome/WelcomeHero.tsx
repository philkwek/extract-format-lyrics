import { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { PadKey } from '../../lib/ambientPadPlayer'
import { resolvePadKey } from '../../lib/ambientPadPlayer'
import { keyOffset } from '../../lib/keys'
import type { PadKeyMode } from '../../lib/sessionStore'
import type { SongDisplayPrefs } from '../../lib/songPrefs'
import { transposeSong } from '../../lib/transpose'
import type { Section, Song } from '../../types/song'
import { heroCopy } from '../../lib/welcomeContent'
import { welcomeDemoSong } from '../../lib/welcomeDemoSong'
import DisplayControls from '../DisplayControls'
import SongHeader from '../SongHeader'
import SongSheet from '../SongSheet'
import { Surface } from '../ui'
import { useWelcomePad } from './WelcomePadContext'

type EditMode = 'standard' | 'simplified'

interface SectionEdits {
  standard: Section[] | null
  simplified: Section[] | null
}

const initialPrefs: SongDisplayPrefs = {
  columns: 1,
  fontSizePx: 16,
  darkMode: false,
  simplified: false,
  wrapLines: false,
  fitToScreen: false,
}

export default function WelcomeHero() {
  const pad = useWelcomePad()
  const { setKey } = pad
  const [targetKey, setTargetKey] = useState(welcomeDemoSong.originalKey ?? 'G')
  const [prefs, setPrefs] = useState<SongDisplayPrefs>(initialPrefs)
  const [padKeyMode, setPadKeyMode] = useState<PadKeyMode>('match')
  const [customPadKey, setCustomPadKey] = useState<PadKey | null>(null)
  const [sectionEdits, setSectionEdits] = useState<SectionEdits>({
    standard: null,
    simplified: null,
  })

  const simplifiedSections = welcomeDemoSong.simplifiedSections
  const canSimplify = Boolean(simplifiedSections && simplifiedSections.length > 0)
  const isSimplified = Boolean(prefs.simplified && canSimplify)
  const baseSections =
    isSimplified && simplifiedSections ? simplifiedSections : welcomeDemoSong.sections
  const editMode: EditMode = isSimplified ? 'simplified' : 'standard'
  const editedSections = sectionEdits[editMode]
  const workingSections = editedSections ?? baseSections
  const sectionsChanged = editedSections !== null

  const displayedSong = useMemo(() => {
    const base: Song = { ...welcomeDemoSong, sections: workingSections }
    const originalKey = welcomeDemoSong.originalKey
    if (!originalKey || targetKey === originalKey) return base
    return transposeSong(base, keyOffset(originalKey, targetKey), targetKey)
  }, [workingSections, targetKey])

  const resolvedCustomPadKey: PadKey = customPadKey ?? resolvePadKey(targetKey) ?? 'C'
  const effectivePadKey = padKeyMode === 'custom' ? resolvedCustomPadKey : targetKey

  useEffect(() => {
    setKey('hero', effectivePadKey)
  }, [effectivePadKey, setKey])

  const handleRenameSection = (index: number, label: string) => {
    setSectionEdits((prev) => {
      const current = prev[editMode] ?? baseSections
      const next = current.map((section, i) => (i === index ? { ...section, label } : section))
      return { ...prev, [editMode]: next }
    })
  }

  const handleDeleteSection = (index: number) => {
    setSectionEdits((prev) => {
      const current = prev[editMode] ?? baseSections
      return { ...prev, [editMode]: current.filter((_, i) => i !== index) }
    })
  }

  const handleRestoreOriginal = () => {
    setSectionEdits((prev) => ({ ...prev, [editMode]: null }))
  }

  return (
    <section
      id="top"
      className="mx-auto grid w-full max-w-[1200px] items-center gap-8 px-5 pt-8 pb-12 md:px-12 md:py-14 lg:grid-cols-[5fr_6fr] lg:gap-12"
    >
      <div className="flex min-w-0 flex-col gap-6 md:gap-8">
        <h1 className="welcome-h1 text-ui-text">{heroCopy.heading}</h1>
        <p className="text-ui-text-muted max-w-[500px] text-base leading-[1.55] md:text-[17px]">
          {heroCopy.body}
        </p>
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-3.5">
          <Link to="/" className="ui-button ui-button--md ui-button--primary w-full sm:w-auto">
            {heroCopy.primaryLabel}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <a
            href="#journey"
            className="ui-button ui-button--md ui-button--secondary w-full sm:w-auto"
          >
            {heroCopy.secondaryLabel}
          </a>
        </div>
      </div>

      <figure className="m-0 flex min-w-0 flex-col gap-3.5">
        <Surface as="div" elevated className="flex flex-col gap-4 p-4 md:p-6">
          <SongHeader song={displayedSong} />
          <DisplayControls
            prefs={prefs}
            onChangePrefs={setPrefs}
            canSimplify={canSimplify}
            simplifiedSource={welcomeDemoSong.simplifiedSource}
            onRestoreOriginal={sectionsChanged ? handleRestoreOriginal : undefined}
            originalKey={displayedSong.originalKey}
            currentKey={targetKey}
            onSelectKey={setTargetKey}
            onResetKey={() => setTargetKey(welcomeDemoSong.originalKey ?? 'G')}
            padKeyMode={padKeyMode}
            customPadKey={resolvedCustomPadKey}
            onChangePadKeyMode={setPadKeyMode}
            onSelectCustomPadKey={(key) => {
              setCustomPadKey(key)
              setPadKeyMode('custom')
            }}
            isPadPlaying={pad.isPlayingFor('hero')}
            isPadLoading={pad.isLoadingFor('hero')}
            onTogglePad={() => pad.toggle('hero', effectivePadKey)}
          />
          <SongSheet
            sections={displayedSong.sections}
            fontSizePx={prefs.fontSizePx}
            columns={prefs.columns}
            wrapLines={prefs.wrapLines}
            onRenameSection={handleRenameSection}
            onDeleteSection={handleDeleteSection}
          />
        </Surface>
        <figcaption className="text-ui-text-muted text-[15px]">
          {heroCopy.captionLead}
          <strong className="text-ui-text font-semibold">{heroCopy.captionEmphasis}</strong>
          {heroCopy.captionTail}
        </figcaption>
      </figure>
    </section>
  )
}
