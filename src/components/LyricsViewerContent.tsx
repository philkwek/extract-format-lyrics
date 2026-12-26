import { useState, useEffect, useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import type { SharedLyricsSong } from '../types/song'
import { cleanLyricLine } from '../lib/exportLyrics'
import { Button, Surface } from './ui'
import ThemeToggle from './ThemeToggle'
import SongSwipe from './SongSwipe'

export interface LyricsViewerContentProps {
  songs: SharedLyricsSong[]
  setName?: string
  selectedEntryId?: string | null
  onSelectSong?: (entryId: string) => void
  onRefresh?: () => void
  showRefresh?: boolean
  isRefreshing?: boolean
  isModal?: boolean
}

export default function LyricsViewerContent({
  songs,
  setName,
  selectedEntryId: controlledEntryId,
  onSelectSong,
  onRefresh,
  showRefresh = false,
  isRefreshing = false,
  isModal = false,
}: LyricsViewerContentProps) {
  const [internalEntryId, setInternalEntryId] = useState<string | null>(null)

  const activeEntryId =
    controlledEntryId !== undefined
      ? controlledEntryId
      : internalEntryId && songs.some((s) => s.entryId === internalEntryId)
        ? internalEntryId
        : (songs[0]?.entryId ?? null)

  const activeTabRef = useRef<HTMLButtonElement | null>(null)
  const tabListRef = useRef<HTMLDivElement | null>(null)
  const contentContainerRef = useRef<HTMLDivElement | null>(null)

  // While pinch-zoomed, a sideways drag has to pan the page instead of changing song.
  const [zoomed, setZoomed] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => setZoomed(viewport.scale > 1.01)
    update()
    viewport.addEventListener('resize', update)
    return () => viewport.removeEventListener('resize', update)
  }, [])

  // Keep selected tab in view within horizontal tab list
  useEffect(() => {
    if (activeTabRef.current && tabListRef.current) {
      const tab = activeTabRef.current
      const container = tabListRef.current
      const tabLeft = tab.offsetLeft
      const tabRight = tabLeft + tab.offsetWidth
      const containerLeft = container.scrollLeft
      const containerRight = containerLeft + container.clientWidth
      if (tabLeft < containerLeft) {
        container.scrollTo({ left: Math.max(0, tabLeft - 8), behavior: 'smooth' })
      } else if (tabRight > containerRight) {
        container.scrollTo({ left: tabRight - container.clientWidth + 8, behavior: 'smooth' })
      }
    }
  }, [activeEntryId])

  const handleSelect = (entryId: string) => {
    if (entryId !== activeEntryId) {
      if (onSelectSong) {
        onSelectSong(entryId)
      } else {
        setInternalEntryId(entryId)
      }
      if (contentContainerRef.current) {
        contentContainerRef.current.scrollTop = 0
        const scrollParent = contentContainerRef.current.closest('.ui-dialog__content')
        if (scrollParent) {
          scrollParent.scrollTop = 0
        }
      }
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }

  const handleKeyDownTab = (
    e: React.KeyboardEvent,
    index: number,
    songsList: SharedLyricsSong[],
  ) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const nextIdx = (index + 1) % songsList.length
      const nextSong = songsList[nextIdx]
      if (nextSong) handleSelect(nextSong.entryId)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const prevIdx = (index - 1 + songsList.length) % songsList.length
      const prevSong = songsList[prevIdx]
      if (prevSong) handleSelect(prevSong.entryId)
    }
  }

  const activeSong = songs.find((s) => s.entryId === activeEntryId) || songs[0]
  const activeIndex = activeSong ? songs.indexOf(activeSong) : -1
  const prevSong = songs[activeIndex - 1]
  const nextSong = songs[activeIndex + 1]

  const renderSong = (song: SharedLyricsSong) => (
    <>
      <h2 className="text-2xl font-bold tracking-tight break-words whitespace-normal text-[var(--ui-text)]">
        {song.title}
      </h2>
      {song.sections.length === 0 ? (
        <Surface elevated className="p-8 text-center text-sm text-[var(--ui-text-muted)]">
          No lyrics available for this song.
        </Surface>
      ) : (
        <div className="space-y-6">
          {song.sections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-2">
              <div className="text-xs font-bold tracking-wider text-[var(--ui-text-muted)] uppercase">
                [{section.label}]
              </div>
              {section.lines.length === 0 ? (
                <div className="text-xs text-[var(--ui-text-muted)] italic">Instrumental</div>
              ) : (
                <div className="space-y-1">
                  {section.lines.map((line, lIdx) => (
                    <p
                      key={lIdx}
                      className="text-base leading-relaxed break-words whitespace-pre-wrap text-[var(--ui-text)]"
                    >
                      {cleanLyricLine(line) || '\u00A0'}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )

  return (
    <div className={isModal ? 'w-full min-w-0' : 'mx-auto w-full max-w-3xl min-w-0 space-y-3'}>
      {/* Set Header */}
      {setName && (
        <div
          className={`flex items-center justify-between ${
            isModal ? 'border-b border-[var(--ui-border)] pb-3' : ''
          }`}
        >
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-[-0.025em] break-words text-[var(--ui-text)]">
              {setName}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--ui-text-muted)]">
              {songs.length} song{songs.length === 1 ? '' : 's'} in setlist
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {showRefresh && onRefresh && (
              <Button
                size="sm"
                variant="ghost"
                icon={<RotateCcw size={14} className={isRefreshing ? 'animate-spin' : ''} />}
                onClick={onRefresh}
                title="Refresh lyrics"
              >
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            )}
            {!isModal && <ThemeToggle variant="ghost" size={15} />}
          </div>
        </div>
      )}

      {/* Sticky, Horizontally Scrollable Song Tabs */}
      {songs.length > 0 && (
        <div
          ref={tabListRef}
          className={`ui-scrollbar-thin z-20 flex w-full max-w-full min-w-0 overflow-x-auto border-b border-[var(--ui-border)] ${
            isModal
              ? 'sticky top-0 space-x-1.5 bg-[var(--ui-surface-raised)] px-4 py-2.5 sm:px-6'
              : 'sticky top-0 items-center gap-2 border-t bg-[var(--ui-canvas)]/95 py-3 backdrop-blur-md'
          }`}
          role="tablist"
          aria-label="Songs in setlist"
        >
          {songs.map((song, index) => {
            const isActive = song.entryId === activeSong?.entryId
            return (
              <button
                key={song.entryId}
                ref={isActive ? activeTabRef : null}
                role="tab"
                id={`lyrics-tab-${song.entryId}`}
                aria-selected={isActive}
                aria-controls={`lyrics-panel-${song.entryId}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => handleSelect(song.entryId)}
                onKeyDown={(e) => handleKeyDownTab(e, index, songs)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition outline-none ${
                  isActive
                    ? 'bg-ui-accent text-ui-on-accent shadow-sm'
                    : 'bg-black/5 text-neutral-600 hover:bg-black/10 dark:bg-white/5 dark:text-neutral-300 dark:hover:bg-white/10'
                } focus-visible:ring-ui-focus focus-visible:ring-2`}
              >
                <span className="opacity-70">{index + 1}.</span>
                <span className="max-w-[180px] truncate sm:max-w-[240px]">{song.title}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Single-Column Lyrics Display */}
      <SongSwipe
        contentKey={activeSong?.entryId ?? ''}
        enabled={!isModal && !zoomed}
        swipeOnly
        canPrev={Boolean(prevSong)}
        canNext={Boolean(nextSong)}
        prevTitle={prevSong?.title ?? ''}
        nextTitle={nextSong?.title ?? ''}
        onPrev={() => prevSong && handleSelect(prevSong.entryId)}
        onNext={() => nextSong && handleSelect(nextSong.entryId)}
      >
        {/* The songs either side, so the next one is visible while dragging. */}
        {!isModal &&
          [prevSong, nextSong].map(
            (song, side) =>
              song && (
                <div
                  key={song.entryId}
                  inert
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 space-y-6 ${
                    side === 0 ? '-translate-x-full' : 'translate-x-full'
                  }`}
                >
                  {renderSong(song)}
                </div>
              ),
          )}
        <div
          ref={contentContainerRef}
          // Tall enough that the space under a short song can be swiped too.
          className={
            isModal ? 'mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6' : 'min-h-[60dvh] space-y-6'
          }
        >
          {!activeSong ? (
            <Surface elevated className="p-8 text-center text-sm text-[var(--ui-text-muted)]">
              No songs available in this set.
            </Surface>
          ) : (
            <div
              id={`lyrics-panel-${activeSong.entryId}`}
              role="tabpanel"
              aria-labelledby={`lyrics-tab-${activeSong.entryId}`}
              className="space-y-6"
            >
              {renderSong(activeSong)}
            </div>
          )}
        </div>
      </SongSwipe>
    </div>
  )
}
