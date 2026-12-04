import { describe, expect, it } from 'vitest'
import type { Match } from '../types/match'
import {
  isTalkFootFeaturedMatch,
  isTalkFootMatchToday,
  pickTalkFootHomeBoard,
  pickTalkFootMatchOfTheDay,
} from './talkFootMatchOfTheDay'
import type { TalkFootEditorialResolved } from './talkFootEditorialStore'

function match(partial: {
  id: string
  competitionId: string
  kickoffAt: string
  status: Match['status']
  home?: string
  away?: string
}): Match {
  const home = partial.home ?? 'home'
  const away = partial.away ?? 'away'
  return {
    id: partial.id,
    kickoffAt: partial.kickoffAt,
    status: partial.status,
    competition: { id: partial.competitionId, name: partial.competitionId, shortName: partial.competitionId },
    home: { id: home, name: home, shortName: home, colors: { primary: '#000', secondary: '#fff' } },
    away: { id: away, name: away, shortName: away, colors: { primary: '#000', secondary: '#fff' } },
  } as Match
}

const editorial: TalkFootEditorialResolved = {
  chocPairs: [
    ['psg', 'om'],
    ['lille', 'lens'],
  ],
  top5Ids: ['psg', 'om', 'monaco', 'lille', 'lyon'],
  forceByDay: {},
}

