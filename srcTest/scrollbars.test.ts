/// <reference types="node" />
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The tab strips' scrollbar class and its usage live in different files. A missing
// definition is exactly the bug this guards: the browser then draws its default bar.
const read = (file: string) => readFileSync(path.join(process.cwd(), file), 'utf8')

const cssText = read('src/index.css')
const session = read('src/pages/SessionPage.tsx')
const lyrics = read('src/components/LyricsViewerContent.tsx')

describe('song tab scrollbar', () => {
  it('defines the class the tab strips use', () => {
    expect(cssText).toContain('.ui-scrollbar-thin::-webkit-scrollbar')
    expect(cssText).toContain('@supports not selector(::-webkit-scrollbar)')
  })

  it('uses the defined class on both horizontal tab strips', () => {
    expect(session).toContain('ui-scrollbar-thin')
    expect(lyrics).toContain('ui-scrollbar-thin')
    expect(session).not.toContain('no-scrollbar')
    expect(lyrics).not.toContain('no-scrollbar')
  })
})
