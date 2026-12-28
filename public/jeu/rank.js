(function () {
  const root = document.getElementById('rank')
  if (!root) return

  let period = 'day'
  let clerkReady = null
  let lastState = null

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';')
  }

  function readSupabaseSession() {
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i)
        if (!key) continue
        const looksLikeSb =
          (key.startsWith('sb-') && key.includes('auth-token')) || key.includes('supabase.auth.token')
        if (!looksLikeSb) continue
        const raw = localStorage.getItem(key)
        if (!raw || raw === 'null') continue
        const parsed = JSON.parse(raw)
        const session = parsed?.access_token ? parsed : parsed?.currentSession || parsed?.session
        const user = session?.user || parsed?.user
        const token = session?.access_token || parsed?.access_token
        if (token && user?.id && user.is_anonymous !== true) {
          return { token, userId: user.id }
        }
      }
    } catch {
      /* ignore */
    }
    return null
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`)
      if (existing) {
        existing.addEventListener('load', () => resolve())
        if (window.Clerk) resolve()
        return
      }
      const script = document.createElement('script')
      script.src = src
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('clerk_load_failed'))
      document.head.appendChild(script)
    })
  }

  async function clerkIdentity() {
    if (clerkReady) return clerkReady
    clerkReady = (async () => {
      try {
        const res = await fetch('/api/jeu-rank?config=1')
        const cfg = await res.json()
        const key = cfg?.clerkPublishableKey
        if (!key) return null
        await loadScript('https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/dist/clerk.browser.js')
        if (!window.Clerk) return null
        const clerk = new window.Clerk(key)
        await clerk.load()
        if (!clerk.user || !clerk.session) return null
        return { clerkUserId: clerk.user.id, clerkSessionId: clerk.session.id }
      } catch {
        return null
      }
    })()
    return clerkReady
  }

  async function authPayload() {
    const clerk = await clerkIdentity()
    const supabase = readSupabaseSession()
    if (!clerk && !supabase) return null
    return {
      clerkSessionId: clerk?.clerkSessionId || '',
      clerkUserId: clerk?.clerkUserId || '',
      supabaseAccessToken: supabase?.token || '',
    }
  }

  function periodLabel(value) {
    if (value === 'week') return 'Semaine'
    if (value === 'month') return 'Mois'
    return 'Aujourd’hui'
  }

  function rowLine(row, currentPeriod) {
    const detail =
      currentPeriod === 'day'
        ? row.won
          ? `${row.attempts} essai${row.attempts > 1 ? 's' : ''}`
          : 'Raté'
        : `${row.days} jour${row.days > 1 ? 's' : ''}`
    return `<li><span class="rk">${row.rank}</span><b>${esc(row.display_name)}</b><span>${esc(detail)}</span><strong>${row.points} pt${row.points > 1 ? 's' : ''}</strong></li>`
  }

  async function loadBoard() {
    const list = root.querySelector('[data-rank-list]')
    if (!list) return
    list.innerHTML = '<li class="empty">Chargement du classement…</li>'
    try {
      const res = await fetch('/api/jeu-rank?period=' + encodeURIComponent(period))
      const data = await res.json()
      const rows = Array.isArray(data?.rows) ? data.rows : []
      if (!res.ok || data?.ok === false) {
        list.innerHTML = '<li class="empty">Le classement arrive bientôt.</li>'
        return
      }
      list.innerHTML = rows.length
        ? rows.map((row) => rowLine(row, period)).join('')
        : '<li class="empty">Personne n’a encore terminé. À toi.</li>'
    } catch {
      list.innerHTML = '<li class="empty">Classement indisponible pour le moment.</li>'
    }
  }

  function renderShell(statusHtml) {
    root.hidden = false
    root.innerHTML = `
      <h2>Classement Du jour</h2>
      <p>6 points au premier essai, 1 au sixième, 0 si c’est raté. Libre et Légendes restent en stats perso.</p>
      <div class="rank-tabs" role="tablist">
        ${['day', 'week', 'month']
          .map(
            (value) =>
              `<button type="button" data-period="${value}" aria-pressed="${period === value}">${periodLabel(value)}</button>`,
          )
          .join('')}
      </div>
      <p class="rank-status" data-rank-status>${statusHtml || ''}</p>
      <ol data-rank-list></ol>`
    root.querySelectorAll('[data-period]').forEach((button) => {
      button.onclick = () => {
        period = button.getAttribute('data-period') || 'day'
        renderShell(root.querySelector('[data-rank-status]')?.innerHTML || '')
        void loadBoard()
      }
    })
    void loadBoard()
  }

  async function submitIfNeeded(state) {
    const status = root.querySelector('[data-rank-status]')
    if (!state || state.mode !== 'day' || !state.over) {
      if (status) status.textContent = ''
      return
    }
    const points = state.won ? 7 - state.attempts : 0
    const auth = await authPayload()
    if (!auth) {
      if (status) {
        status.innerHTML = `Ton score du jour : <b>${points} point${points > 1 ? 's' : ''}</b>. <a href="/login?next=/jeu">Connecte-toi</a> pour entrer au classement.`
      }
      return
    }
    if (status) status.textContent = 'Enregistrement de ton score…'
    try {
      const res = await fetch('/api/jeu-rank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dayNo: state.day,
          attempts: state.attempts,
          won: state.won,
          ...auth,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data?.ok) {
        if (status) status.textContent = 'Score gardé sur ton téléphone. Le classement n’a pas pu l’enregistrer.'
        return
      }
      if (status) {
        status.innerHTML = data.alreadySaved
          ? `Ton score du jour est déjà au classement : <b>${data.points} point${data.points > 1 ? 's' : ''}</b>.`
          : `Ton score est au classement : <b>${data.points} point${data.points > 1 ? 's' : ''}</b>.`
      }
      void loadBoard()
    } catch {
      if (status) status.textContent = 'Score gardé sur ton téléphone. Le classement n’a pas pu l’enregistrer.'
    }
  }

  window.TalkFootJeuRank = {
    sync(state) {
      lastState = state
      if (!state || state.mode !== 'day') {
        root.hidden = true
        root.innerHTML = ''
        return
      }
      if (root.hidden || !root.querySelector('[data-rank-list]')) renderShell('')
      void submitIfNeeded(state)
    },
  }

  if (lastState) window.TalkFootJeuRank.sync(lastState)
})()
