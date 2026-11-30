// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Closing from '../../../src/components/welcome/Closing'

afterEach(cleanup)

describe('Closing', () => {
  it('links both calls to action to the app', () => {
    render(
      <MemoryRouter>
        <Closing />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: 'Open the site and make your first set.' }),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open the site' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'Install as a web app' }).getAttribute('href')).toBe(
      '/',
    )
  })

  it('sizes the main button so it is tall enough to tap', () => {
    render(
      <MemoryRouter>
        <Closing />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Open the site' }).className).toContain('ui-button--md')
  })
})
