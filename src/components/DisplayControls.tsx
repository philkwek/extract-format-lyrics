import type { CSSProperties } from 'react'
import {
  AlertTriangle,
  Pencil,
  RefreshCw,
  RotateCcw,
  Scan,
  WandSparkles,
  WrapText,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { resolvePadKey, type PadKey } from '../lib/ambientPadPlayer'
import { fitCaption } from '../lib/plural'
import type { PadKeyMode } from '../lib/sessionStore'
import type { SheetColumns } from '../lib/songLayout'
import type { SongDisplayPrefs } from '../lib/songPrefs'
import { reducedMotionTransition, segmentedSpring } from '../lib/uiMotion'
import PadControls from './PadControls'
import TransposeSelector from './TransposeSelector'
import { Button, StatusBanner } from './ui'

export interface FitControlLayout {
  columns: SheetColumns
  fontSizePx: number
  fitsOnScreen: boolean
}

interface DisplayControlsProps {
  prefs: SongDisplayPrefs
  onChangePrefs: (newPrefs: SongDisplayPrefs) => void
  canSimplify?: boolean
  simplifiedSource?: 'official' | 'algorithmic'
  onRestoreOriginal?: () => void
  onUpdateChart?: () => void
  isUpdatingChart?: boolean
  isEditingChords?: boolean
  onToggleEditChords?: () => void
  hasLyricOverflow?: boolean
  isPadPlaying?: boolean
  isPadLoading?: boolean
  originalKey?: string | null
  currentKey?: string | null
  onSelectKey?: (newKey: string) => void
  onResetKey?: () => void
  padKeyMode?: PadKeyMode
  customPadKey?: PadKey | null
  onChangePadKeyMode?: (mode: PadKeyMode) => void
  onSelectCustomPadKey?: (key: PadKey) => void
  onTogglePad?: () => void
  variant?: 'default' | 'fullscreen'
  showPads?: boolean
  showStatus?: boolean
  fitActive?: boolean
  fitLayout?: FitControlLayout | null
  onToggleFit?: () => void
  fitNotice?: string | null
}

export default function DisplayControls({
  prefs,
  onChangePrefs,
  canSimplify,
  simplifiedSource,
  onRestoreOriginal,
  onUpdateChart,
  isUpdatingChart,
  isEditingChords,
  onToggleEditChords,
  hasLyricOverflow,
  isPadPlaying,
  isPadLoading,
  originalKey,
  currentKey,
  onSelectKey,
  onResetKey,
  padKeyMode = 'match',
  customPadKey,
  onChangePadKeyMode,
  onSelectCustomPadKey,
  onTogglePad,
  variant = 'default',
  showPads = true,
  showStatus = true,
  fitActive = false,
  fitLayout,
  onToggleFit,
  fitNotice,
}: DisplayControlsProps) {
  const reduceMotion = useReducedMotion()
  const resolvedCustomKey: PadKey = customPadKey ?? resolvePadKey(currentKey) ?? 'C'
  const effectivePadKey = padKeyMode === 'custom' ? resolvedCustomKey : currentKey
  const canPlayPad = Boolean(resolvePadKey(effectivePadKey))
  const isFullScreen = variant === 'fullscreen'
  const displayFontSizePx = fitActive && fitLayout ? fitLayout.fontSizePx : prefs.fontSizePx
  const showRightGroup =
    (!isFullScreen && Boolean(onSelectKey)) ||
    (showPads && onTogglePad && Boolean(onChangePadKeyMode || canPlayPad || isPadPlaying)) ||
    (!isFullScreen &&
      Boolean(canSimplify || onToggleEditChords || onRestoreOriginal || onUpdateChart))

  const handleColumnChange = (column: SheetColumns) => {
    onChangePrefs({
      ...prefs,
      columns: column,
      fitToScreen: fitActive ? false : prefs.fitToScreen,
    })
  }

  const handleFontSizeChange = (delta: number) => {
    const nextSize = Math.max(10, Math.min(22, displayFontSizePx + delta))
    if (nextSize === displayFontSizePx) return
    onChangePrefs({
      ...prefs,
      fontSizePx: nextSize,
      fitToScreen: fitActive ? false : prefs.fitToScreen,
    })
  }

  const caption =
    fitActive && fitLayout ? fitCaption(fitLayout.columns, fitLayout.fontSizePx) : null
  const overflowMessage = hasLyricOverflow
    ? 'Lyric overflow detected. Try fewer columns or a smaller text size, or turn on Wrap.'
    : null
  const statusMessage = fitNotice ?? overflowMessage ?? caption

  return (
    <div className={`${isFullScreen ? 'space-y-1.5 pb-0' : 'space-y-2 pb-1'} text-xs`}>
      <div
        className={
          isFullScreen
            ? 'flex flex-wrap items-center justify-start gap-x-3 gap-y-2'
            : 'flex flex-col flex-wrap items-center justify-between gap-x-3 gap-y-4 lg:flex-row lg:items-center'
        }
      >
        <div className="mr-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            {isFullScreen && onToggleFit && (
              <Button
                size="sm"
                variant="secondary"
                pressed={fitActive}
                icon={<Scan size={14} />}
                onClick={onToggleFit}
                title={fitActive ? 'Turn off fit to screen' : 'Fit the whole song on screen'}
              >
                Fit screen
              </Button>
            )}
            <div
              role="group"
              aria-label="Columns"
              title="Columns"
              className="ui-segmented ui-segmented--compact"
              style={{ '--seg-count': 4 } as CSSProperties}
            >
              <motion.span
                aria-hidden="true"
                className="ui-segmented__thumb"
                initial={false}
                animate={{
                  x: `${(prefs.columns - 1) * 100}%`,
                  opacity: fitActive ? 0 : 1,
                  scale: fitActive ? 0.92 : 1,
                }}
                transition={reduceMotion ? reducedMotionTransition : segmentedSpring}
              />

              {([1, 2, 3, 4] as const).map((column) => (
                <button
                  key={column}
                  type="button"
                  aria-pressed={!fitActive && prefs.columns === column}
                  onClick={() => handleColumnChange(column)}
                  className={`ui-segmented__item ${
                    !fitActive && prefs.columns === column ? 'ui-segmented__item--active' : ''
                  }`}
                >
                  {column}
                </button>
              ))}
            </div>
          </div>

          <div
            role="group"
            aria-label="Font size"
            className="inline-flex h-8 items-center rounded-[0.7rem] border border-[var(--ui-border)] bg-[var(--ui-surface-muted)] p-[2px] pointer-coarse:h-11"
          >
            <button
              type="button"
              aria-label="Decrease song font size"
              onClick={() => handleFontSizeChange(-1)}
              className="h-[26px] cursor-pointer rounded-[0.55rem] px-2 text-[11px] font-semibold text-[var(--ui-text-muted)] transition-[color,background-color,transform] duration-100 ease-out select-none hover:bg-[var(--ui-surface-raised)] hover:text-[var(--ui-text)] active:scale-[0.95] disabled:opacity-30 pointer-coarse:h-10"
            >
              A−
            </button>
            <span className="w-6 text-center font-mono text-[11px] font-bold text-[var(--ui-text)] tabular-nums select-none">
              {displayFontSizePx}
            </span>
            <button
              type="button"
              aria-label="Increase song font size"
              onClick={() => handleFontSizeChange(1)}
              className="h-[26px] cursor-pointer rounded-[0.55rem] px-2 text-[11px] font-semibold text-[var(--ui-text-muted)] transition-[color,background-color,transform] duration-100 ease-out select-none hover:bg-[var(--ui-surface-raised)] hover:text-[var(--ui-text)] active:scale-[0.95] disabled:opacity-30 pointer-coarse:h-10"
            >
              A+
            </button>
          </div>

          <Button
            size="sm"
            variant="secondary"
            pressed={Boolean(prefs.wrapLines)}
            icon={<WrapText size={14} />}
            onClick={() =>
              onChangePrefs({
                ...prefs,
                wrapLines: !prefs.wrapLines,
                fitToScreen: fitActive ? false : prefs.fitToScreen,
              })
            }
            title={
              prefs.wrapLines
                ? 'Turn off automatic line wrapping'
                : 'Wrap long chord and lyric lines'
            }
          >
            {prefs.wrapLines ? 'Wrapped' : 'Wrap'}
          </Button>
        </div>

        {showRightGroup && (
          <div className="flex grow flex-wrap gap-1.5 lg:ml-auto lg:justify-end">
            {!isFullScreen && onSelectKey && (
              <TransposeSelector
                originalKey={originalKey ?? null}
                currentKey={currentKey ?? null}
                onSelectKey={onSelectKey}
                onReset={onResetKey || (() => {})}
              />
            )}
            {!isFullScreen && canSimplify && (
              <div className="inline-flex items-center gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  pressed={Boolean(prefs.simplified)}
                  icon={<WandSparkles size={14} />}
                  onClick={() => onChangePrefs({ ...prefs, simplified: !prefs.simplified })}
                >
                  {prefs.simplified ? 'Simplified' : 'Simplify'}
                </Button>
                {prefs.simplified && simplifiedSource === 'algorithmic' && (
                  <span
                    title="Extra chord notes removed. Some chords may sound different."
                    aria-label="Extra chord notes removed. Some chords may sound different."
                    className="inline-flex shrink-0 items-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ui-text-muted)] select-none"
                  >
                    Auto
                  </span>
                )}
              </div>
            )}
            {showPads && (
              <PadControls
                currentKey={currentKey}
                padKeyMode={padKeyMode}
                customPadKey={customPadKey}
                isPadPlaying={isPadPlaying}
                isPadLoading={isPadLoading}
                onChangePadKeyMode={onChangePadKeyMode}
                onSelectCustomPadKey={onSelectCustomPadKey}
                onTogglePad={onTogglePad}
                variant={isFullScreen ? 'fullscreen' : 'default'}
              />
            )}
            {!isFullScreen && onToggleEditChords && (
              <Button
                size="sm"
                variant="secondary"
                pressed={Boolean(isEditingChords)}
                icon={<Pencil size={14} />}
                onClick={onToggleEditChords}
                title={isEditingChords ? 'Exit chord editing mode' : 'Edit, move, or delete chords'}
              >
                {isEditingChords ? 'Save edits' : 'Edit chords'}
              </Button>
            )}
            {!isFullScreen && onRestoreOriginal && (
              <Button
                size="sm"
                variant="ghost"
                icon={<RotateCcw size={14} />}
                onClick={onRestoreOriginal}
                title="Restore original chords and sections"
              >
                Restore
              </Button>
            )}
            {!isFullScreen && onUpdateChart && (
              <Button
                size="sm"
                variant="ghost"
                icon={<RefreshCw size={14} />}
                loading={isUpdatingChart}
                onClick={onUpdateChart}
                title="Get the latest version of this chart from its website"
              >
                Update chart
              </Button>
            )}
          </div>
        )}
      </div>

      {isFullScreen ? (
        showStatus ? (
          <div
            role="status"
            className="min-h-[14px] text-[10px] leading-[14px] text-[var(--ui-text-muted)]"
          >
            {statusMessage ?? '\u00A0'}
          </div>
        ) : null
      ) : (
        hasLyricOverflow && (
          <StatusBanner tone="warning" icon={<AlertTriangle size={15} />}>
            <strong>Lyric overflow detected.</strong>{' '}
            {isEditingChords
              ? 'Use Split line to choose a line phrase break.'
              : 'Enter Edit Chords to choose a line phrase break.'}
          </StatusBanner>
        )
      )}
    </div>
  )
}
