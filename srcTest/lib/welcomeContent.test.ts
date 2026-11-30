/// <reference types="node" />
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { faqItems, shareOptions, steps, welcomeClips } from '../../src/lib/welcomeContent'

const clipDir = path.join(process.cwd(), 'public', 'welcome')
const themes = ['light', 'dark'] as const
const extensions = ['mp4', 'webm', 'webp'] as const

describe('welcome content', () => {
  it('has a file for every clip in both themes', () => {
    expect(welcomeClips).toHaveLength(10)

    const missing: string[] = []
    for (const clip of welcomeClips) {
      for (const theme of themes) {
        for (const extension of extensions) {
          const file = `${clip.base}-${theme}.${extension}`
          if (!existsSync(path.join(clipDir, file))) missing.push(file)
        }
      }
    }

    expect(missing).toEqual([])
  })

  it('points every step clip at a file in the manifest', () => {
    const bases = new Set(welcomeClips.map((clip) => clip.base))
    expect(steps).toHaveLength(8)

    for (const step of steps) {
      if (step.clip) expect(bases.has(step.clip)).toBe(true)
    }
  })

  it('has four share options, each with a clip in the manifest', () => {
    const bases = new Set(welcomeClips.map((clip) => clip.base))
    const shareStep = steps.find((step) => step.id === 'share')

    expect(shareOptions).toHaveLength(4)
    expect(shareStep?.options).toBe(shareOptions)
    for (const option of shareOptions) expect(bases.has(option.clip)).toBe(true)
  })

  it('has five questions', () => {
    expect(faqItems).toHaveLength(5)
  })
})
