import type { Line, Section, Song } from '../types/song'

function lyric(text: string, chords: Array<[number, string]>): Line {
  return {
    kind: 'lyric',
    text,
    chords: chords.map(([pos, chord]) => ({ pos, chord })),
  }
}

const verseLines: Line[] = [
  lyric('Lorem ipsum dolor sit amet,', [
    [0, 'G'],
    [22, 'C2'],
  ]),
  lyric('sed do eiusmod tempor.', [
    [0, 'Em7'],
    [15, 'Dsus'],
  ]),
  lyric('ut labore et dolore magna', [
    [0, 'G/B'],
    [13, 'C'],
  ]),
  lyric('aliqua ut enim ad minim.', [
    [0, 'Em'],
    [7, 'D'],
    [15, 'G'],
  ]),
]

const chorusLines: Line[] = [
  lyric('Duis aute irure dolor,', [
    [0, 'C2'],
    [10, 'G/B'],
  ]),
  lyric('in reprehenderit in voluptate.', [
    [0, 'D'],
    [17, 'Em'],
  ]),
]

const simplifiedVerseLines: Line[] = [
  lyric('Lorem ipsum dolor sit amet,', [
    [0, 'G'],
    [22, 'C'],
  ]),
  lyric('sed do eiusmod tempor.', [
    [0, 'Em'],
    [15, 'D'],
  ]),
  lyric('ut labore et dolore magna', [
    [0, 'G'],
    [13, 'C'],
  ]),
  lyric('aliqua ut enim ad minim.', [
    [0, 'Em'],
    [7, 'D'],
    [15, 'G'],
  ]),
]

const simplifiedChorusLines: Line[] = [
  lyric('Duis aute irure dolor,', [
    [0, 'C'],
    [10, 'G'],
  ]),
  lyric('in reprehenderit in voluptate.', [
    [0, 'D'],
    [17, 'Em'],
  ]),
]

const sections: Section[] = [
  { type: 'Verse', label: 'Verse 1', lines: verseLines },
  { type: 'Chorus', label: 'Chorus', lines: chorusLines },
]

const simplifiedSections: Section[] = [
  { type: 'Verse', label: 'Verse 1', lines: simplifiedVerseLines },
  { type: 'Chorus', label: 'Chorus', lines: simplifiedChorusLines },
]

export const welcomeDemoSong: Song = {
  id: 'welcome-demo-lorem-ipsum',
  title: 'Lorem Ipsum',
  artist: 'Dolor Sit Amet',
  sourceUrl: 'https://www.ultimate-guitar.com',
  sourceSite: 'ultimate-guitar',
  originalKey: 'G',
  sections,
  flow: [0, 1],
  simplifiedSections,
  simplifiedFlow: [0, 1],
  simplifiedSource: 'official',
}
