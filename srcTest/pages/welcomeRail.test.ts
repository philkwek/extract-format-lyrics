import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(path.join(process.cwd(), 'src/pages/welcome/welcome.css'), 'utf8')
const dark = css.slice(css.indexOf(':where(.dark) .welcome {'), css.indexOf('/* The sticky'))

function value(block: string, name: string) {
  return block.match(new RegExp(`--welcome-${name}:\\s*([^;]+);`))?.[1]
}

describe('welcome chapter rail dots', () => {
  it.each(['ch1', 'ch2', 'ch3'])('%s dot uses its card highlight colour in dark mode', (ch) => {
    expect(value(dark, `${ch}-dot`)).toBe(value(dark, `${ch}-num`))
  })

  it('draws each dot from the chapter variables', () => {
    for (const n of [1, 2, 3]) {
      expect(css).toContain(`.welcome-rail-dot--${n} {\n  background: var(--welcome-ch${n}-dot);`)
    }
  })
})
