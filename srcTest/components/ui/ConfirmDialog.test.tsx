// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog } from '../../../src/components/ui/index'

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

describe('ConfirmDialog', () => {
  it('renders title and description and fires onConfirm', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onClose = vi.fn()

    render(
      <ConfirmDialog
        open
        title="Clear cache?"
        description="Removes saved songs from this device."
        confirmLabel="Clear cache"
        destructive
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    )

    expect(screen.getByRole('dialog', { name: 'Clear cache?' })).toBeTruthy()
    expect(screen.getByText('Removes saved songs from this device.')).toBeTruthy()

    const confirmButton = screen.getByRole('button', { name: 'Clear cache' })
    expect(confirmButton.className).toContain('ui-button--danger-solid')
    await user.click(confirmButton)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('fires onClose when Close button or Escape is pressed', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onClose = vi.fn()

    render(
      <ConfirmDialog
        open
        title="Restore original?"
        description="Replaces your edits."
        confirmLabel="Restore original"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    )

    // Footer Close button (also header X button has aria-label="Close"; click the footer button)
    const closeButtons = screen.getAllByRole('button', { name: 'Close' })
    await user.click(closeButtons[closeButtons.length - 1])
    expect(onClose).toHaveBeenCalledTimes(1)

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
