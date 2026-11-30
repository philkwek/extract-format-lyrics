// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import Faq from '../../../src/components/welcome/Faq'
import { faqItems } from '../../../src/lib/welcomeContent'

afterEach(cleanup)

describe('Faq', () => {
  it('renders every question, with the first answer open', () => {
    render(<Faq />)

    expect(screen.getByRole('heading', { name: "What it can and can't do" })).toBeTruthy()
    expect(document.querySelector('section#questions')).toBeTruthy()

    const rows = Array.from(document.querySelectorAll('details'))
    expect(rows).toHaveLength(5)
    expect(rows[0].open).toBe(true)
    expect(rows.slice(1).every((row) => !row.open)).toBe(true)

    for (const item of faqItems) {
      expect(screen.getByText(item.question)).toBeTruthy()
    }
  })
})
