import { useRef } from 'react'
import type {
  ButtonHTMLAttributes,
  CSSProperties,
  HTMLAttributes,
  KeyboardEvent,
  ReactNode,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { classes } from '../../lib/classes'
import { reducedMotionTransition, segmentedSpring } from '../../lib/uiMotion'
import { liveToneClasses, type LiveTone } from './liveTone'

export { default as ConfirmDialog } from './ConfirmDialog'
export { default as ListboxSelect } from './ListboxSelect'
export type ButtonVariant =
  'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid' | 'success'
export type ButtonSize = 'sm' | 'md' | 'icon'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  loading?: boolean
  /** For toggles that stay on, such as Wrap or Fit screen. */
  pressed?: boolean
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'ui-button--primary',
  secondary: 'ui-button--secondary',
  ghost: 'ui-button--ghost',
  danger: 'ui-button--danger',
  'danger-solid': 'ui-button--danger-solid',
  success: 'ui-button--success',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'ui-button--sm',
  md: 'ui-button--md',
  icon: 'ui-button--icon',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  loading = false,
  pressed,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-pressed={typeof pressed === 'boolean' ? pressed : undefined}
      className={classes(
        'ui-button',
        buttonVariants[variant],
        buttonSizes[size],
        pressed && 'ui-button--pressed',
        className,
      )}
      {...props}
    >
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : icon}
      {children}
    </button>
  )
}

interface IconButtonProps extends Omit<ButtonProps, 'size' | 'children'> {
  label: string
  children: ReactNode
}

export function IconButton({ label, children, ...props }: IconButtonProps) {
  return (
    <Button size="icon" aria-label={label} title={props.title || label} {...props}>
      {children}
    </Button>
  )
}

interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
  busy?: boolean
  className?: string
}

export function Switch({ checked, onChange, label, disabled, busy, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={classes('ui-switch', className)}
      onClick={() => onChange(!checked)}
    >
      <span className="ui-switch__track" aria-hidden="true">
        <span className="ui-switch__thumb" />
      </span>
    </button>
  )
}

interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

interface SegmentedControlProps<T extends string> {
  value: T
  options: Array<SegmentedOption<T>>
  onChange: (value: T) => void
  label: string
  className?: string
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  const reduceMotion = useReducedMotion()
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    let nextIndex: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (activeIndex + 1) % options.length
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = (activeIndex - 1 + options.length) % options.length
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = options.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    const next = options[nextIndex]
    if (next.value !== value) onChange(next.value)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <div
      className={classes('ui-segmented', className)}
      role="tablist"
      aria-label={label}
      style={{ '--seg-count': options.length } as CSSProperties}
    >
      {options.length > 0 && (
        <motion.span
          aria-hidden="true"
          className="ui-segmented__thumb"
          initial={false}
          animate={{ x: `${activeIndex * 100}%` }}
          transition={reduceMotion ? reducedMotionTransition : segmentedSpring}
        />
      )}
      {options.map((option, index) => {
        const isActive = option.value === value
        return (
          <button
            key={option.value}
            ref={(node) => {
              tabRefs.current[index] = node
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            className={classes('ui-segmented__item', isActive && 'ui-segmented__item--active')}
            onClick={() => onChange(option.value)}
            onKeyDown={handleKeyDown}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}

interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article'
  elevated?: boolean
}

export function Surface({
  as: Component = 'section',
  elevated = false,
  className,
  ...props
}: SurfaceProps) {
  return (
    <Component
      className={classes('ui-surface', elevated && 'ui-surface--elevated', className)}
      {...props}
    />
  )
}

export type StatusTone = 'info' | 'success' | 'warning' | 'error'

interface StatusBannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** null leaves the colours to className, e.g. the live set tones. */
  tone?: StatusTone | null
  icon?: ReactNode
  /** Short bold heading shown above the message. */
  title?: ReactNode
  /** Buttons on the right; they wrap below the message when space runs out. */
  actions?: ReactNode
}

export function StatusBanner({
  tone = 'info',
  icon,
  title,
  actions,
  className,
  children,
  ...props
}: StatusBannerProps) {
  return (
    <div className={classes('ui-status', tone && `ui-status--${tone}`, className)} {...props}>
      <div role={tone === 'error' ? 'alert' : 'status'} className="ui-status__message">
        {icon && (
          <span className="ui-status__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {title && <p className="font-semibold">{title}</p>}
          {children}
        </div>
      </div>
      {actions && <div className="ui-status__actions">{actions}</div>}
    </div>
  )
}

export function LivePill({
  tone = 'live',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: LiveTone }) {
  return (
    <span
      className={classes(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        liveToneClasses[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}

interface ToastProps {
  open: boolean
  /** Read out by screen readers whenever it changes. */
  message: string
  icon?: ReactNode
  actions?: ReactNode
  onPause?: () => void
  onResume?: () => void
  /** Draws a draining ring before the icon over this many milliseconds. */
  progressMs?: number
  /** Restarts the ring when this changes, for a second action inside one window. */
  progressKey?: string | number
}

const UNDO_RING_RADIUS = 6.5
const UNDO_RING_CIRCUMFERENCE = 2 * Math.PI * UNDO_RING_RADIUS

/** A short note at the bottom of the screen. It covers nothing in the page layout. */
export function Toast({
  open,
  message,
  icon,
  actions,
  onPause,
  onResume,
  progressMs,
  progressKey,
}: ToastProps) {
  const reduceMotion = useReducedMotion()
  const hidden = reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }
  return (
    // --song-tray-lift is set by the song tray while its bar is pinned, so this sits just above it.
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem+var(--song-tray-lift,0px))] z-40 flex justify-center px-4">
      <span role="status" className="sr-only">
        {open ? message : ''}
      </span>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={hidden}
            animate={{ opacity: 1, y: 0 }}
            exit={hidden}
            transition={reducedMotionTransition}
            onMouseEnter={onPause}
            onMouseLeave={onResume}
            onFocus={onPause}
            onBlur={onResume}
            className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] py-1 pr-1 pl-3 text-sm text-[var(--ui-text)] shadow-[var(--ui-shadow-lg)]"
          >
            {progressMs !== undefined && progressMs > 0 && (
              <svg
                key={progressKey}
                aria-hidden="true"
                width={16}
                height={16}
                viewBox="0 0 16 16"
                className="shrink-0 -rotate-90"
              >
                <motion.circle
                  data-undo-ring
                  aria-hidden="true"
                  cx={8}
                  cy={8}
                  r={UNDO_RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeDasharray={UNDO_RING_CIRCUMFERENCE}
                  initial={{ strokeDashoffset: 0 }}
                  animate={{ strokeDashoffset: UNDO_RING_CIRCUMFERENCE }}
                  transition={{ duration: progressMs / 1000, ease: 'linear' }}
                />
              </svg>
            )}
            {icon && (
              <span aria-hidden="true" className="flex shrink-0">
                {icon}
              </span>
            )}
            <p aria-hidden="true" className="min-w-0 flex-1 py-1.5 leading-5">
              {message}
            </p>
            {actions}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
