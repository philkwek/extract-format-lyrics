// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import SongHeader from '../../src/components/SongHeader'
import { welcomeDemoSong } from '../../src/lib/welcomeDemoSong'

afterEach(cleanup)

describe('SongHeader', () => {
  it('keeps the original key clearly apart from its label', () => {
    render(<SongHeader song={{ ...welcomeDemoSong, originalKey: 'B' }} />)

    const key = screen.getByText('B')
    expect(key.parentElement?.textContent).toBe('Original key B')
    // A plain space is under 3px at this size, so the key needs its own margin.
    expect(key.classList.contains('ml-1')).toBe(true)
  })
})
