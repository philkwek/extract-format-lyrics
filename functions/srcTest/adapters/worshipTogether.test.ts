import { describe, it, expect } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { worshipTogetherAdapter } from '../../src/adapters/worshipTogether.js'
import { normalizeSongText } from '../../src/normalizer.js'

describe('worshipTogetherAdapter', () => {
  it('matches worshiptogether URLs', () => {
    expect(
      worshipTogetherAdapter.matches(
        'https://www.worshiptogether.com/songs/holy-forever-chris-tomlin/',
      ),
    ).toBe(true)
    expect(worshipTogetherAdapter.matches('https://pnwchords.com/song')).toBe(false)
  })

  it('extracts metadata, chords, and lyrics from fixture', () => {
    const fixturePath = path.join(__dirname, '__fixtures__', 'worshiptogether.html')
    const html = fs.readFileSync(fixturePath, 'utf-8')

    const raw = worshipTogetherAdapter.extract(
      html,
      'https://www.worshiptogether.com/songs/holy-forever-chris-tomlin/',
    )
    expect(raw.title).toBe('Holy Forever')
    expect(raw.artist).toBe('Chris Tomlin')
    expect(raw.originalKey).toBe('Db')
    expect(raw.content).toContain('thousand generations')

    const sections = normalizeSongText(raw.content)
    expect(sections.length).toBeGreaterThanOrEqual(2) // Intro, Verse 1
    expect(sections[0].type).toBe('Intro')
    expect(sections[1].type).toBe('Verse')
  })

  it('keeps neighbouring chords apart', () => {
    const segment = (chord: string, lyric: string) =>
      `<div class="chord-pro-segment"><div class="chord-pro-note">${chord}</div><div class="chord-pro-lyric">${lyric}</div></div>`
    const html = `<h1>Demo</h1><div class="chord-pro-disp"><div class="chord-pro-line">${segment('G', '')}${segment('C', '')}${segment('Gsus4', 'a')}${segment('D', 'lone')}</div></div>`
    const [section] = normalizeSongText(worshipTogetherAdapter.extract(html, '').content)
    expect(section.lines[0]).toMatchObject({
      chords: [{ chord: 'G' }, { chord: 'C' }, { chord: 'Gsus4' }, { chord: 'D' }],
    })
  })
})
