// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import WelcomePage from '../../src/pages/WelcomePage'
import { hasSeenWelcome } from '../../src/lib/welcomeSeen'

vi.mock('../../src/components/welcome/WelcomeHero', () => ({
  default: () => <div>Welcome Hero</div>,
}))
vi.mock('../../src/components/welcome/SourcesBand', () => ({
  default: () => null,
}))
vi.mock('../../src/components/welcome/Journey', () => ({
  default: () => null,
}))
vi.mock('../../src/components/welcome/PadStep', () => ({
  default: () => null,
}))
vi.mock('../../src/components/welcome/Faq', () => ({
  default: () => null,
}))
vi.mock('../../src/components/welcome/Closing', () => ({
  default: () => null,
}))
vi.mock('../../src/components/welcome/WelcomeFooter', () => ({
  default: () => null,
}))
vi.mock('../../src/components/welcome/WelcomePadContext', () => ({
  WelcomePadProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('WelcomePage', () => {
  it('marks welcome as seen when mounted', () => {
    expect(hasSeenWelcome()).toBe(false)

    render(
      <MemoryRouter>
        <WelcomePage />
      </MemoryRouter>,
    )

    expect(hasSeenWelcome()).toBe(true)
  })
})