describe('pickTalkFootHomeBoard', () => {
  it('priorité 1 : PSG du jour, choc L1 dans Ce soir aussi', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'om-lyon',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-23T19:00:00.000Z',
          status: 'upcoming',
          home: 'om',
          away: 'lyon',
        }),
        match({
          id: 'psg-roma',
          competitionId: 'ucl',
          kickoffAt: '2026-11-23T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'roma',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('psg-roma')
    expect(board.alsoTonight.map((m) => m.id)).toEqual(['om-lyon'])
  })

  it('soirée LDC : affiche City–Liverpool devant OL–Bayern', () => {
    const now = new Date('2026-11-24T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'city-liv',
          competitionId: 'ucl',
          kickoffAt: '2026-11-24T20:00:00.000Z',
          status: 'upcoming',
          home: 'mci',
          away: 'liv',
        }),
        match({
          id: 'lyon-bayern',
          competitionId: 'ucl',
          kickoffAt: '2026-11-24T20:00:00.000Z',
          status: 'upcoming',
          home: 'lyon',
          away: 'bayern',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('city-liv')
    expect(board.multiplex?.id).toBe('m-mux-ucl-2026-11-24')
    expect(board.multiplex?.matches.map((m) => m.id).sort()).toEqual(['city-liv', 'lyon-bayern'])
  })

  it('affiche live (Inter–Juve) devant un L1 quelconque le même jour', () => {
    const now = new Date('2026-11-23T16:00:00+01:00')
    const picked = pickTalkFootMatchOfTheDay(
      [
        match({
          id: 'aux-tro',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-23T20:00:00.000Z',
          status: 'upcoming',
          home: 'auxerre',
          away: 'troyes',
        }),
        match({
          id: 'inter-juve',
          competitionId: 'serie-a',
          kickoffAt: '2026-11-23T18:00:00.000Z',
          status: 'live',
          home: 'inter',
          away: 'juve',
        }),
      ],
      [],
      now,
    )
    expect(picked?.id).toBe('inter-juve')
  })

  it('OM Ligue 1 avant OL en Conference', () => {
    const now = new Date('2026-11-27T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'ol-lsk',
          competitionId: 'uecl',
          kickoffAt: '2026-11-27T18:00:00.000Z',
          status: 'upcoming',
          home: 'lyon',
          away: 'lillestrom',
        }),
        match({
          id: 'om-rennes',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-27T21:00:00.000Z',
          status: 'upcoming',
          home: 'om',
          away: 'rennes',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('om-rennes')
    expect(board.alsoTonight.map((m) => m.id)).not.toContain('ol-lsk')
  })

  it('prend un choc Ligue 1 (top 5) comme Match Talk Foot', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'monaco-lille',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-23T20:00:00.000Z',
          status: 'upcoming',
          home: 'monaco',
          away: 'lille',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('monaco-lille')
  })

  it('force manuel du jour', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'psg-l1',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-23T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'nantes',
        }),
        match({
          id: 'force-me',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-23T17:00:00.000Z',
          status: 'upcoming',
          home: 'auxerre',
          away: 'troyes',
        }),
      ],
      now,
      { ...editorial, forceByDay: { '2026-11-23': 'force-me' } },
    )
    expect(board.featured?.id).toBe('force-me')
  })

  it('lundi : Chelsea–Liverpool plus tard dans la semaine, pas PSG–Toulouse vendredi', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'psg-tfc',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-27T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'toulouse',
        }),
        match({
          id: 'che-liv',
          competitionId: 'epl',
          kickoffAt: '2026-11-28T12:30:00.000Z',
          status: 'upcoming',
          home: 'che',
          away: 'liv',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('che-liv')
    expect(board.weekMatch?.id).toBe('che-liv')
  })

  it('club de cœur OM : son match de la semaine, pas le PSG', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'psg-tfc',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-27T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'toulouse',
        }),
        match({
          id: 'om-rennes',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-29T20:00:00.000Z',
          status: 'upcoming',
          home: 'om',
          away: 'rennes',
        }),
      ],
      now,
      editorial,
      ['om'],
    )
    expect(board.featured?.id).toBe('om-rennes')
    expect(board.weekMatch?.id).toBe('om-rennes')
  })

  it('le vendredi de PSG–Toulouse : c’est le match du jour', () => {
    const now = new Date('2026-11-27T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'psg-tfc',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-27T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'toulouse',
        }),
        match({
          id: 'che-liv',
          competitionId: 'epl',
          kickoffAt: '2026-11-28T12:30:00.000Z',
          status: 'upcoming',
          home: 'che',
          away: 'liv',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('psg-tfc')
  })

  it('mercredi : Barça–Atlético du jour', () => {
    const now = new Date('2026-11-25T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'fcb-atl',
          competitionId: 'laliga',
          kickoffAt: '2026-11-25T20:00:00.000Z',
          status: 'upcoming',
          home: 'fcb',
          away: 'atleti',
        }),
        match({
          id: 'psg-tfc',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-27T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'toulouse',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('fcb-atl')
  })

  it('le jour d’un club L1 en Europe : Match du jour, PSG reste match de la semaine', () => {
    const now = new Date('2026-11-24T12:00:00+01:00')
    const matches = [
      match({
        id: 'leipzig-lens',
        competitionId: 'uel',
        kickoffAt: '2026-11-24T20:00:00.000Z',
        status: 'upcoming',
        home: 'leipzig',
        away: 'lens',
      }),
      match({
        id: 'psg-roma',
        competitionId: 'ucl',
        kickoffAt: '2026-11-25T20:00:00.000Z',
        status: 'upcoming',
        home: 'psg',
        away: 'roma',
      }),
    ]
    const board = pickTalkFootHomeBoard(matches, now, editorial)
    expect(board.featured?.id).toBe('leipzig-lens')
    expect(board.weekMatch?.id).toBe('psg-roma')
    // jour J Lens : hero du jour ; PSG UCL reste l’affiche de la semaine
    expect(isTalkFootFeaturedMatch('psg-roma', matches, [], now)).toBe(true)
    expect(isTalkFootFeaturedMatch('leipzig-lens', matches, [], now)).toBe(true)
  })

  it('semaine : prochain PSG si rien aujourd’hui', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const picked = pickTalkFootMatchOfTheDay(
      [
        match({
          id: 'psg-roma',
          competitionId: 'ucl',
          kickoffAt: '2026-11-25T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'roma',
        }),
      ],
      [],
      now,
    )
    expect(picked?.id).toBe('psg-roma')
    expect(isTalkFootMatchToday(picked!, now)).toBe(false)
  })
})
