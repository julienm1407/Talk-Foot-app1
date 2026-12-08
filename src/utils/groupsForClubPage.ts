import type { SupporterGroup } from '../types/group'

/** Uniquement les tribunes explicitement rattachées au club (pas de fallback ligue). */
function pickGroupsForTeam(teamId: string, allGroups: SupporterGroup[]): SupporterGroup[] {
  return allGroups.filter((g) => g.fanTags?.clubIds?.includes(teamId))
}

const sortByIntensity = (list: SupporterGroup[]) => [...list].sort((a, b) => b.intensity - a.intensity)

/**
 * Tous les groupes rattachés au club (même règles que l’encart,
 * sans limite de carte — comptage tribunes / liens hub).
 */
export function getAllGroupsForClub(teamId: string, allGroups: SupporterGroup[]): SupporterGroup[] {
  return sortByIntensity(pickGroupsForTeam(teamId, allGroups))
}

/** Nombre réel de tribunes = somme des canaux (chaque canal = une tribune) sur ces groupes. */
export function countSalonChannelsForClub(teamId: string, allGroups: SupporterGroup[]): number {
  return getAllGroupsForClub(teamId, allGroups).reduce(
    (sum, g) => sum + (Array.isArray(g.channels) ? g.channels.length : 0),
    0,
  )
}

/**
 * Groupes / tribunes à montrer sur la page club : uniquement ceux tagués au `teamId`.
 * Si aucun, la page affiche un CTA pour créer la première tribune du club.
 */
export function getGroupsForClubPage(teamId: string, allGroups: SupporterGroup[], limit = 6): SupporterGroup[] {
  return getAllGroupsForClub(teamId, allGroups).slice(0, limit)
}
