import { get, set, del } from 'idb-keyval'
import type { Section } from '../types/song'
import {
  getOrCreateSetLinkIdentity,
  getSetLinkIdentityStore,
  type SetLinkIdentityStore,
} from './setLinkIdentity'

export type PadKeyMode = 'match' | 'custom'

export interface ImportFailure {
  url: string
  reason: string
}

export interface LinkSnapshotEntry {
  entryId: string
  targetKey?: string
}

export const MAX_IMPORT_FAILURES = 30

export interface SessionSongItem {
  /** Stable per-occurrence ID. This permits the same source song more than once. */
  entryId?: string
  url: string
  title?: string
  artist?: string
  customSections?: Section[]
  customFlow?: number[]
  customSimplifiedSections?: Section[]
  customSimplifiedFlow?: number[]
  /** Per-set musical choices; layout and typography remain personal preferences. */
  targetKey?: string
  padKeyMode?: PadKeyMode
  customPadKey?: string
  simplified?: boolean
}

export interface Session {
  id: string
  createdAt: number
  /** When the synced content last changed, in client ms. Display only. */
  updatedAt?: number
  /** When this set was last opened. */
  openedAt?: number
  name: string
  songs: SessionSongItem[]
  /** Unguessable ID used in the shareable URL. Derived from a secret kept in the identity store. */
  publicId?: string
  /** Account this set belongs to on this device. Never synced. */
  accountUid?: string
  /** Set link this session was imported from, so re-opening the link finds the existing copy. */
  importedFromLinkId?: string
  /** Live share this set came from, so re-opening the live link finds the existing copy. */
  liveSourceId?: string
  /** Hash of this set as built from the last host version applied. */
  lastHostHash?: string
  /** Last host manifest revision applied. */
  liveRev?: number
  /** Set when the host stops the live share or its link expires; a newer host version clears it. */
  liveEnded?: 'stopped' | 'expired'
  /** Links that failed to import; shown until dismissed, never copied or shared. */
  importFailures?: ImportFailure[]
  /** The set link when this copy was saved; used to show what the sender changed since. */
  linkSnapshot?: LinkSnapshotEntry[]
}

export interface SessionChangeEvent {
  type: 'created' | 'updated' | 'deleted' | 'opened'
  sessionId: string
  session?: Session
  /** Set when the change came from sync, so it is not uploaded again. */
  origin?: 'remote'
}

export type SessionChangeListener = (event: SessionChangeEvent) => void

export interface CreateSessionOptions {
  importedFromLinkId?: string
  liveSourceId?: string
  lastHostHash?: string
  liveRev?: number
  importFailures?: ImportFailure[]
  linkSnapshot?: LinkSnapshotEntry[]
  accountUid?: string
}

export function sessionPath(session: Pick<Session, 'id' | 'publicId'>): string {
  return `/session/${session.publicId ?? session.id}`
}

/** Appends failures, keeping the newest entry per url, capped at MAX_IMPORT_FAILURES. */
export function mergeImportFailures(
  existing: ImportFailure[] | undefined,
  added: ImportFailure[],
): ImportFailure[] | undefined {
  const byUrl = new Map<string, ImportFailure>()
  for (const failure of [...(existing ?? []), ...added]) {
    byUrl.delete(failure.url)
    byUrl.set(failure.url, failure)
  }
  const merged = [...byUrl.values()].slice(-MAX_IMPORT_FAILURES)
  return merged.length > 0 ? merged : undefined
}

/** Picks a copy name that avoids existing sets, filling gaps in the numbering. */
export function uniqueSetName(name: string, existingNames: string[]): string {
  if (!existingNames.includes(name)) return name
  const base = name.replace(/ - Copy(?: #\d+)?$/, '').trim()
  let n = 1
  while (existingNames.includes(`${base} - Copy #${n}`)) n += 1
  return `${base} - Copy #${n}`
}

const SESSIONS_STORAGE_KEY = 'app_sessions'

type LegacySongItem = SessionSongItem & { status?: string; errorMessage?: string }

export interface SessionStorageStore {
  get: typeof get
  set: typeof set
  del: typeof del
}

const defaultStore: SessionStorageStore = { get, set, del }

export function formatDefaultSessionName(date: Date = new Date()): string {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'short' })
  const month = date.toLocaleDateString('en-US', { month: 'short' })
  return `${weekday} ${date.getDate()} ${month}`
}

