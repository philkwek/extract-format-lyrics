import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { classes } from '../../lib/classes'
import { partitionSections, type SheetColumns } from '../../lib/songLayout'
import { toPresenterSections, usePresenterFit } from '../../lib/presenterFit'
import { useFontsReady } from '../../lib/useFontsReady'
import { BLANK_SECTION } from '../../lib/presenterNavigation'
import {
  resolveAlign,
  type PresenterDisplay,
  type PresenterView,
} from '../../lib/presenterSettings'
import type { SharedLyricsSection, SharedLyricsSong } from '../../types/song'

const FADE_MS = 300
const BLACKOUT_FADE_MS = 600

interface PresenterCanvasProps {
  song: SharedLyricsSong | null
  display: PresenterDisplay
  view: PresenterView
  sectionIndex: number | null
  blackout: boolean
  /** The design height the font maths are based on, so the canvas scales with its parent. */
  heightPx: number
}

function songSignature(song: SharedLyricsSong | null): string {
  if (!song) return ''
  return [
    song.entryId,
    ...song.sections.map((section) => `${section.label}\u0000${section.lines.join('\u0000')}`),
  ].join('\u0001')
}

function contentKey(
  song: SharedLyricsSong,
  display: PresenterDisplay,
  view: PresenterView,
  sectionIndex: number | null,
): string {
  return `${songSignature(song)}:${view}:${sectionIndex ?? ''}:${display.caps}:${display.textScale}:${display.sectionPosition}`
}

function sectionAt(song: SharedLyricsSong, index: number | null): SharedLyricsSection | null {
  if (song.sections.length === 0) return null
  const clamped = Math.min(Math.max(index ?? 0, 0), song.sections.length - 1)
  return song.sections[clamped] ?? null
}

function SectionBlock({ section }: { section: SharedLyricsSection }) {
  return (
    <section>
      {section.label && <div className="font-bold">{section.label}</div>}
      {section.lines.map((line, lineIndex) => (
        <div key={lineIndex} className="font-medium">
          {line || '\u00a0'}
        </div>
      ))}
    </section>
  )
}

