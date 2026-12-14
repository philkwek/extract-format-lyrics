// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ListboxSelect } from '../../../src/components/ui/index'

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

type Fruit = 'apple' | 'pear' | 'plum'

const options: Array<{ value: Fruit; label: string }> = [
  { value: 'apple', label: 'Apple' },
  { value: 'pear', label: 'Pear' },
  { value: 'plum', label: 'Plum' },
]

function Harness({ onSelect }: { onSelect?: (value: Fruit) => void } = {}) {
  const [value, setValue] = useState<Fruit>('pear')
  return (
    <div>
      <button type="button">Outside</button>
      <ListboxSelect
        ariaLabel="Choose fruit"
        prefix="Fruit"
        display={options.find((option) => option.value === value)?.label}
        value={value}
        options={options}
        onChange={(next) => {
          setValue(next)
          onSelect?.(next)
        }}
      />
    </div>
  )
}

function AfterHarness() {
  const [value, setValue] = useState<Fruit>('plum')
  return (
    <ListboxSelect
      ariaLabel="Choose fruit"
      prefix="Fruit"
      display={value}
      value={value}
      options={options}
      onChange={setValue}
      after={(close) => (
        <button type="button" onClick={close}>
          Reset
        </button>
      )}
    />
  )
}

describe('ListboxSelect', () => {
  it('opens the listbox on click and marks the current option', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const trigger = screen.getByRole('button', { name: 'Choose fruit' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('listbox')).toBeNull()

    await user.click(trigger)

    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('listbox', { name: 'Choose fruit' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Pear' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('option', { name: 'Apple' }).getAttribute('aria-selected')).toBe(
      'false',
    )
  })

  it('selects with a click and closes', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Harness onSelect={onSelect} />)

    const trigger = screen.getByRole('button', { name: 'Choose fruit' })
    await user.click(trigger)
    await user.click(screen.getByRole('option', { name: 'Plum' }))

    expect(onSelect).toHaveBeenCalledWith('plum')
    expect(trigger.textContent).toContain('Plum')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  })

  it('moves with ArrowDown and selects with Enter', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Harness onSelect={onSelect} />)

    const trigger = screen.getByRole('button', { name: 'Choose fruit' })
    await user.click(trigger)
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Pear' }))
    })

    await user.keyboard('{ArrowDown}{Enter}')

    expect(onSelect).toHaveBeenCalledWith('plum')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Choose fruit' })

    await user.click(trigger)
    expect(screen.getByRole('listbox')).toBeTruthy()
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Pear' }))
    })

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it('closes when clicking outside', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Choose fruit' }))
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Outside' }))

    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  })

  it('lets the after slot close the list', async () => {
    const user = userEvent.setup()
    render(<AfterHarness />)

    await user.click(screen.getByRole('button', { name: 'Choose fruit' }))
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  })
})
