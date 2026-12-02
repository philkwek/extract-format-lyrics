export const WELCOME_SEEN_STORAGE_KEY = 'welcome-seen'

let seenFallback = false

export function hasSeenWelcome(): boolean {
  if (seenFallback) return true
  try {
    return localStorage.getItem(WELCOME_SEEN_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(WELCOME_SEEN_STORAGE_KEY, '1')
  } catch {
    // Prevent a redirect loop back to /welcome when storage is blocked.
    seenFallback = true
  }
}
