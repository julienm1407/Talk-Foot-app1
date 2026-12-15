import { Link } from 'react-router-dom'
import { LegalPageShell } from '../components/legal/LegalPageShell'
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_PUBLISHER_NAME,
  LEGAL_PUBLIC_SITE,
} from '../constants/siteLegal'

/**
 * Normes publiques contre l’exploitation et les abus sexuels sur mineurs (CSAE).
 * URL à déclarer dans Google Play : https://talk-foot.com/child-safety
 */
export function ChildSafetyPage() {
  const section = 'mt-8 space-y-3'
  const h2 = 'font-display text-lg font-black'
  const p = 'text-sm font-medium leading-relaxed opacity-90'
  const ul = 'list-inside list-disc space-y-2 text-sm font-medium leading-relaxed opacity-90'

  return (
    <LegalPageShell
      title="Normes de sécurité des enfants (CSAE)"
      showDisclaimer={false}
      intro={`${LEGAL_PUBLISHER_NAME} (${LEGAL_PUBLIC_SITE}) publie ici ses normes contre l’exploitation et les abus sexuels sur mineurs (Child Sexual Abuse and Exploitation — CSAE), y compris les contenus CSAM.`}
    >
      <section className={section}>
        <h2 className={h2}>1. Champ d’application</h2>
        <p className={p}>
          Ces normes s’appliquent à l’application et au site <strong>Talk Foot</strong> : chats, tribunes live,
          groupes, débats, messages privés, profils et tout contenu généré par les utilisateurs.
        </p>
      </section>

      <section className={section}>
        <h2 className={h2}>2. Interdiction absolue (CSAE / CSAM)</h2>
        <p className={p}>
          Talk Foot interdit strictement tout contenu, comportement ou échange visant à l’exploitation sexuelle
          d’enfants, aux abus sexuels sur mineurs, au grooming, au chantage sexuel (sextortion), à la traite, ou à
          la diffusion de matériel d’abus sexuel sur mineurs (CSAM — Child Sexual Abuse Material).
        </p>
        <ul className={ul}>
          <li>Création, partage, sollicitation ou conservation de tels contenus : interdits.</li>
          <li>
            Tout manquement entraîne suppression du contenu, suspension ou ban du compte, et signalement aux
            autorités compétentes lorsque la loi l’exige.
          </li>
        </ul>
      </section>

      <section className={section}>
        <h2 className={h2}>3. Âge et public</h2>
        <p className={p}>
          Talk Foot est réservé aux utilisateurs de 13 ans et plus. Les contenus à caractère sexuel impliquant des
          mineurs sont toujours interdits, sans exception.
        </p>
      </section>

      <section className={section}>
        <h2 className={h2}>4. Signalement et mesures</h2>
        <ul className={ul}>
          <li>
            Dans l’application : bouton Signaler sur chaque message, profil et débat, ou menu Plus &gt; Signaler un
            problème. Par e-mail :{' '}
            <a
              href={`mailto:${LEGAL_CONTACT_EMAIL}`}
              className="font-bold text-tf-cta underline-offset-2 hover:underline"
            >
              {LEGAL_CONTACT_EMAIL}
            </a>
            .
          </li>
          <li>
            Formulaire in-app aussi disponible sur{' '}
            <Link to="/signaler" className="font-bold text-tf-cta underline-offset-2 hover:underline">
              /signaler
            </Link>
            .
          </li>
          <li>
            Dès connaissance effective d’un contenu CSAM ou CSAE, Talk Foot masque le contenu, bloque le compte
            concerné si nécessaire, et signale les contenus CSAM aux autorités compétentes (en France : PHAROS,{' '}
            <a
              href="https://www.internet-signalement.gouv.fr"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-tf-cta underline-offset-2 hover:underline"
            >
              internet-signalement.gouv.fr
            </a>
            ) et au NCMEC.
          </li>
        </ul>
      </section>

      <section className={section}>
        <h2 className={h2}>5. Point de contact sécurité enfants</h2>
        <p className={p}>
          Point de contact : <strong>Tom Fouquet-Boulon</strong> —{' '}
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="font-bold text-tf-cta underline-offset-2 hover:underline"
          >
            {LEGAL_CONTACT_EMAIL}
          </a>
          . Ce contact peut répondre aux procédures de modération et prendre des mesures.
        </p>
        <p className={p}>
          Talk Foot respecte les lois applicables en matière de protection de l’enfance et signale les contenus CSAM
          aux autorités compétentes (en France : PHAROS, internet-signalement.gouv.fr) et au NCMEC.
        </p>
      </section>

      <section className={section}>
        <h2 className={h2}>6. Documents liés</h2>
        <p className={p}>
          Voir aussi les{' '}
          <Link to="/terms" className="font-bold text-tf-cta underline-offset-2 hover:underline">
            conditions d’utilisation
          </Link>{' '}
          et la{' '}
          <Link to="/privacy" className="font-bold text-tf-cta underline-offset-2 hover:underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </section>

      <hr className="my-10 border-current opacity-20" />

      <section className="space-y-4" lang="en">
        <h2 className="font-display text-xl font-black">Child Safety Standards (English)</h2>
        <p className={p}>
          {LEGAL_PUBLISHER_NAME} ({LEGAL_PUBLIC_SITE}) publishes these standards against child sexual abuse and
          exploitation (CSAE), including CSAM.
        </p>
        <p className={p}>
          Talk Foot strictly prohibits any content or conduct involving sexual exploitation of children, child sexual
          abuse, grooming, sextortion, trafficking, or CSAM. Violations lead to content removal, account suspension or
          ban, and reports to competent authorities when required by law.
        </p>
        <p className={p}>Talk Foot is intended for users aged 13 and older.</p>
        <p className={p}>
          In the app: use the Report button on every message, profile and debate, or open More &gt; Report a problem.
          By email: {LEGAL_CONTACT_EMAIL}. In-app form: /signaler.
        </p>
        <p className={p}>
          Child safety contact: <strong>Tom Fouquet-Boulon</strong> ({LEGAL_CONTACT_EMAIL}).
        </p>
        <p className={p}>
          Talk Foot complies with applicable child protection laws and reports CSAM to competent authorities (in
          France: PHAROS, internet-signalement.gouv.fr) and to NCMEC.
        </p>
        <p className={p}>
          Related: <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>.
        </p>
      </section>
    </LegalPageShell>
  )
}
