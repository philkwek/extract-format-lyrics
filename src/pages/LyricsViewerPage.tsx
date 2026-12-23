import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { AlertTriangle, Clock3, FileText, RefreshCw } from 'lucide-react'
import { getSharedLyricsApi, ShareApiError, type GetSharedLyricsResult } from '../lib/api'
import {
  saveRecentSharedLyrics,
  getCachedSharedLyrics,
  removeRecentSharedLyrics,
} from '../lib/recentLyricsStore'
import { Button, Surface } from '../components/ui'
import ChangeToast, { type ChangeNote } from '../components/share/ChangeToast'
import LyricsViewerContent from '../components/LyricsViewerContent'
import { subscribeSharedLyrics } from '../lib/lyricsLive'
import { useSeo } from '../lib/useSeo'

export default function LyricsViewerPage() {
  const { shortId } = useParams<{ shortId?: string }>()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusKind, setStatusKind] = useState<'loading' | 'ok' | 'expired' | 'missing' | 'error'>(
    'loading',
  )
  const [lyricsData, setLyricsData] = useState<GetSharedLyricsResult | null>(null)
  const setName = lyricsData?.lyrics.name?.trim()
  useSeo({
    title: setName ? `Shared Lyrics · ${setName}` : 'Shared Lyrics · Sets & Sheets',
    noindex: true,
  })
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const [changeNotice, setChangeNotice] = useState<{
    publicationId: string
    note: ChangeNote
  } | null>(null)
  const previousSongIdsRef = useRef<Set<string> | null>(null)
  const appliedPublicationRef = useRef<string | null>(null)
  const requestGenerationRef = useRef(0)
  const lyricsDataRef = useRef<GetSharedLyricsResult | null>(null)
  const lastSeenRevRef = useRef<string | null>(null)
  const hasSeenRevRef = useRef(false)

  const applyLyrics = useCallback((result: GetSharedLyricsResult) => {
    if (appliedPublicationRef.current !== result.id) {
      appliedPublicationRef.current = result.id
      previousSongIdsRef.current = null
      setChangeNotice(null)
    }

    lyricsDataRef.current = result
    setLyricsData(result)
    setStatusKind('ok')
    setSelectedEntryId((prev) => {
      if (prev && result.lyrics.songs.some((s) => s.entryId === prev)) {
        return prev
      }
      return result.lyrics.songs[0]?.entryId || null
    })

    const previousIds = previousSongIdsRef.current
    if (previousIds) {
      const added = result.lyrics.songs.filter((song) => !previousIds.has(song.entryId))
      if (added.length === 1) {
        const song = added[0]
        setChangeNotice({
          publicationId: result.id,
          note: {
            text: `Added “${song.title}”`,
            onShow: () => {
              setSelectedEntryId(song.entryId)
              window.scrollTo({ top: 0, behavior: 'instant' })
            },
          },
        })
      } else if (added.length > 1) {
        setChangeNotice({
          publicationId: result.id,
          note: { text: `Added ${added.length} songs` },
        })
      }
    }

    previousSongIdsRef.current = new Set(result.lyrics.songs.map((song) => song.entryId))
    void saveRecentSharedLyrics(result.id, result.lyrics, result.expiresAt)
  }, [])

  const refreshLyrics = useCallback(
    async (showLoadingSpinner = false) => {
      if (!shortId) return
      const generation = ++requestGenerationRef.current
      if (showLoadingSpinner) {
        setLoading(true)
      }
      setError(null)
      try {
        const result = await getSharedLyricsApi(shortId)
        if (generation !== requestGenerationRef.current) return
        applyLyrics(result)
      } catch (err) {
        if (generation !== requestGenerationRef.current) return
        if (err instanceof ShareApiError) {
          if (err.code === 'EXPIRED' || err.status === 410) {
            lyricsDataRef.current = null
            setStatusKind('expired')
            return
          }
          if (err.code === 'NOT_FOUND' || err.status === 404) {
            lyricsDataRef.current = null
            void removeRecentSharedLyrics(shortId)
            setStatusKind('missing')
            return
          }
        }
        if (lyricsDataRef.current) {
          setChangeNotice({
            publicationId: shortId,
            note: { text: 'Couldn’t refresh lyrics right now' },
          })
          return
        }
        setError((err as Error).message || 'Failed to load lyrics')
        setStatusKind('error')
      } finally {
        if (showLoadingSpinner && generation === requestGenerationRef.current) {
          setLoading(false)
        }
      }
    },
    [shortId, applyLyrics],
  )

  // Initial load
  useEffect(() => {
    let isCancelled = false
    lyricsDataRef.current = null

    async function load() {
      if (!shortId) {
        if (!isCancelled) {
          setStatusKind('missing')
          setLoading(false)
        }
        return
      }

      // Without storage (private mode, full disk) the lyrics still load from the server.
      const cached = await getCachedSharedLyrics(shortId).catch(() => null)
      if (cached && !isCancelled) {
        const cachedResult: GetSharedLyricsResult = {
          id: cached.id,
          lyrics: { v: 1, name: cached.name, songs: cached.songs },
          expiresAt: cached.expiresAt,
        }
        lyricsDataRef.current = cachedResult
        setLyricsData(cachedResult)
        setSelectedEntryId(cached.songs[0]?.entryId || null)
        setStatusKind('ok')
        setLoading(false)
      }

      const generation = ++requestGenerationRef.current
      try {
        const result = await getSharedLyricsApi(shortId)
        if (isCancelled || generation !== requestGenerationRef.current) return
        applyLyrics(result)
      } catch (err) {
        if (isCancelled || generation !== requestGenerationRef.current) return
        if (err instanceof ShareApiError) {
          if (err.code === 'EXPIRED' || err.status === 410) {
            lyricsDataRef.current = null
            setStatusKind('expired')
            setLoading(false)
            return
          }
          if (err.code === 'NOT_FOUND' || err.status === 404) {
            lyricsDataRef.current = null
            void removeRecentSharedLyrics(shortId)
            setStatusKind('missing')
            setLoading(false)
            return
          }
        }
        if (!cached && !lyricsDataRef.current) {
          setError((err as Error).message || 'Failed to load lyrics')
          setStatusKind('error')
        }
      } finally {
        if (!isCancelled) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      isCancelled = true
    }
  }, [shortId, applyLyrics])

  // Refresh when returning to the browser tab
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshLyrics(false)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [refreshLyrics])

  // Listen for changes to the publication while the page is open.
  useEffect(() => {
    if (!shortId) return
    hasSeenRevRef.current = false
    lastSeenRevRef.current = null
    return subscribeSharedLyrics(shortId, {
      onUpdate: ({ rev }) => {
        // The page already loaded, so the first snapshot only records the revision.
        if (!hasSeenRevRef.current) {
          hasSeenRevRef.current = true
          lastSeenRevRef.current = rev
          return
        }
        if (rev === lastSeenRevRef.current) return
        lastSeenRevRef.current = rev
        void refreshLyrics(false)
      },
      // Updates may be missed while the listener is down, so refetch on the next revision.
      onError: () => {
        hasSeenRevRef.current = true
      },
    })
  }, [shortId, refreshLyrics])

  if (loading) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Surface elevated className="space-y-4 p-8">
          <span className="bg-ui-accent/10 text-ui-accent-strong mx-auto flex h-12 w-12 items-center justify-center rounded-2xl">
            <FileText className="animate-pulse" size={23} />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-[-0.025em] text-[var(--ui-text)]">
              Loading lyrics…
            </h1>
            <p className="mt-2 text-sm text-[var(--ui-text-muted)]" role="status">
              Retrieving setlist lyrics
            </p>
          </div>
          <div className="bg-ui-accent/10 mx-auto h-1.5 max-w-48 overflow-hidden rounded-full">
            <div className="bg-ui-accent h-full w-1/2 animate-pulse rounded-full" />
          </div>
        </Surface>
      </div>
    )
  }

  if (statusKind === 'missing') {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Surface elevated className="space-y-4 p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-500/10 text-neutral-600 dark:text-neutral-400">
            <AlertTriangle size={23} />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-[-0.025em] text-[var(--ui-text)]">
              Lyrics link not found
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--ui-text-muted)]">
              This link may have been mistyped or deleted.
            </p>
          </div>
          <Button variant="primary" onClick={() => navigate('/')}>
            Return home
          </Button>
        </Surface>
      </div>
    )
  }

  if (statusKind === 'expired') {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Surface elevated className="space-y-4 p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-400">
            <Clock3 size={23} />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-[-0.025em] text-[var(--ui-text)]">
              This lyrics link has expired
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--ui-text-muted)]">
              Links expire after seven days. Ask the musician to update or republish this setlist to
              renew it.
            </p>
          </div>
          <Button variant="primary" onClick={() => navigate('/')}>
            Return home
          </Button>
        </Surface>
      </div>
    )
  }

  if (statusKind === 'error') {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Surface elevated className="space-y-4 p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400">
            <AlertTriangle size={23} />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-[-0.025em] text-[var(--ui-text)]">
              Could not load lyrics
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--ui-text-muted)]">{error}</p>
          </div>
          <div className="flex justify-center gap-3">
            <Button variant="secondary" onClick={() => navigate('/')}>
              Return home
            </Button>
            <Button
              variant="primary"
              icon={<RefreshCw size={15} />}
              onClick={() => refreshLyrics(true)}
            >
              Try again
            </Button>
          </div>
        </Surface>
      </div>
    )
  }

  const changeNote =
    changeNotice && changeNotice.publicationId === shortId ? changeNotice.note : null

  return (
    <>
      <LyricsViewerContent
        songs={lyricsData?.lyrics.songs || []}
        setName={lyricsData?.lyrics.name || 'Shared Lyrics'}
        selectedEntryId={selectedEntryId}
        onSelectSong={setSelectedEntryId}
        onRefresh={() => refreshLyrics(false)}
        showRefresh={true}
      />
      <ChangeToast
        note={changeNote}
        onDismiss={() => setChangeNotice(null)}
        icon={<FileText size={16} className="text-ui-accent-strong" />}
      />
    </>
  )
}
