// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Journey from '../../../src/components/welcome/Journey'
import { steps, welcomeClips } from '../../../src/lib/welcomeContent'

vi.mock('../../../src/components/welcome/StepVideo', () => ({
  StepVideo: ({ base, label }: { base: string; label: string }) => (
    <div data-base={base} data-label={label} />
  ),
}))

afterEach(cleanup)

describe('Journey', () => {
  const padStepCopy = steps.find((step) => step.id === 'pad')

  function renderJourney() {
    if (!padStepCopy) throw new Error('Missing pad step copy')
    render(
      <Journey
        padStep={
          <div>
            <h4>{padStepCopy.title}</h4>
            <p>Pad step body</p>
          </div>
        }
      />,
    )
    return padStepCopy
  }

  it('renders the three chapters, all seven steps and the rail', () => {
    const padCopy = renderJourney()

    for (const id of ['ch-1', 'ch-2', 'ch-3']) {
      expect(document.querySelector(`#${id}`)).toBeTruthy()
    }

    for (const step of steps) {
      expect(screen.getByRole('heading', { name: step.title, level: 4 })).toBeTruthy()
    }
    expect(screen.getByRole('heading', { name: padCopy.title, level: 4 })).toBeTruthy()

    const rail = screen.getByRole('navigation', { name: 'Chapters' })
    const links = within(rail).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#ch-1',
      '#ch-2',
      '#ch-3',
      '#questions',
    ])
    expect(within(rail).getByRole('link', { name: '1 · Prepare' })).toBeTruthy()
    expect(within(rail).getByRole('link', { name: '2 · Share' })).toBeTruthy()
    expect(within(rail).getByRole('link', { name: '3 · Play' })).toBeTruthy()
    expect(within(rail).getByRole('link', { name: 'Questions' })).toBeTruthy()
  })

  it('puts the pad step before Step 7 inside chapter 3', () => {
    renderJourney()

    const chapter3 = document.getElementById('ch-3')
    expect(chapter3).toBeTruthy()
    if (!chapter3) throw new Error('Missing chapter 3')

    const padNode = within(chapter3).getByText('Pad step body')
    const step7 = within(chapter3).getByRole('heading', { name: 'Go full screen', level: 4 })

    expect(padNode.compareDocumentPosition(step7) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('uses only clips that exist in welcomeClips', () => {
    renderJourney()

    const clips = new Set(welcomeClips.map((clip) => clip.base))
    const bases = Array.from(document.querySelectorAll('[data-base]')).map((node) =>
      node.getAttribute('data-base'),
    )

    expect(bases.length).toBeGreaterThan(0)
    for (const base of bases) {
      expect(clips.has(base as (typeof welcomeClips)[number]['base'])).toBe(true)
    }
  })

  it('runs step clips edge to edge on phones: no card padding until md, corners clipped', () => {
    renderJourney()

    const card = screen
      .getByRole('heading', { name: 'Pick your songs' })
      .closest('div.rounded-\\[20px\\]')
    expect(card).toBeTruthy()
    const classes = (card as HTMLElement).className.split(/\s+/)
    expect(classes).toContain('overflow-hidden')
    expect(classes.filter((name) => /^p[xy]?-\d/.test(name))).toEqual([])
    expect(classes).toContain('md:p-5')
  })
})
