// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PadControls from '../../src/components/PadControls'
import { PAD_KEYS } from '../../src/lib/ambientPadPlayer'

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

afterEach(cleanup)

describe('PadControls', () => {
  it('keeps a stop button while a pad plays over a song with no key', async () => {
    const onTogglePad = vi.fn()
    render(<PadControls currentKey={null} isPadPlaying onTogglePad={onTogglePad} />)
    await userEvent.click(screen.getByRole('button', { name: 'Pads playing' }))
    expect(onTogglePad).toHaveBeenCalledTimes(1)
  })

  it('shows all 12 pad key buttons in Custom mode and calls onSelectCustomPadKey', async () => {
    const user = userEvent.setup()
    const onChangePadKeyMode = vi.fn()
    const onSelectCustomPadKey = vi.fn()

    const { rerender } = render(
      <PadControls
        currentKey="C"
        padKeyMode="match"
        customPadKey="G"
        onChangePadKeyMode={onChangePadKeyMode}
        onSelectCustomPadKey={onSelectCustomPadKey}
        onTogglePad={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Change pad key' }))
    expect(screen.getByRole('dialog', { name: 'Pad key settings' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Custom pad key' })).toBeNull()

    await user.click(screen.getByRole('tab', { name: 'Custom' }))
    expect(onChangePadKeyMode).toHaveBeenCalledWith('custom')

    rerender(
      <PadControls
        currentKey="C"
        padKeyMode="custom"
        customPadKey="G"
        onChangePadKeyMode={onChangePadKeyMode}
        onSelectCustomPadKey={onSelectCustomPadKey}
        onTogglePad={vi.fn()}
      />,
    )

    const group = screen.getByRole('group', { name: 'Custom pad key' })
    expect(group.querySelectorAll('button')).toHaveLength(PAD_KEYS.length)
    expect(screen.getByRole('button', { name: 'G' }).getAttribute('aria-pressed')).toBe('true')

    await user.click(screen.getByRole('button', { name: 'D' }))
    expect(onSelectCustomPadKey).toHaveBeenCalledWith('D')
  })
})
