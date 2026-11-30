// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ShareStep from '../../../src/components/welcome/ShareStep'
import { shareOptions, welcomeClips } from '../../../src/lib/welcomeContent'

vi.mock('../../../src/components/welcome/StepVideo', () => ({
  StepVideo: ({ base, label }: { base: string; label: string }) => (
    <div data-base={base} data-label={label} />
  ),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function paragraphText(option: (typeof shareOptions)[number]) {
  return option.paragraphs[0].map((part) => part.text).join('')
}

function findParagraph(text: string) {
  return Array.from(document.querySelectorAll('p')).find(
    (paragraph) => paragraph.textContent === text,
  )
}

describe('ShareStep', () => {
  it('starts on Share lyrics only', () => {
    render(<ShareStep />)

    const group = screen.getByRole('group', { name: 'How to share' })
    const buttons = within(group).getAllByRole('button')
    expect(buttons).toHaveLength(shareOptions.length)
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true')
    expect(
      buttons.slice(1).every((button) => button.getAttribute('aria-pressed') === 'false'),
    ).toBe(true)

    expect(document.querySelector('[data-base]')?.getAttribute('data-base')).toBe(
      shareOptions[0].clip,
    )
    expect(findParagraph(paragraphText(shareOptions[0]))).toBeTruthy()
  })

  it('swaps the clip, the text and the pressed option', async () => {
    const user = userEvent.setup()
    render(<ShareStep />)

    const group = screen.getByRole('group', { name: 'How to share' })
    const clips = new Set(welcomeClips.map((clip) => clip.base))

    for (const option of shareOptions.slice(1)) {
      const previousClip = document.querySelector('[data-base]')
      await user.click(within(group).getByRole('button', { name: option.label }))

      const buttons = within(group).getAllByRole('button')
      const pressed = buttons.filter((button) => button.getAttribute('aria-pressed') === 'true')
      expect(pressed).toHaveLength(1)
      expect(pressed[0].textContent).toBe(option.label)

      expect(clips.has(option.clip)).toBe(true)
      const clipNode = document.querySelector('[data-base]')
      expect(clipNode?.getAttribute('data-base')).toBe(option.clip)
      expect(clipNode).not.toBe(previousClip)
      expect(document.querySelectorAll('[data-base]')).toHaveLength(1)
      expect(findParagraph(paragraphText(option))).toBeTruthy()
    }

    expect(shareOptions[1].clip).toBe('welcome-step-5-present')
  })

  it('does not scroll the page when an option is pressed', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.fn()
    const scrollTo = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    })
    vi.stubGlobal('scrollTo', scrollTo)

    render(<ShareStep />)
    const group = screen.getByRole('group', { name: 'How to share' })

    for (const option of shareOptions) {
      await user.click(within(group).getByRole('button', { name: option.label }))
    }

    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
