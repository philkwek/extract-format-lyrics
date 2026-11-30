// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import PrivacyPage from '../../src/pages/PrivacyPage'
import * as analytics from '../../src/lib/analytics'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('PrivacyPage', () => {
  it('toggles Usage tracking Switch and calls setTrackingEnabled', async () => {
    const user = userEvent.setup()
    vi.spyOn(analytics, 'trackingEnabled').mockReturnValue(true)
    const setSpy = vi.spyOn(analytics, 'setTrackingEnabled').mockImplementation(() => {})

    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    )

    const toggle = screen.getByRole('switch', { name: 'Usage tracking' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Usage tracking is on for this browser.')

    await user.click(toggle)
    expect(setSpy).toHaveBeenCalledWith(false)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('status').textContent).toBe('Usage tracking is off for this browser.')
  })
})
