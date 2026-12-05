const SNOOZE_KEY = 'tf.whatsNew.snoozeId'

/** « Plus tard » : jusqu’à la prochaine version (id différent), pas seulement cette session. */
export function hasSnoozedWhatsNew(id: string): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(SNOOZE_KEY) === id
  } catch {
    return true
  }
}

export function markWhatsNewSnoozed(id: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SNOOZE_KEY, id)
  } catch {
    /* quota / private mode */
  }
}
