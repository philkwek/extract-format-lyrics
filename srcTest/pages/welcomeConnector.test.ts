/// <reference types="node" />
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(path.join(process.cwd(), 'src/pages/welcome/welcome.css'), 'utf8')

function rule(selector: string): string {
  const match = css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`Missing rule ${selector}`)
  return match[1]
}

describe('chapter connector', () => {
  it('stops the straight line where the curve begins, so it never runs past the bend', () => {
    const radius = 'var(--welcome-connector-radius)'
    const arc = rule('.welcome-connector__arc')
    const turn = rule('.welcome-connector__turn')

    expect(arc).toContain(`left: calc(12% + ${radius})`)
    expect(arc).toContain(`border-bottom-right-radius: ${radius}`)
    expect(turn).toContain('left: 12%')
    expect(turn).toContain(`width: ${radius}`)
    expect(turn).toContain(`border-top-left-radius: ${radius}`)
  })
})