export default function PresenterCanvas({
  song,
  display,
  view,
  sectionIndex,
  blackout,
  heightPx,
}: PresenterCanvasProps) {
  const reduceMotion = Boolean(useReducedMotion())
  const [shownSong, setShownSong] = useState<SharedLyricsSong | null>(song)
  const [shownSectionIndex, setShownSectionIndex] = useState<number | null>(sectionIndex)
  const [visible, setVisible] = useState(true)
  const [lyricsVisible, setLyricsVisible] = useState(true)
  const fontsReady = useFontsReady()

  const sameSong = Boolean(song && shownSong && song.entryId === shownSong.entryId)
  const displayedSong = sameSong ? song : shownSong
  // Going into or out of the blank section keeps the old section until the lyrics fade out.
  const blankChanging =
    sameSong && (sectionIndex === BLANK_SECTION) !== (shownSectionIndex === BLANK_SECTION)
  const displayedSectionIndex = sameSong && !blankChanging ? sectionIndex : shownSectionIndex

  useEffect(() => {
    const show = () => {
      setShownSong(song)
      setShownSectionIndex(sectionIndex)
      setVisible(true)
      setLyricsVisible(true)
    }
    // A different song fades everything; the blank section fades only the lyrics; the rest is instant.
    const fade = (hide: () => void) => [
      window.setTimeout(hide, 0),
      window.setTimeout(show, FADE_MS),
    ]
    const canFade = Boolean(song && shownSong) && !reduceMotion
    const timers =
      canFade && !sameSong
        ? fade(() => setVisible(false))
        : canFade && blankChanging
          ? fade(() => setLyricsVisible(false))
          : [window.setTimeout(show, 0)]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [sameSong, blankChanging, song, sectionIndex, shownSong, reduceMotion])

  const sectionsView = view === 'sections'
  const maxFontPx = Math.round((heightPx * (sectionsView ? 72 : 56)) / 1080)
  const minFontPx = Math.max(14, Math.round(heightPx * 0.018))
  const { containerRef, fontPx, columns, fitsOnScreen } = usePresenterFit({
    enabled: Boolean(displayedSong) && !blackout,
    contentKey: displayedSong
      ? `${contentKey(displayedSong, display, view, displayedSectionIndex)}|${fontsReady}`
      : '',
    maxFontPx,
    minFontPx,
    maxColumns: sectionsView ? 1 : 3,
    textScale: display.textScale,
  })

  if (!song) {
    return <div className="h-full w-full overflow-hidden bg-black" aria-hidden="true" />
  }

  const sheetColumns = Math.min(3, Math.max(1, columns)) as SheetColumns
  const blank = displayedSectionIndex === BLANK_SECTION
  const sectionColumns =
    displayedSong && !blank
      ? partitionSections(toPresenterSections(displayedSong), sheetColumns)
      : []
  const activeSection =
    displayedSong && !blank ? sectionAt(displayedSong, displayedSectionIndex) : null
  const align = resolveAlign(display, view)
  const isDark = display.theme === 'dark'
  const centerSection = sectionsView && display.sectionPosition !== 'top'
  const vertical = centerSection ? 'items-center' : 'items-start'

  return (
    <div
      className={classes(
        'relative h-full w-full overflow-hidden',
        isDark ? 'bg-neutral-950 text-neutral-100' : 'bg-white text-neutral-950',
      )}
    >
      <div
        style={{
          opacity: visible ? 1 : 0,
          transition: reduceMotion ? 'none' : `opacity ${FADE_MS}ms ease`,
        }}
      >
        <div
          className="absolute font-medium"
          style={{ left: '2.5%', top: '3.7%', fontSize: `${(heightPx * 28) / 1080}px` }}
        >
          {displayedSong?.title}
        </div>
        <div
          className="absolute"
          style={{
            opacity: lyricsVisible ? 1 : 0,
            transition: reduceMotion ? 'none' : `opacity ${FADE_MS}ms ease`,
            top: '10.4%',
            left: '4.2%',
            right: '4.2%',
            bottom: centerSection ? '10.4%' : '4%',
          }}
        >
          <div
            ref={containerRef}
            className={classes(
              'h-full w-full',
              fitsOnScreen ? 'overflow-hidden' : 'overflow-y-auto',
            )}
          >
            <div
              data-presenter-content
              className={classes(
                'flex min-h-full w-full justify-center',
                vertical,
                align === 'center' ? 'text-center' : 'text-left',
                display.caps && 'uppercase',
              )}
              style={{ gap: '1.4em', fontSize: `${fontPx}px`, lineHeight: 1.5 }}
            >
              {sectionsView
                ? activeSection && (
                    <div className="flex max-w-full shrink-0 flex-col" style={{ gap: '0.8em' }}>
                      <SectionBlock section={activeSection} />
                    </div>
                  )
                : sectionColumns.map((column, columnIndex) => (
                    <div
                      key={columnIndex}
                      className="flex min-w-0 flex-col"
                      style={{ gap: '0.8em' }}
                    >
                      {column.map(({ section, originalIndex }) => (
                        <section key={originalIndex}>
                          {section.label && <div className="font-bold">{section.label}</div>}
                          {section.lines.map((line, lineIndex) => (
                            <div key={lineIndex} className="font-medium">
                              {line.kind === 'lyric'
                                ? line.text || '\u00a0'
                                : line.kind === 'tab'
                                  ? line.raw
                                  : line.chords.join('   ')}
                            </div>
                          ))}
                        </section>
                      ))}
                    </div>
                  ))}
            </div>
          </div>
        </div>
      </div>
      <div
        className="pointer-events-none absolute inset-0 bg-black"
        aria-hidden="true"
        style={{
          opacity: blackout ? 1 : 0,
          transition: reduceMotion ? 'none' : `opacity ${BLACKOUT_FADE_MS}ms ease`,
        }}
      />
    </div>
  )
}
