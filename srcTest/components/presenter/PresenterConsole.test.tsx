// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import PresenterConsole from '../../../src/components/presenter/PresenterConsole'
import {
  resetPresenterEditsStore,
  setPresenterEditsStoreForTesting,
  type PresenterEditsStore,
} from '../../../src/lib/presenterEdits'
import type { PresenterFeedState } from '../../../src/lib/usePresenterFeed'
import type { OutputState } from '../../../src/lib/presenterChannel'
import type { SharedLyricsPayload } from '../../../src/types/song'

vi.mock('../../../src/lib/analytics', async () => ({
  ...(await vi.importActual('../../../src/lib/analytics')),
  trackEvent: vi.fn(),
}))

const lyrics: SharedLyricsPayload = {
  v: 1,
  name: 'Sunday Morning Set',
  songs: [
    {
      entryId: 'entry-1',
      title: 'First Song',
      artist: 'Demo Artist',
      sections: [
        { label: 'Verse 1', lines: ['First line'] },
        { label: 'Chorus', lines: ['Second line'] },
      ],
    },
    {
      entryId: 'entry-2',
      title: 'Second Song',
      sections: [{ label: 'Bridge', lines: ['Third line'] }],
    },
  ],
}

const sent: unknown[] = []

class FakeBroadcastChannel {
  onmessage: ((event: MessageEvent) => void) | null = null

  public name: string

  constructor(name: string) {
    this.name = name
  }

  postMessage(data: unknown) {
    sent.push(data)
  }

  close() {}
}

function live(currentEntryId: string | null = 'entry-1'): PresenterFeedState {
  return { status: 'live', lyrics, currentEntryId }
}

function renderConsole(feed: PresenterFeedState = live()) {
  return render(<PresenterConsole id="pub-1" feed={feed} onSwitchToAuto={vi.fn()} />)
}

function lastState(): OutputState {
  const messages = sent.filter(
    (message): message is { type: 'state'; state: OutputState } =>
      typeof message === 'object' &&
      message !== null &&
      (message as { type?: string }).type === 'state',
  )
  return messages[messages.length - 1].state
}

function createMemoryEditsStore(): PresenterEditsStore {
  const map = new Map<string, unknown>()
  return {
    get: async <T,>(key: string) => map.get(key) as T | undefined,
    set: async (key: string, val: unknown) => {
      map.set(key, val)
    },
    del: async (key: string) => {
      map.delete(key)
    },
  }
}

beforeEach(() => {
  sent.length = 0
  localStorage.clear()
  sessionStorage.clear()
  setPresenterEditsStoreForTesting(createMemoryEditsStore())
  document.documentElement.classList.remove('dark')
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
})

