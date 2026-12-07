/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

function blockAfter(source: string, marker: string) {
  const start = source.indexOf(marker)
  if (start === -1) throw new Error(`missing ${marker}`)
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1
    if (source[i] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(open + 1, i)
    }
  }
  throw new Error(`unclosed ${marker}`)
}

function rule(block: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`no ${selector} rule in the print block`)
  return match[1]
}

describe('print styles', () => {
  it('keeps the printed page stack in block flow', () => {
    // WebKit moves page content when a printed stack is a flex column.
    expect(rule(blockAfter(css, '@media print'), '.print-document')).toMatch(
      /\bdisplay:\s*block/,
    )
  })

  it('breaks after every page but the last', () => {
    const print = blockAfter(css, '@media print')
    const page = rule(print, '.print-page')
    expect(page).toMatch(/break-after:\s*page/)
    expect(page).toMatch(/page-break-after:\s*always/)
    expect(print).toMatch(/\.print-page:last-child\s*\{[^}]*break-after:\s*auto/)
  })
})
