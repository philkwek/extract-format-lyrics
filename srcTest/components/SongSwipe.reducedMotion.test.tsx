// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import SongSwipe from '../../src/components/SongSwipe'

vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => true,
}))

afterEach(cleanup)

describe('SongSwipe with reduced motion', () => {
  it('still changes the song when a touch lands mid-fade', () => {
    const onNext = vi.fn()
    render(
      <SongSwipe
        contentKey={0}
        enabled
        canPrev={false}
        canNext
        prevTitle=""
        nextTitle="Lantern Song"
        onPrev={vi.fn()}
        onNext={onNext}
      >
        <p>Sheet body</p>
      </SongSwipe>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Next song: Lantern Song' }))
    const event = new MouseEvent('pointerdown', { bubbles: true })
    Object.defineProperties(event, {
      pointerType: { value: 'touch' },
      pointerId: { value: 1 },
      isPrimary: { value: true },
    })
    fireEvent(screen.getByText('Sheet body'), event)

    expect(onNext).toHaveBeenCalledTimes(1)
  })
})
