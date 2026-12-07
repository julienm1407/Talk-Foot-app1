const KEY = 'talkfoot.guestFirstAction.v1'

export function hasGuestFirstAction(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function markGuestFirstAction(): void {
  try {
    localStorage.setItem(KEY, '1')
    window.dispatchEvent(new Event('tf-guest-first-action'))
  } catch {
    /* private mode */
  }
}
