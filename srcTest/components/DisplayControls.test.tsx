// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import DisplayControls from '../../src/components/DisplayControls'
import type { SongDisplayPrefs } from '../../src/lib/songPrefs'

afterEach(() => {
  cleanup()
})

const defaultPrefs: SongDisplayPrefs = {
  columns: 2,
  fontSizePx: 14,
  darkMode: false,
  simplified: false,
}

describe('DisplayControls — Play Ambient Pad button', () => {
  it('renders Play Ambient Pad button after the Simplify button', () => {
    const onTogglePad = vi.fn()
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        canSimplify={true}
        currentKey="G"
        isPadPlaying={false}
        onTogglePad={onTogglePad}
      />,
    )

    const padButton = screen.getByRole('button', { name: 'Play ambient pad' })
    const simplifyButton = screen.getByRole('button', { name: 'Simplify' })

    expect(padButton).toBeTruthy()
    expect(simplifyButton).toBeTruthy()

    // Ensure Play Ambient Pad appears after Simplify in DOM order
    const position = simplifyButton.compareDocumentPosition(padButton)
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(padButton)
    expect(onTogglePad).toHaveBeenCalledTimes(1)
  })

  it('displays Playing Pad (<Key>) and aria-pressed=true when pad is playing', () => {
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        canSimplify={true}
        currentKey="Eb"
        isPadPlaying={true}
        onTogglePad={vi.fn()}
      />,
    )

    const padButton = screen.getByRole('button', { name: 'Pads playing (Eb)' })
    expect(padButton.getAttribute('aria-pressed')).toBe('true')
  })

  it('shows both enharmonic spellings and resets an enharmonic selection at zero offset', () => {
    const onResetKey = vi.fn()
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        originalKey="F#"
        currentKey="Gb"
        onSelectKey={vi.fn()}
        onResetKey={onResetKey}
        padKeyMode="match"
        isPadPlaying={true}
        onTogglePad={vi.fn()}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Transpose song' })
    expect(trigger.textContent).toContain('Gb')
    fireEvent.click(trigger)
    const labels = screen.getAllByRole('option').map((option) => option.textContent?.trim())

    expect(labels).toContain('F# (Orig)')
    expect(labels).toContain('Gb (0)')
    expect(labels).not.toContain('Gb (Orig)')
    expect(labels).toContain('C# (−5)')
    expect(labels).toContain('Db (−5)')

    const resetButton = screen.getByRole('button', { name: 'Reset to original key (F#)' })
    fireEvent.click(resetButton)
    expect(onResetKey).toHaveBeenCalledTimes(1)

    const padButton = screen.getByRole('button', { name: 'Pads playing (Gb)' })
    expect(padButton.getAttribute('aria-pressed')).toBe('true')
  })

  it('keeps Pads Key popover closed by default and opens it via Pad key settings button', () => {
    const onChangePadKeyMode = vi.fn()
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        currentKey="G"
        padKeyMode="match"
        customPadKey="A"
        onChangePadKeyMode={onChangePadKeyMode}
        onSelectCustomPadKey={vi.fn()}
        onTogglePad={vi.fn()}
      />,
    )

    expect(screen.queryByRole('tablist', { name: 'Pads Key' })).toBeNull()
    const settingsBtn = screen.getByRole('button', { name: 'Change pad key' })
    expect(settingsBtn.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(settingsBtn)
    expect(settingsBtn.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('tablist', { name: 'Pads Key' })).toBeTruthy()
    const tablist = screen.getByRole('tablist', { name: 'Pads Key' })
    expect(tablist.classList.contains('ui-segmented--full')).toBe(true)
    expect(tablist.querySelector('.ui-segmented__thumb')).toBeTruthy()
    const matchTab = screen.getByRole('tab', { name: 'Match Key' })
    const customTab = screen.getByRole('tab', { name: 'Custom' })
    expect(matchTab.getAttribute('aria-selected')).toBe('true')
    expect(customTab.getAttribute('aria-selected')).toBe('false')
    expect(screen.queryByLabelText('Custom pad key')).toBeNull()

    fireEvent.click(customTab)
    expect(onChangePadKeyMode).toHaveBeenCalledWith('custom')
  })

  it('shows custom key dropdown in the popover when Custom Key is selected and uses custom key for pad playback label', () => {
    const onSelectCustomPadKey = vi.fn()
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        currentKey="G"
        padKeyMode="custom"
        customPadKey="A"
        isPadPlaying={true}
        onChangePadKeyMode={vi.fn()}
        onSelectCustomPadKey={onSelectCustomPadKey}
        onTogglePad={vi.fn()}
      />,
    )

    // Ensure Playing Pad button shows the custom key (A) rather than the song key (G)
    expect(screen.getByRole('button', { name: 'Pads playing (A)' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Change pad key' }))
    const customTab = screen.getByRole('tab', { name: 'Custom' })
    const keyGroup = screen.getByRole('group', { name: 'Custom pad key' })
    expect(within(keyGroup).getByRole('button', { name: 'A' }).getAttribute('aria-pressed')).toBe(
      'true',
    )

    const position = customTab.compareDocumentPosition(keyGroup)
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(within(keyGroup).getByRole('button', { name: 'Bb' }))
    expect(onSelectCustomPadKey).toHaveBeenCalledWith('Bb')
  })

  it('defaults the Custom Key dropdown to the current song key when switching from Match Song Key', () => {
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        currentKey="D"
        padKeyMode="custom"
        onChangePadKeyMode={vi.fn()}
        onSelectCustomPadKey={vi.fn()}
        onTogglePad={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Change pad key' }))
    const keyGroup = screen.getByRole('group', { name: 'Custom pad key' })
    expect(within(keyGroup).getByRole('button', { name: 'D' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })
})

describe('DisplayControls — columns and fit', () => {
  it('offers four manual columns with an animated sliding thumb', () => {
    const onChangePrefs = vi.fn()
    render(<DisplayControls prefs={defaultPrefs} onChangePrefs={onChangePrefs} />)

    const columnsGroup = screen.getByRole('group', { name: 'Columns' })
    expect(columnsGroup.querySelector('.ui-segmented__thumb')).toBeTruthy()

    const fourthColumn = screen.getByRole('button', { name: '4' })
    expect(fourthColumn.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(fourthColumn)
    expect(onChangePrefs).toHaveBeenCalledWith(expect.objectContaining({ columns: 4 }))
  })

  it('marks the manual column active and leaves Fit screen available', () => {
    const onChangePrefs = vi.fn()
    const onToggleFit = vi.fn()
    render(
      <DisplayControls
        prefs={{ ...defaultPrefs, columns: 3 }}
        onChangePrefs={onChangePrefs}
        variant="fullscreen"
        fitActive={false}
        fitLayout={{ columns: 3, fontSizePx: 14, fitsOnScreen: true }}
        onToggleFit={onToggleFit}
      />,
    )

    expect(screen.getByRole('button', { name: '3' }).getAttribute('aria-pressed')).toBe('true')
    const fitButton = screen.getByRole('button', { name: 'Fit screen' })
    expect(fitButton.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(fitButton)
    expect(onToggleFit).toHaveBeenCalledTimes(1)
  })

  it('turns Fit screen off when a manual column is selected and shows the auto caption', () => {
    const onChangePrefs = vi.fn()
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={onChangePrefs}
        variant="fullscreen"
        fitActive={true}
        fitLayout={{ columns: 4, fontSizePx: 12, fitsOnScreen: true }}
        onToggleFit={vi.fn()}
      />,
    )

    const fitButton = screen.getByRole('button', { name: 'Fit screen' })
    expect(fitButton.getAttribute('aria-pressed')).toBe('true')
    expect(fitButton.className).toContain('ui-button--pressed')
    expect(fitButton.className).not.toContain('ui-button--primary')
    expect(screen.getByText('Fits the screen · 4 columns · text size 12')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(onChangePrefs).toHaveBeenCalledWith(
      expect.objectContaining({ columns: 2, fitToScreen: false }),
    )
  })

  it('turns automatic line wrapping off and Fit off when active', () => {
    const onChangePrefs = vi.fn()
    render(
      <DisplayControls
        prefs={{ ...defaultPrefs, wrapLines: true }}
        onChangePrefs={onChangePrefs}
        variant="fullscreen"
        fitActive={true}
        fitLayout={{ columns: 2, fontSizePx: 14, fitsOnScreen: true }}
        onToggleFit={vi.fn()}
      />,
    )

    const wrapButton = screen.getByRole('button', { name: 'Wrapped' })
    expect(wrapButton.getAttribute('aria-pressed')).toBe('true')
    expect(wrapButton.className).toContain('ui-button--pressed')
    expect(wrapButton.className).not.toContain('ui-button--primary')

    fireEvent.click(wrapButton)
    expect(onChangePrefs).toHaveBeenCalledWith(
      expect.objectContaining({ wrapLines: false, fitToScreen: false }),
    )
  })

  it('turns automatic line wrapping on from the unwrapped state', () => {
    const onChangePrefs = vi.fn()
    render(
      <DisplayControls
        prefs={{ ...defaultPrefs, wrapLines: false }}
        onChangePrefs={onChangePrefs}
        variant="fullscreen"
      />,
    )

    const wrapButton = screen.getByRole('button', { name: 'Wrap' })
    expect(wrapButton.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(wrapButton)
    expect(onChangePrefs).toHaveBeenCalledWith(expect.objectContaining({ wrapLines: true }))
  })

  it('uses the fitted font size for manual size changes and turns Fit screen off', () => {
    const onChangePrefs = vi.fn()
    render(
      <DisplayControls
        prefs={{ ...defaultPrefs, fontSizePx: 16 }}
        onChangePrefs={onChangePrefs}
        variant="fullscreen"
        fitActive={true}
        fitLayout={{ columns: 3, fontSizePx: 12, fitsOnScreen: true }}
        onToggleFit={vi.fn()}
      />,
    )

    expect(screen.getByText('12')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Increase song font size' }))
    expect(onChangePrefs).toHaveBeenCalledWith(
      expect.objectContaining({ fontSizePx: 13, fitToScreen: false }),
    )
  })

  it('hides normal-mode editing controls in full screen', () => {
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        variant="fullscreen"
        canSimplify={true}
        onToggleEditChords={vi.fn()}
        onRestoreOriginal={vi.fn()}
        fitActive={true}
        fitLayout={{ columns: 2, fontSizePx: 14, fitsOnScreen: true }}
        onToggleFit={vi.fn()}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Simplify' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit chords' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
  })

  it('can render only the view controls without pad or status content', () => {
    render(
      <DisplayControls
        prefs={defaultPrefs}
        onChangePrefs={vi.fn()}
        variant="fullscreen"
        showPads={false}
        showStatus={false}
        currentKey="G"
        isPadPlaying={false}
        onTogglePad={vi.fn()}
        fitActive={true}
        fitLayout={{ columns: 2, fontSizePx: 14, fitsOnScreen: true }}
        onToggleFit={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'Fit screen' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /ambient pad/i })).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