afterEach(() => {
  cleanup()
  resetPresenterEditsStore()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PresenterConsole', () => {
  it('shows the songs and marks the host song and projected song', () => {
    renderConsole()

    expect(screen.getByText('Presenter Controls · Sunday Morning Set')).toBeTruthy()
    expect(screen.getAllByText('First Song').length).toBeGreaterThan(0)
    expect(screen.getByText('Demo Artist')).toBeTruthy()
    expect(screen.getByText('Host is here')).toBeTruthy()
    expect(screen.getAllByText('On screen').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('button', { name: /First Song/ }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('starts on the host song and blank section in sections view', () => {
    renderConsole(live('entry-2'))

    expect(lastState()).toMatchObject({
      view: 'sections',
      sectionIndex: -1,
      song: { entryId: 'entry-2' },
    })
  })

  it('starts on the first section when whole song view is saved', () => {
    localStorage.setItem('presenter.display', JSON.stringify({ lyricsView: 'whole' }))
    renderConsole(live('entry-2'))

    expect(lastState()).toMatchObject({
      view: 'whole',
      sectionIndex: 0,
      song: { entryId: 'entry-2' },
    })
  })

  it('publishes the section when a section card is clicked', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: /Chorus/ }))

    expect(lastState()).toMatchObject({
      view: 'sections',
      sectionIndex: 1,
      song: { entryId: 'entry-1' },
    })
  })

  it('moves to the next section and then the next song with the keyboard', () => {
    renderConsole()

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(lastState()).toMatchObject({ sectionIndex: 0, song: { entryId: 'entry-1' } })

    fireEvent.keyDown(window, { key: ' ' })
    expect(lastState()).toMatchObject({ sectionIndex: 1, song: { entryId: 'entry-1' } })

    fireEvent.keyDown(window, { key: ' ' })
    expect(lastState()).toMatchObject({ sectionIndex: -1, song: { entryId: 'entry-2' } })

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(lastState()).toMatchObject({ sectionIndex: 1, song: { entryId: 'entry-1' } })
  })

  it('starts a newly chosen song on the blank section in sections view only', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: /Second Song/ }))
    expect(lastState()).toMatchObject({ sectionIndex: -1, song: { entryId: 'entry-2' } })

    fireEvent.click(screen.getByRole('tab', { name: 'Whole song' }))
    fireEvent.click(screen.getByRole('button', { name: /First Song/ }))
    expect(lastState()).toMatchObject({ sectionIndex: 0, song: { entryId: 'entry-1' } })
  })

  it('asks the output window to close when switching to auto follow', () => {
    const onSwitchToAuto = vi.fn()
    render(<PresenterConsole id="pub-1" feed={live()} onSwitchToAuto={onSwitchToAuto} />)

    fireEvent.click(screen.getByRole('button', { name: 'Switch to auto follow host' }))

    expect(sent).toContainEqual({ type: 'close' })
    expect(onSwitchToAuto).toHaveBeenCalledTimes(1)
  })

  it('changes the console theme without touching the background theme', () => {
    renderConsole()
    const before = lastState()

    fireEvent.click(screen.getByRole('button', { name: /^(Light|Dark) mode|Match device/ }))

    expect(lastState()).toEqual(before)
  })

  it('shows a blank section first that sends no section to the output', () => {
    renderConsole()

    const blank = screen.getByRole('button', { name: /Blank/ })
    expect(blank.getAttribute('aria-pressed')).toBe('true')
    expect(lastState()).toMatchObject({ sectionIndex: -1, song: { entryId: 'entry-1' } })

    fireEvent.click(screen.getByRole('button', { name: /Verse 1/ }))
    expect(blank.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(blank)
    expect(blank.getAttribute('aria-pressed')).toBe('true')
    expect(lastState()).toMatchObject({ sectionIndex: -1, song: { entryId: 'entry-1' } })
  })

  it('leaves the blank section when switching to whole song', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: /Blank/ }))
    expect(lastState()).toMatchObject({ view: 'sections', sectionIndex: -1 })

    fireEvent.click(screen.getByRole('tab', { name: 'Whole song' }))

    expect(lastState()).toMatchObject({ view: 'whole', sectionIndex: 0 })
  })

  it('covers the section cards in whole song view', () => {
    renderConsole()
    expect(screen.queryByText('Displaying whole song')).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Whole song' }))

    expect(screen.getByText('Displaying whole song')).toBeTruthy()
    const cards = screen.getAllByRole('button', { name: /^(Blank|Verse 1|Chorus)/ })
    expect(cards).toHaveLength(3)
    expect(cards.every((card) => (card as HTMLButtonElement).disabled)).toBe(true)

    fireEvent.click(cards[2])
    expect(lastState()).toMatchObject({ view: 'whole', sectionIndex: 0 })
  })

  it('switches whole view and hides section positioning', () => {
    renderConsole()

    expect(screen.getByText('Section positioning')).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: 'Whole song' }))

    expect(lastState().view).toBe('whole')
    expect(screen.queryByText('Section positioning')).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Sections' }))

    expect(screen.getByText('Section positioning')).toBeTruthy()
  })

  it('shows the stopped message and keeps the last songs', () => {
    renderConsole({ status: 'stopped', lyrics, currentEntryId: 'entry-1' })

    expect(screen.getByText('The host stopped sharing these lyrics.')).toBeTruthy()
    expect(screen.getAllByText('First Song').length).toBeGreaterThan(0)
  })

  it('edits lyrics locally, projects them, survives host updates, and resets', () => {
    const view = renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    expect(screen.getByText('Editing: First Song')).toBeTruthy()
    expect(screen.queryByRole('button', { name: "Reset to host's version" })).toBeNull()

    const titleInputs = screen.getAllByLabelText('Section title') as HTMLInputElement[]
    const lyricsBoxes = screen.getAllByLabelText('Lyrics') as HTMLTextAreaElement[]

    fireEvent.change(titleInputs[0], { target: { value: 'Verse 1 (Local)' } })
    fireEvent.change(lyricsBoxes[0], { target: { value: 'Updated local line\nSecond line' } })
    expect(screen.getByText('Edited')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByText('Edited')).toBeTruthy()
    expect(lastState().song?.sections[0]).toEqual({
      label: 'Verse 1 (Local)',
      lines: ['Updated local line', 'Second line'],
    })

    const updatedHostLyrics: SharedLyricsPayload = {
      ...lyrics,
      songs: [
        {
          ...lyrics.songs[0],
          sections: [
            { label: 'Verse 1', lines: ['Host changed this'] },
            { label: 'Chorus', lines: ['Host chorus'] },
          ],
        },
        lyrics.songs[1],
      ],
    }
    view.rerender(
      <PresenterConsole
        id="pub-1"
        feed={{ status: 'live', lyrics: updatedHostLyrics, currentEntryId: 'entry-1' }}
        onSwitchToAuto={vi.fn()}
      />,
    )

    expect(lastState().song?.sections[0]).toEqual({
      label: 'Verse 1 (Local)',
      lines: ['Updated local line', 'Second line'],
    })

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: "Reset to host's version" }))

    expect(screen.queryByText('Edited')).toBeNull()
    expect(lastState().song?.sections[0]).toEqual({
      label: 'Verse 1',
      lines: ['Host changed this'],
    })
  })

  it('deletes the edit if saved identical to the host version', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.queryByText('Edited')).toBeNull()
  })

  it('disables keyboard shortcuts while editing', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.keyDown(window, { key: 'PageDown' })
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: 'PageUp' })
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(lastState()).toMatchObject({
      song: { entryId: 'entry-1' },
      sectionIndex: -1,
      blackout: false,
    })
  })

  it('prompts to save changes or continue editing when switching songs while editing', async () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    const lyricsBoxes = screen.getAllByLabelText('Lyrics') as HTMLTextAreaElement[]
    fireEvent.change(lyricsBoxes[0], { target: { value: 'Unsaved local line' } })

    fireEvent.click(screen.getByRole('button', { name: /Second Song/ }))
    expect(screen.getByText('Save changes before switching?')).toBeTruthy()
    expect(lastState().song?.entryId).toBe('entry-1')

    fireEvent.click(screen.getByRole('button', { name: 'Continue editing' }))
    await waitFor(() => {
      expect(screen.queryByText('Save changes before switching?')).toBeNull()
    })
    expect(screen.getByText('Editing: First Song')).toBeTruthy()
    expect((screen.getAllByLabelText('Lyrics')[0] as HTMLTextAreaElement).value).toBe(
      'Unsaved local line',
    )
    expect(lastState().song?.entryId).toBe('entry-1')

    fireEvent.click(screen.getByRole('button', { name: /Second Song/ }))
    const saveButtons = screen.getAllByRole('button', { name: 'Save changes' })
    fireEvent.click(saveButtons[saveButtons.length - 1])

    await waitFor(() => {
      expect(screen.queryByText('Save changes before switching?')).toBeNull()
    })
    expect(screen.getByText('Edited')).toBeTruthy()
    expect(lastState().song?.entryId).toBe('entry-2')

    fireEvent.click(screen.getByRole('button', { name: /First Song/ }))
    expect(lastState().song?.sections[0]).toEqual({
      label: 'Verse 1',
      lines: ['Unsaved local line'],
    })
  })

  it('confirms section deletion, cancels cleanly, and restores via Undo', async () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Verse 1' }))

    expect(screen.getByText('Remove this section?')).toBeTruthy()
    const cancelButtons = screen.getAllByRole('button', { name: 'Cancel' })
    fireEvent.click(cancelButtons[cancelButtons.length - 1])
    await waitFor(() => {
      expect(screen.queryByText('Remove this section?')).toBeNull()
    })
    expect(screen.getByDisplayValue('Verse 1')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Verse 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(screen.getAllByText('Section removed').length).toBeGreaterThan(0)
    expect(screen.queryByDisplayValue('Verse 1')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    const titleInputs = screen.getAllByLabelText('Section title') as HTMLInputElement[]
    expect(titleInputs.map((input) => input.value)).toEqual(['Verse 1', 'Chorus'])
  })

  it('saves deleted sections even during the undo window and resets to host version', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Chorus' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByText('Edited')).toBeTruthy()
    expect(lastState().song?.sections).toEqual([{ label: 'Verse 1', lines: ['First line'] }])

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: "Reset to host's version" }))

    expect(screen.queryByText('Edited')).toBeNull()
    expect(lastState().song?.sections).toHaveLength(2)
  })

  it('disables removing the last remaining section', () => {
    renderConsole(live('entry-2'))

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    const removeButton = screen.getByRole('button', { name: 'Remove Bridge' }) as HTMLButtonElement
    expect(removeButton.disabled).toBe(true)
  })

  it('rearranges sections by dragging, saves order, and resets', () => {
    const view = renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    const handles = view.container.querySelectorAll('[draggable="true"]')
    const cards = view.container.querySelectorAll('[data-section-card]')
    const setDragImage = vi.fn()

    fireEvent.dragStart(handles[0], {
      dataTransfer: { effectAllowed: '', setData: vi.fn(), setDragImage },
    })
    expect(setDragImage).toHaveBeenCalledWith(cards[0], expect.any(Number), expect.any(Number))
    fireEvent.dragOver(cards[1])
    fireEvent.drop(cards[1])

    const titleInputs = screen.getAllByLabelText('Section title') as HTMLInputElement[]
    expect(titleInputs.map((input) => input.value)).toEqual(['Chorus', 'Verse 1'])

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('Edited')).toBeTruthy()
    expect(lastState().song?.sections).toEqual([
      { label: 'Chorus', lines: ['Second line'] },
      { label: 'Verse 1', lines: ['First line'] },
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: "Reset to host's version" }))

    expect(lastState().song?.sections).toEqual([
      { label: 'Verse 1', lines: ['First line'] },
      { label: 'Chorus', lines: ['Second line'] },
    ])
  })

  it('rearranges sections with the left and right buttons', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    expect(
      (screen.getByRole('button', { name: 'Move Verse 1 left' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Move Verse 1 right' }))

    const titleInputs = screen.getAllByLabelText('Section title') as HTMLInputElement[]
    expect(titleInputs.map((input) => input.value)).toEqual(['Chorus', 'Verse 1'])
  })

  it('shows no border highlights or false Edited badges after deleting a section and re-entering edit mode', () => {
    const view = renderConsole()

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Verse 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))

    const cards = view.container.querySelectorAll('[data-section-card]')
    expect(cards).toHaveLength(1)
    expect(cards[0].className).not.toContain('border-ui-accent')
    expect(within(cards[0] as HTMLElement).queryByText('Edited')).toBeNull()

    const lyricsBox = screen.getByLabelText('Lyrics') as HTMLTextAreaElement
    fireEvent.change(lyricsBox, { target: { value: 'Changed chorus line' } })
    expect(within(cards[0] as HTMLElement).getByText('Edited')).toBeTruthy()
    expect(cards[0].className).not.toContain('border-ui-accent')
  })

  it('keeps section highlight on the same section after earlier deletion and avoids stale index jumps on reset', () => {
    renderConsole()

    fireEvent.click(screen.getByRole('button', { name: /Chorus/ }))
    expect(lastState().sectionIndex).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Verse 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(lastState().sectionIndex).toBe(0)
    expect(screen.getByRole('button', { name: /Chorus/ }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: "Reset to host's version" }))

    expect(lastState().sectionIndex).toBe(1)
    expect(screen.getByRole('button', { name: /Chorus/ }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Chorus' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(lastState().sectionIndex).toBe(0)

    fireEvent.click(screen.getByRole('button', { name: 'Edit song lyrics and titles' }))
    fireEvent.click(screen.getByRole('button', { name: "Reset to host's version" }))

    expect(lastState().sectionIndex).toBe(0)
    expect(screen.getByRole('button', { name: /Verse 1/ }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('does not move the projection when an arrow key changes a focused setting', () => {
    renderConsole()
    fireEvent.click(screen.getByRole('button', { name: /Verse 1/ }))

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Normal case' }), { key: 'ArrowRight' })

    expect(lastState()).toMatchObject({ sectionIndex: 0, display: { caps: true } })
  })

  it('stays on the same section when the host adds one before it', () => {
    const { rerender } = renderConsole()
    fireEvent.click(screen.getByRole('button', { name: /Chorus/ }))

    const [first, second] = lyrics.songs
    const sections = [{ label: 'Intro', lines: ['New line'] }, ...first.sections]
    rerender(
      <PresenterConsole
        id="pub-1"
        feed={{ ...live(), lyrics: { ...lyrics, songs: [{ ...first, sections }, second] } }}
        onSwitchToAuto={vi.fn()}
      />,
    )

    expect(lastState().sectionIndex).toBe(2)
  })

  it('keeps the position and blackout across a remount, and sends nothing while loading', () => {
    const first = renderConsole()
    fireEvent.click(screen.getByRole('button', { name: /Second Song/ }))
    fireEvent.click(screen.getByRole('button', { name: /Bridge/ }))
    fireEvent.keyDown(window, { key: 'Escape' })
    first.unmount()
    sent.length = 0

    const second = renderConsole({ status: 'loading', lyrics: null, currentEntryId: null })
    expect(sent.some((message) => (message as { type: string }).type === 'state')).toBe(false)

    second.rerender(<PresenterConsole id="pub-1" feed={live()} onSwitchToAuto={vi.fn()} />)
    expect(lastState()).toMatchObject({
      song: { entryId: 'entry-2' },
      sectionIndex: 0,
      blackout: true,
    })
  })

  it('focuses an open output window without reloading it, then stops following the host', () => {
    const win = { location: { href: 'about:blank' }, focus: vi.fn(), close: vi.fn() }
    const open = vi.fn(() => win)
    vi.stubGlobal('open', open)
    const { rerender } = renderConsole()
    const button = screen.getByRole('button', { name: 'Open presenter window' })

    fireEvent.click(button)
    expect(win.location.href).toBe('/present/pub-1/output')
    win.location.href = 'https://example.test/present/pub-1/output'
    fireEvent.click(button)
    expect(win.location.href).toBe('https://example.test/present/pub-1/output')
    expect(win.focus).toHaveBeenCalledTimes(2)

    rerender(<PresenterConsole id="pub-1" feed={live('entry-2')} onSwitchToAuto={vi.fn()} />)
    expect(lastState()).toMatchObject({ song: { entryId: 'entry-1' } })
  })

  it('says when the browser blocks the output window', () => {
    vi.stubGlobal(
      'open',
      vi.fn(() => null),
    )
    renderConsole()
    fireEvent.click(screen.getByRole('button', { name: 'Open presenter window' }))
    expect(screen.getByText(/Allow pop-ups for this site/)).toBeTruthy()
  })
})