/** Adds a running number (#2, #3...) when a set already has this name. */
export function numberedSetName(name: string, existingNames: string[]): string {
  if (!existingNames.includes(name)) return name
  let n = 2
  while (existingNames.includes(`${name} #${n}`)) n += 1
  return `${name} #${n}`
}

/** True when the fields that sync across devices changed; device-only fields never count. */
function syncedContentChanged(before: Session, after: Session): boolean {
  return (
    before.name !== after.name ||
    before.createdAt !== after.createdAt ||
    JSON.stringify(before.songs) !== JSON.stringify(after.songs)
  )
}

export class SessionStore {
  private readonly store: SessionStorageStore
  private readonly identityStore?: SetLinkIdentityStore
  private readonly listeners = new Set<SessionChangeListener>()
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(store: SessionStorageStore = defaultStore, identityStore?: SetLinkIdentityStore) {
    this.store = store
    this.identityStore = identityStore
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(fn, fn)
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private identities(): SetLinkIdentityStore {
    return this.identityStore ?? getSetLinkIdentityStore()
  }

  subscribe(listener: SessionChangeListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(event: SessionChangeEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event)
      } catch (error) {
        console.error('Session listener failed', error)
      }
    }
  }

  async getAllSessions(): Promise<Session[]> {
    const list = await this.store.get<Session[]>(SESSIONS_STORAGE_KEY)
    const sessions = list ?? []
    // Lightweight migration for sessions made before per-entry IDs existed.
    let changed = false
    for (const session of sessions) {
      // Sets saved before songs were guaranteed readable: failed rows become import failures.
      const legacy = session.songs as LegacySongItem[]
      if (legacy.some((item) => 'status' in item || 'errorMessage' in item)) {
        const failed = legacy.filter((item) => item.status === 'error' && item.url)
        session.songs = legacy.filter((item) => item.status !== 'error')
        for (const item of session.songs as LegacySongItem[]) {
          delete item.status
          delete item.errorMessage
        }
        if (failed.length > 0) {
          session.importFailures = mergeImportFailures(
            session.importFailures,
            failed.map((item) => ({ url: item.url, reason: item.errorMessage || 'Import failed' })),
          )
        }
        changed = true
      }
      for (const item of session.songs) {
        if (!item.entryId) {
          item.entryId = makeEntryId()
          changed = true
        }
      }
      if (!session.publicId) {
        // Silent migration: no listener events, so nothing is published here.
        const identity = await getOrCreateSetLinkIdentity(session.id, this.identities())
        session.publicId = identity.publicId
        changed = true
      }
    }
    if (changed) await this.store.set(SESSIONS_STORAGE_KEY, sessions)
    return sessions
  }

  /** Looks a session up by its local id first, then by its public id. */
  async getSession(idOrPublicId: string): Promise<Session | null> {
    const list = await this.getAllSessions()
    return (
      list.find((s) => s.id === idOrPublicId) ??
      list.find((s) => s.publicId === idOrPublicId) ??
      null
    )
  }

  async findByImportedLinkId(linkId: string): Promise<Session | null> {
    const list = await this.getAllSessions()
    return list.find((s) => s.importedFromLinkId === linkId) ?? null
  }

  async findByLiveSourceId(liveId: string): Promise<Session | null> {
    const list = await this.getAllSessions()
    return list.find((s) => s.liveSourceId === liveId) ?? null
  }

  /** Records that the set was opened, at most once every 5 minutes. */
  async markOpened(id: string, now = Date.now()): Promise<void> {
    const opened = await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const session = list.find((s) => s.id === id)
      if (!session) return null
      if (session.openedAt !== undefined && now - session.openedAt < 5 * 60 * 1000) return null
      session.openedAt = now
      await this.store.set(SESSIONS_STORAGE_KEY, list)
      return session
    })
    if (opened) this.emit({ type: 'opened', sessionId: opened.id, session: opened })
  }

  async createSession(
    songs: SessionSongItem[],
    name?: string,
    options: CreateSessionOptions = {},
  ): Promise<Session> {
    const newSession = await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const now = Date.now()
      const id = `session_${now}_${Math.random().toString(36).substring(2, 7)}`
      const identity = await getOrCreateSetLinkIdentity(id, this.identities())
      const importFailures = mergeImportFailures(undefined, options.importFailures ?? [])
      const created: Session = {
        id,
        publicId: identity.publicId,
        ...(options.importedFromLinkId ? { importedFromLinkId: options.importedFromLinkId } : {}),
        ...(options.liveSourceId ? { liveSourceId: options.liveSourceId } : {}),
        ...(options.lastHostHash ? { lastHostHash: options.lastHostHash } : {}),
        ...(options.liveRev !== undefined ? { liveRev: options.liveRev } : {}),
        ...(importFailures ? { importFailures } : {}),
        ...(options.linkSnapshot ? { linkSnapshot: options.linkSnapshot } : {}),
        ...(options.accountUid ? { accountUid: options.accountUid } : {}),
        createdAt: now,
        updatedAt: now,
        name:
          name ||
          numberedSetName(
            formatDefaultSessionName(new Date(now)),
            list.map((existing) => existing.name),
          ),
        songs: songs.map((song) => ({ ...song, entryId: song.entryId || makeEntryId() })),
      }

      list.unshift(created)
      await this.store.set(SESSIONS_STORAGE_KEY, list)
      return created
    })
    this.emit({ type: 'created', sessionId: newSession.id, session: newSession })
    return newSession
  }

  /** Makes a normal set from this one: same songs and edits, none of the live or link fields. */
  async createSetCopy(session: Session, options?: { accountUid?: string }): Promise<Session> {
    const names = (await this.getAllSessions()).map((existing) => existing.name)
    return this.createSession(
      structuredClone(session.songs),
      uniqueSetName(session.name, names),
      options,
    )
  }

  async replaceSongsFromLink(
    sessionId: string,
    songs: SessionSongItem[],
    linkSnapshot: LinkSnapshotEntry[],
    importFailures: ImportFailure[],
  ): Promise<Session | null> {
    const session = await this.getSession(sessionId)
    if (!session) return null
    session.songs = songs
    session.linkSnapshot = linkSnapshot
    const failures = mergeImportFailures(undefined, importFailures)
    if (failures) session.importFailures = failures
    else delete session.importFailures
    await this.updateSession(session)
    return session
  }

  async renameSession(id: string, newName: string): Promise<Session | null> {
    const session = await this.getSession(id)
    if (!session) return null
    session.name = newName.trim() || session.name
    await this.updateSession(session)
    return session
  }

  /**
   * Saves a set. With `change`, applies it to the stored set instead, so a page holding an older
   * copy doesn't undo what another tab or device saved. Returns what was saved.
   */
  async updateSession(
    session: Session,
    change?: (stored: Session) => Session,
  ): Promise<Session | null> {
    const updated = await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const index = list.findIndex((s) => s.id === session.id)
      if (index < 0) return null
      const existing = list[index]
      if (change) session = change(existing)
      for (const item of session.songs) {
        item.entryId ||= makeEntryId()
      }
      session.publicId ??= existing.publicId
      session.importedFromLinkId ??= existing.importedFromLinkId
      session.liveSourceId ??= existing.liveSourceId
      if ((session.liveRev ?? 0) <= (existing.liveRev ?? 0)) {
        session.liveEnded ??= existing.liveEnded
      }
      session.linkSnapshot ??= existing.linkSnapshot
      session.accountUid ??= existing.accountUid
      // A stale copy must not roll the last-opened time back.
      if (existing.openedAt !== undefined) {
        session.openedAt = Math.max(session.openedAt ?? 0, existing.openedAt)
      }
      // A save from an older copy of the set must not roll the host revision back.
      if ((session.liveRev ?? 0) < (existing.liveRev ?? 0)) {
        session.liveRev = existing.liveRev
        session.lastHostHash = existing.lastHostHash
      }
      if (syncedContentChanged(existing, session)) {
        session.updatedAt = Date.now()
      } else {
        session.updatedAt ??= existing.updatedAt
      }
      list[index] = session
      await this.store.set(SESSIONS_STORAGE_KEY, list)
      return session
    })
    if (updated) this.emit({ type: 'updated', sessionId: updated.id, session: updated })
    return updated
  }

  /** Inserts or replaces a set pulled from the account, without re-stamping its updatedAt. */
  async applyRemote(session: Session): Promise<void> {
    const { next, existed } = await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const index = list.findIndex((s) => s.id === session.id)
      const existing = index >= 0 ? list[index] : undefined
      // Device-only fields stay as they are on this device; the synced ones come from the account.
      const merged: Session = {
        ...existing,
        id: session.id,
        createdAt: session.createdAt,
        name: session.name,
        songs: session.songs,
        updatedAt: session.updatedAt,
        accountUid: session.accountUid,
      }
      // The open stamp only goes forward, so a slower device cannot hide a newer one.
      if (session.openedAt !== undefined) {
        merged.openedAt = Math.max(session.openedAt, existing?.openedAt ?? 0)
      }
      if (!merged.publicId) {
        const identity = await getOrCreateSetLinkIdentity(merged.id, this.identities())
        merged.publicId = identity.publicId
      }
      if (index >= 0) list[index] = merged
      else list.unshift(merged)
      await this.store.set(SESSIONS_STORAGE_KEY, list)
      return { next: merged, existed: Boolean(existing) }
    })
    this.emit({
      type: existed ? 'updated' : 'created',
      sessionId: next.id,
      session: next,
      origin: 'remote',
    })
  }

  /** Moves a set's open stamp forward from the account, leaving its content alone. */
  async applyRemoteOpened(id: string, openedAt: number): Promise<void> {
    const opened = await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const session = list.find((s) => s.id === id)
      if (!session) return null
      if (session.openedAt !== undefined && session.openedAt >= openedAt) return null
      session.openedAt = openedAt
      await this.store.set(SESSIONS_STORAGE_KEY, list)
      return session
    })
    if (opened) this.emit({ type: 'opened', sessionId: id, session: opened, origin: 'remote' })
  }

  async deleteSession(id: string): Promise<void> {
    await this.removeSession(id)
  }

  /** Like deleteSession, but for a set removed on another device. */
  async removeRemote(id: string): Promise<void> {
    await this.removeSession(id, 'remote')
  }

  private async removeSession(id: string, origin?: 'remote'): Promise<void> {
    const removed = await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const filtered = list.filter((s) => s.id !== id)
      await this.store.set(SESSIONS_STORAGE_KEY, filtered)
      return filtered.length !== list.length
    })
    if (removed) {
      this.emit({ type: 'deleted', sessionId: id, origin })
    }
  }

  /** Links a set to an account on this device, or unlinks it when uid is undefined. */
  async setAccountUid(id: string, uid: string | undefined): Promise<void> {
    await this.enqueue(async () => {
      const list = await this.getAllSessions()
      const session = list.find((s) => s.id === id)
      if (!session) return
      if (uid === undefined) delete session.accountUid
      else session.accountUid = uid
      await this.store.set(SESSIONS_STORAGE_KEY, list)
    })
  }

  async addSongsToSession(
    sessionId: string,
    songs: SessionSongItem[],
    failures: ImportFailure[] = [],
  ): Promise<{ session: Session; firstNewIndex: number } | null> {
    const session = await this.getSession(sessionId)
    if (!session) return null
    const firstNewIndex = session.songs.length
    if (songs.length === 0) return { session, firstNewIndex }
    session.songs.push(
      ...songs.map((song) => ({ ...song, entryId: song.entryId || makeEntryId() })),
    )
    session.importFailures = mergeImportFailures(session.importFailures, failures)
    await this.updateSession(session)
    return { session, firstNewIndex }
  }

  async dismissImportFailures(sessionId: string): Promise<Session | null> {
    const session = await this.getSession(sessionId)
    if (!session) return null
    if (!session.importFailures?.length) return session
    delete session.importFailures
    await this.updateSession(session)
    return session
  }

  async reorderSongsInSession(
    sessionId: string,
    fromIndex: number,
    toIndex: number,
  ): Promise<Session | null> {
    const session = await this.getSession(sessionId)
    if (!session) return null
    if (
      fromIndex < 0 ||
      fromIndex >= session.songs.length ||
      toIndex < 0 ||
      toIndex >= session.songs.length ||
      fromIndex === toIndex
    ) {
      return session
    }

    const [moved] = session.songs.splice(fromIndex, 1)
    session.songs.splice(toIndex, 0, moved)
    await this.updateSession(session)
    return session
  }
}

export function makeEntryId(): string {
  return `entry_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
}

export const sessionStore = new SessionStore()
