// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import WelcomeFooter from '../../../src/components/welcome/WelcomeFooter'

afterEach(cleanup)

describe('WelcomeFooter', () => {
  it('shows the site name and the centred privacy note, with no footer links', () => {
    render(
      <MemoryRouter>
        <WelcomeFooter />
      </MemoryRouter>,
    )

    expect(screen.getByText('Sets & Sheets · setsandsheets.com')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Footer' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'How it works' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Open the/ })).toBeNull()
    const privacy = screen.getByRole('link', { name: 'Privacy and usage tracking' })
    expect(privacy.getAttribute('href')).toBe('/privacy')
    expect(privacy.parentElement?.className).toContain('text-center')
    expect(
      screen.getByText(
        /We use Google Analytics to understand how this site is used. You can turn it off./,
      ),
    ).toBeTruthy()
  })
})
