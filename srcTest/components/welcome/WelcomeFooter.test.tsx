// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import WelcomeFooter from '../../../src/components/welcome/WelcomeFooter'

afterEach(cleanup)

describe('WelcomeFooter', () => {
  it('shows the site name, links and the analytics note', () => {
    render(
      <MemoryRouter>
        <WelcomeFooter />
      </MemoryRouter>,
    )

    expect(screen.getByText('Sets & Sheets · setsandsheets.com')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Footer' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy')
    expect(screen.getByRole('link', { name: 'How it works' }).getAttribute('href')).toBe('#journey')
    expect(screen.getByRole('link', { name: 'Open the app' }).getAttribute('href')).toBe('/')
    expect(
      screen.getByText(
        /We use Google Analytics to understand how this site is used. You can turn it off./,
      ),
    ).toBeTruthy()
  })
})
