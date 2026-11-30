// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import SourcesBand from '../../../src/components/welcome/SourcesBand'
import { sourcesBand } from '../../../src/lib/welcomeContent'

afterEach(cleanup)

describe('SourcesBand', () => {
  it('names the supported chord sites', () => {
    render(<SourcesBand />)

    expect(screen.getByRole('region', { name: 'Supported chord sites' })).toBeTruthy()
    expect(screen.getByText(sourcesBand.label)).toBeTruthy()
    for (const site of sourcesBand.sites) {
      expect(screen.getByText(site)).toBeTruthy()
    }
  })
})
