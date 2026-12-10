/**
 * Traduction affichage des textes live SportMonks (souvent en anglais) → français.
 * Règles par motifs : noms d’équipes / joueurs conservés via groupes de capture.
 */

import { NATIONS } from '../data/nations'

const NATION_EN_TO_FR = [...NATIONS]
  .filter((n) => n.nameEn && n.nameFr)
  .sort((a, b) => b.nameEn.length - a.nameEn.length)

/** Préfixes numérotés ou « Info » renvoyés tels quels par l’API. */
export function stripSportMonksCommentPrefix(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/^\d+\.\s*[—–-]\s*/, '')
    .replace(/^Info\s+\d+\.\s*[—–-]\s*/i, '')
    .replace(/^Info\s*[—–-]\s*/i, '')
    .trim()
}

const SENTENCE_RULES: Array<{ re: RegExp; fr: string }> = [
  {
    re: /^(\d{1,3})['′’`]?\s*(?:[·•:\-–]\s*)?begins\.?$/i,
    fr: 'Coup d’envoi',
  },
  {
    re: /^(?:kick-?off|match|period)\s*(?:[·•:\-–]\s*)?begins\.?$/i,
    fr: 'Coup d’envoi',
  },
  {
    re: /^begins\.?$/i,
    fr: 'Coup d’envoi',
  },
  {
    re: /^First Half begins\.?$/i,
    fr: 'Début de la première mi-temps.',
  },
  {
    re: /^Second Half begins\.?$/i,
    fr: 'Début de la deuxième mi-temps.',
  },
  {
    re: /^First Half ends\.?$/i,
    fr: 'Fin de la première mi-temps.',
  },
  {
    re: /^Second Half ends\.?$/i,
    fr: 'Fin de la deuxième mi-temps.',
  },
  {
    re: /^Delay in match because of injury to (.+?)\.?$/i,
    fr: 'Interruption : blessure de $1.',
  },
  {
    re: /^Delay over\. They are ready to continue\.?$/i,
    fr: 'Reprise du jeu.',
  },
  {
    re: /^Substitution,?\s*(.+?)\.\s*(.+?)\s+replaces\s+(.+?)\.?$/i,
    fr: 'Remplacement $1 : $2 remplace $3.',
  },
  {
    re: /^(?:for\s+)?(.+?):\s*(.+?)\s+comes on for\s+(.+?)\.?$/i,
    fr: 'Remplacement $1 : $2 remplace $3.',
  },
  {
    re: /^(.+?)\s+comes on for\s+(.+?)\.?$/i,
    fr: '$1 remplace $2.',
  },
  {
    re: /^(.+?)\s+replaces\s+(.+?)\.?$/i,
    fr: '$1 remplace $2.',
  },
  {
    re: /^Substitution\s*[—–:-]?\s*(.+?)\.?$/i,
    fr: 'Remplacement : $1.',
  },
  {
    re: /^Corner,?\s*(.+?)\.\s*Conceded by (.+?)\.?$/i,
    fr: 'Corner pour $1, concédé par $2.',
  },
  {
    re: /^The second half ends with (.+?) leading (.+?) (\d+-\d+)\.?$/i,
    fr: 'Fin de la deuxième mi-temps : $1 mène $3 face à $2.',
  },
  {
    re: /^The first half ends with the score at (\d+-\d+)\.?$/i,
    fr: 'Fin de la première mi-temps sur le score de $1.',
  },
  {
    re: /^The first half ends with (.+?) leading (.+?) (\d+-\d+)\.?$/i,
    fr: 'Fin de la première mi-temps : $1 mène $3 face à $2.',
  },
  {
    re: /^The match ends with (.+?) beating (.+?) (\d+-\d+)\.?$/i,
    fr: 'Fin du match : $1 bat $2 ($3).',
  },
  {
    re: /^(.+?) of (.+?) won a free kick in (?:the )?(defense|defensive third|attack|attacking third)\.?$/i,
    fr: '$1 ($2) obtient un coup franc en $3.',
  },
  {
    re: /^(.+?) of (.+?) wins a free kick in (?:the )?(defense|defensive third|attack|attacking third)\.?$/i,
    fr: '$1 ($2) obtient un coup franc en $3.',
  },
  {
    re: /^(.+?) won a free kick in (?:the )?(defense|defensive third|attack|attacking third)\.?$/i,
    fr: '$1 obtient un coup franc en $2.',
  },
  {
    re: /^(.+?) wins a free kick in (?:the )?(defense|defensive third|attack|attacking third)\.?$/i,
    fr: '$1 obtient un coup franc en $2.',
  },
  {
    re: /^(.+?) of (.+?) won a corner in (?:the )?(defense|defensive third|attack|attacking third)\.?$/i,
    fr: 'Corner pour $2 — $1 en $3.',
  },
  {
    re: /^(.+?) has been shown a (yellow|red) card\.?$/i,
    fr: '$1 reçoit un carton $2.',
  },
  {
    re: /^(.+?) is shown a (yellow|red) card\.?$/i,
    fr: '$1 reçoit un carton $2.',
  },
  {
    re: /^Great save by (.+?)\.?$/i,
    fr: 'Bel arrêt de $1.',
  },
  {
    re: /^Save by (.+?)\.?$/i,
    fr: 'Arrêt de $1.',
  },
  {
    re: /^The match is underway\.?$/i,
    fr: 'Le match est lancé.',
  },
  {
    re: /^Kick-?off(?: for (?:the )?match)?\.?$/i,
    fr: 'Coup d’envoi.',
  },
  {
    re: /^(.+?) with an? (?:attempt|shot|header|strike)\.?$/i,
    fr: 'Tir de $1.',
  },
  {
    re: /^Dangerous attack by (.+?)\.?$/i,
    fr: 'Attaque dangereuse de $1.',
  },
  {
    re: /^(.+?) is caught offside\.?$/i,
    fr: 'Hors-jeu de $1.',
  },
  {
    re: /^VAR(?: check)?:?\s*(.+)$/i,
    fr: 'VAR — $1',
  },
  {
    re: /^Goal (?:confirmed|allowed|awarded)\.?$/i,
    fr: 'But validé.',
  },
  {
    re: /^Goal (?:disallowed|cancelled|canceled)\.?$/i,
    fr: 'But annulé.',
  },
  {
    re: /^Corner awarded to (.+?) after a concession by (.+?)\.?$/i,
    fr: 'Corner pour $1 après une concession de $2.',
  },
  {
    re: /^Corner awarded to (.+?) after (?:a foul|an infringement) by (.+?)\.?$/i,
    fr: 'Corner pour $1 après une faute de $2.',
  },
  {
    re: /^Corner awarded to (.+?)\.?$/i,
    fr: 'Corner pour $1.',
  },
  {
    re: /^Free kick awarded to (.+?)\.?$/i,
    fr: 'Coup franc pour $1.',
  },
  {
    re: /^Free kick (.+?)\.?$/i,
    fr: 'Coup franc — $1.',
  },
  {
    re: /^Throw-?in awarded to (.+?)\.?$/i,
    fr: 'Touche accordée à $1.',
  },
  {
    re: /^Penalty awarded to (.+?)\.?$/i,
    fr: 'Penalty accordé à $1.',
  },
  {
    re: /^Goal!?\s*(.+)$/i,
    fr: 'But ! $1',
  },
  {
    re: /^Goal scored by (.+?)\.?$/i,
    fr: 'But marqué par $1.',
  },
  {
    re: /^The referee blows for half[\s-]?time\.?$/i,
    fr: "L'arbitre siffle la mi-temps.",
  },
  {
    re: /^The referee blows for full[\s-]?time\.?$/i,
    fr: "L'arbitre siffle la fin du match.",
  },
  {
    re: /^The referee has (?:added|indicated) (\d+) minutes? of (?:injury|stoppage) time\.?$/i,
    fr: "L'arbitre a indiqué $1 minute(s) de jeu additionnel.",
  },
  {
    re: /^Second yellow card for (.+?)\.?$/i,
    fr: 'Second carton jaune pour $1.',
  },
  {
    re: /^Yellow card for (.+?)\.?$/i,
    fr: 'Carton jaune pour $1.',
  },
  {
    re: /^Red card for (.+?)\.?$/i,
    fr: 'Carton rouge pour $1.',
  },
  {
    re: /^Substitution,?\s+(.+?):\s*(.+?)\s+(?:is replaced by|replaced by)\s+(.+?)\.?$/i,
    fr: 'Changement pour $1 : $2 remplacé par $3.',
  },
  {
    re: /^Offside,?\s+(.+?)\.?$/i,
    fr: 'Hors-jeu, $1.',
  },
  {
    re: /^Offside against (.+?)\.?$/i,
    fr: 'Hors-jeu contre $1.',
  },
  {
    re: /^Foul by (.+?)\.?$/i,
    fr: 'Faute de $1.',
  },
  {
    re: /^Hand ball by (.+?)\.?$/i,
    fr: 'Main de $1.',
  },
  {
    re: /^(.+?)\s+wins a free kick\.?$/i,
    fr: '$1 obtient un coup franc.',
  },
  {
    re: /^Attempt saved\.?\s*(.+)$/i,
    fr: 'Arrêt du gardien. $1',
  },
  {
    re: /^Attempt missed\.?\s*(.+)$/i,
    fr: 'Tir non cadré. $1',
  },
  {
    re: /^Attempt blocked\.?\s*(.+)$/i,
    fr: 'Tir contré. $1',
  },
]

/** Règles avec fonction de remplacement (dernier recours pour motifs variables). */
const SENTENCE_RULES_FN: Array<{ re: RegExp; fn: (m: RegExpMatchArray) => string }> = [
  {
    re: /^Shot (?:off target|on target|blocked)\.?\s*(.*)$/i,
    fn: (m) => {
      const rest = (m[1] ?? '').trim()
      const head = m[0].toLowerCase()
      const label = head.includes('on target') ? 'Tir cadré' : head.includes('blocked') ? 'Tir contré' : 'Tir non cadré'
      return rest ? `${label}. ${rest}` : `${label}.`
    },
  },
]

function applySentenceRules(s: string): string {
  const t = s.trim()
  if (!t) return t
  for (const { re, fr } of SENTENCE_RULES) {
    if (typeof fr === 'string' && re.test(t)) {
      return t.replace(re, fr).replace(/\.\.$/, '.')
    }
  }
  for (const { re, fn } of SENTENCE_RULES_FN) {
    const m = t.match(re)
    if (m) return fn(m)
  }
  return t
}

const INLINE_PHRASES: Array<[RegExp, string]> = [
  [/ awarded to /gi, ' pour '],
  [/ after a concession by /gi, ' après une concession de '],
  [/ after an infringement by /gi, ' après une faute de '],
  [/ after a foul by /gi, ' après une faute de '],
  [/ after (?:a|the) foul by /gi, ' après une faute de '],
  [/The second half ends with /gi, 'Fin de la deuxième mi-temps : '],
  [/The first half ends with /gi, 'Fin de la première mi-temps : '],
  [/ leading /gi, ' mène '],
  [/ won a free kick /gi, ' obtient un coup franc '],
  [/ wins a free kick /gi, ' obtient un coup franc '],
  [/ won a corner /gi, ' obtient un corner '],
  [/ wins a corner /gi, ' obtient un corner '],
  [/ in the defensive third/gi, ' en défense'],
  [/ in defense/gi, ' en défense'],
  [/ in the attacking third/gi, ' en attaque'],
  [/ in attack/gi, ' en attaque'],
  [/ won a coup franc /gi, ' obtient un coup franc '],
  [/ wins a coup franc /gi, ' obtient un coup franc '],
  [/The referee/gi, "L'arbitre"],
  [/Kick-?off/gi, 'Coup d’envoi'],
  [/\b(\d{1,3})['′’`]?\s*(?:[·•:\-–]\s*)?begins\b/gi, 'Coup d’envoi'],
  [/\bbegins\b/gi, 'Coup d’envoi'],
  [/second half/gi, 'deuxième mi-temps'],
  [/first half/gi, 'première mi-temps'],
  [/half[\s-]?time/gi, 'mi-temps'],
  [/full[\s-]?time/gi, 'fin du match'],
  [/corner kick/gi, 'corner'],
  [/free kick/gi, 'coup franc'],
  [/yellow card/gi, 'carton jaune'],
  [/red card/gi, 'carton rouge'],
  [/substitution/gi, 'changement'],
  [/possession/gi, 'possession'],
  [/dangerous attack/gi, 'attaque dangereuse'],
  [/attack\b/gi, 'attaque'],
  [/defense/gi, 'défense'],
  [/defensive third/gi, 'défense'],
  [/attacking third/gi, 'attaque'],
  [/great save/gi, 'bel arrêt'],
  [/save by/gi, 'arrêt de'],
  [/ is caught offside/gi, ' est hors-jeu'],
  [/offside/gi, 'hors-jeu'],
  [/underway/gi, 'lancé'],
  [/Assisted by /gi, 'Passe de '],
  [/right footed shot/gi, 'tir du droit'],
  [/left footed shot/gi, 'tir du gauche'],
  [/headed shot/gi, 'tête'],
  [/from the centre of the box/gi, 'depuis l’entrée de surface'],
  [/from the center of the box/gi, 'depuis l’entrée de surface'],
  [/from outside the box/gi, 'depuis l’extérieur de la surface'],
  [/from the right side of the box/gi, 'depuis la droite de la surface'],
  [/from the left side of the box/gi, 'depuis la gauche de la surface'],
  [/is blocked/gi, 'est contré'],
  [/is saved/gi, 'est arrêté'],
  [/Conceded by /gi, 'concédé par '],
  [/replaces /gi, 'remplace '],
  [/saved\.?/gi, 'arrêté.'],
  [/missed\.?/gi, 'raté.'],
  [/blocked\.?/gi, 'contré.'],
  [/ against /gi, ' contre '],
  [/ with /gi, ' avec '],
  [/ ends with /gi, ' se termine avec '],
]

/** Premiers jetons type « TYPE · joueur » (events SM). */
const LEADING_EVENT_TOKEN: Array<[RegExp, string]> = [
  [/^(KICKOFF|KICK_OFF|WHISTLE|BEGINS)\b/i, 'Coup d’envoi'],
  [/^(VAR[^·]*)/i, 'VAR'],
  [/^(CORNER)\b/i, 'Corner'],
  [/^(GOAL)\b/i, 'But'],
  [/^(YELLOWCARD|YELLOW_CARD)\b/i, 'Carton jaune'],
  [/^(REDCARD|RED_CARD)\b/i, 'Carton rouge'],
  [/^(SUBSTITUTION|SUB)\b/i, 'Changement'],
  [/^(OFFSIDE)\b/i, 'Hors-jeu'],
  [/^(FREE_KICK|FREEKICK)\b/i, 'Coup franc'],
  [/^(PENALTY)\b/i, 'Penalty'],
  [/^(THROW[_\s-]?IN)\b/i, 'Touche'],
  [/^(SHOT(?:OFFTARGET|ONTARGET|BLOCKED)?)\b/i, 'Tir'],
  [/^(PENALTY_MISSED|PENALTY_SAVED)\b/i, 'Penalty'],
]

function translateLeadingEventToken(s: string): string {
  const t = s.trim()
  if (!t) return t
  const dot = t.indexOf(' · ')
  if (dot === -1) {
    for (const [re, fr] of LEADING_EVENT_TOKEN) {
      if (re.test(t)) return t.replace(re, fr)
    }
    return t
  }
  const head = t.slice(0, dot)
  const tail = t.slice(dot)
  let nh = head
  for (const [re, fr] of LEADING_EVENT_TOKEN) {
    if (re.test(nh)) {
      nh = nh.replace(re, fr)
      break
    }
  }
  return nh + tail
}

function replaceNationNamesInText(s: string): string {
  let out = s
  for (const n of NATION_EN_TO_FR) {
    const re = new RegExp(`\\b${n.nameEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')
    out = out.replace(re, n.nameFr)
  }
  return out
}

function finalizeLiveTextFr(s: string): string {
  return replaceNationNamesInText(s)
    .replace(/\bcarton yellow\b/gi, 'carton jaune')
    .replace(/\bcarton red\b/gi, 'carton rouge')
    .replace(/\ben defense\b/gi, 'en défense')
    .replace(/\ben attack\b/gi, 'en attaque')
    .replace(/\bdefense\b/gi, 'défense')
    .replace(/\bbegins\b/gi, 'Coup d’envoi')
    // Doublons type « 90' Changement — Changement : … »
    .replace(/\b(changement|remplacement)\s*[—–:-]\s*\1\s*:?/gi, '$1 :')
    .replace(/\.\.$/, '.')
    .trim()
}

export function stillLooksEnglish(text: string): boolean {
  return /\b(the|and|after|before|awarded|corner|kick|foul|card|substitution|referee|goal|goals?|offside|penalty|attempt|saved|missed|blocked|concession|injury|stoppage|leading|ends|won|wins|defense|attack|underway|save|against|with|half|match|shown|beat|beating|begins|replaces|comes|conceded|footed|assisted|header|right-footed|left-footed|from)\b/i.test(
    text,
  )
}

/**
 * Texte brut commentaire / libellé event → français quand des motifs anglais connus sont détectés.
 */
export function translateSportMonksLiveTextToFr(raw: string): string {
  const stripped = stripSportMonksCommentPrefix(String(raw ?? '').trim())
  if (!stripped) return stripped

  const fromRules = applySentenceRules(stripped)
  if (fromRules !== stripped) return finalizeLiveTextFr(fromRules)

  const looksEn = stillLooksEnglish(stripped)

  let out = stripped
  if (looksEn) {
    for (const [re, rep] of INLINE_PHRASES) {
      out = out.replace(re, rep)
    }
  }
  out = translateLeadingEventToken(out)
  return finalizeLiveTextFr(out)
}
