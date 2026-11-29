/** Écran prod si le build a été livré sans VITE_SUPABASE_* (ne jamais simuler un compte). */
export function MissingCloudScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#061222] px-6">
      <p className="max-w-sm text-center text-sm font-semibold text-white/90">
        Talk Foot n’est pas configuré (cloud manquant). Réinstalle la version du store ou contacte le
        support.
      </p>
    </div>
  )
}
