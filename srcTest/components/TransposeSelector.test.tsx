// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TransposeSelector from '../../src/components/TransposeSelector'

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

describe('TransposeSelector', () => {
  it('opens the popover, selects a key, and resets to original', async () => {
    const user = userEvent.setup()
    const onSelectKey = vi.fn()
    const onReset = vi.fn()

    const { rerender } = render(
      <TransposeSelector
        originalKey="C"
        currentKey="C"
        onSelectKey={onSelectKey}
        onReset={onReset}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Transpose song' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: /Reset to original key/ })).toBeNull()

    await user.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('listbox', { name: 'Transpose song' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'C (Orig)' }).getAttribute('aria-selected')).toBe(
      'true',
    )

    await user.click(screen.getByRole('option', { name: 'D (+2)' }))
    expect(onSelectKey).toHaveBeenCalledWith('D')
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).toBeNull()
    })

    rerender(
      <TransposeSelector
        originalKey="C"
        currentKey="D"
        onSelectKey={onSelectKey}
        onReset={onReset}
      />,
    )

    const resetButton = screen.getByRole('button', { name: 'Reset to original key (C)' })
    await user.click(resetButton)
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('closes on Escape and outside click', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <button type="button">Outside</button>
        <TransposeSelector
          originalKey="G"
          currentKey="G"
          onSelectKey={vi.fn()}
          onReset={vi.fn()}
        />
      </div>,
    )

    const trigger = screen.getByRole('button', { name: 'Transpose song' })
    await user.click(trigger)
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).toBeNull()
    })

    await user.click(trigger)
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Outside' }))
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).toBeNull()
    })
  })
})
