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
  forcePairByDay: {},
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

  it('lundi : Chelsea–Liverpool mardi en gros bloc, PSG samedi dans Ton club', () => {
    const now = new Date('2026-11-23T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'psg-tfc',
          competitionId: 'ligue-1',
          kickoffAt: '2026-11-28T20:00:00.000Z',
          status: 'upcoming',
          home: 'psg',
          away: 'toulouse',
        }),
        match({
          id: 'che-liv',
          competitionId: 'epl',
          kickoffAt: '2026-11-24T20:00:00.000Z',
          status: 'upcoming',
          home: 'che',
          away: 'liv',
        }),
      ],
      now,
      editorial,
    )
    expect(board.featured?.id).toBe('che-liv')
    expect(board.clubMatch?.id).toBe('psg-tfc')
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
    expect(board.featured).toBeNull()
    expect(board.clubMatch?.id).toBe('om-rennes')
  })

  it('invité : Chelsea–Liverpool reste l’affiche, même le jour d’un L1 moyen', () => {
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
    expect(board.weekChocs.map((m) => m.id)).toContain('che-liv')
  })

  it('même samedi : Chelsea–Liverpool 13h30 devant Lille–Auxerre, invité ou clubs de cœur', () => {
    const now = new Date('2026-12-05T12:00:00+01:00')
    const matches = [
      match({
        id: 'lille-aux',
        competitionId: 'ligue-1',
        kickoffAt: '2026-12-05T16:00:00.000Z',
        status: 'upcoming',
        home: 'lille',
        away: 'auxerre',
      }),
      match({
        id: 'che-liv',
        competitionId: 'epl',
        kickoffAt: '2026-12-05T12:30:00.000Z',
        status: 'upcoming',
        home: 'che',
        away: 'liv',
      }),
    ]
    expect(pickTalkFootHomeBoard(matches, now, editorial).featured?.id).toBe('che-liv')
    expect(pickTalkFootHomeBoard(matches, now, editorial, ['psg', 'liv', 'milan']).featured?.id).toBe(
      'che-liv',
    )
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

  it('soirée UEL Lens : l’affiche de la semaine reste PSG en LDC', () => {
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
    expect(board.featured?.id).toBe('psg-roma')
    expect(board.clubMatch?.id).toBe('psg-roma')
    expect(board.multiplex?.id).toBe('m-mux-uel-2026-11-24')
    expect(isTalkFootFeaturedMatch('psg-roma', matches, [], now)).toBe(true)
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

  it('force Villa–PSG lundi même si le match est mardi', () => {
    const now = new Date('2026-12-07T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'ol-om',
          competitionId: 'ligue-1',
          kickoffAt: '2026-12-13T20:00:00.000Z',
          status: 'upcoming',
          home: 'lyon',
          away: 'om',
        }),
        match({
          id: 'avl-psg',
          competitionId: 'ucl',
          kickoffAt: '2026-12-08T21:00:00+01:00',
          status: 'upcoming',
          home: 'avl',
          away: 'psg',
        }),
      ],
      now,
      { ...editorial, forcePairByDay: { '2026-12-07': ['avl', 'psg'] } },
    )
    expect(board.featured?.id).toBe('avl-psg')
    expect(board.clubMatch?.id).toBe('avl-psg')
  })

  it('semaine C1 : classer par intérêt, pas Viking–Feyenoord devant Arsenal–Real', () => {
    const now = new Date('2026-12-07T12:00:00+01:00')
    const board = pickTalkFootHomeBoard(
      [
        match({
          id: 'avl-psg',
          competitionId: 'ucl',
          kickoffAt: '2026-12-08T21:00:00+01:00',
          status: 'upcoming',
          home: 'avl',
          away: 'psg',
        }),
        match({
          id: 'ol-om',
          competitionId: 'ligue-1',
          kickoffAt: '2026-12-13T20:00:00.000Z',
          status: 'upcoming',
          home: 'lyon',
          away: 'om',
        }),
        match({
          id: 'viking-fey',
          competitionId: 'uel',
          kickoffAt: '2026-12-09T18:45:00.000Z',
          status: 'upcoming',
          home: 'viking',
          away: 'feyenoord',
        }),
        match({
          id: 'vil-sabah',
          competitionId: 'ucl',
          kickoffAt: '2026-12-09T18:45:00.000Z',
          status: 'upcoming',
          home: 'villarreal',
          away: 'sabah',
        }),
        match({
          id: 'ars-rma',
          competitionId: 'ucl',
          kickoffAt: '2026-12-10T21:00:00+01:00',
          status: 'upcoming',
          home: 'ars',
          away: 'rma',
        }),
        match({
          id: 'fcb-mci',
          competitionId: 'ucl',
          kickoffAt: '2026-12-10T21:00:00+01:00',
          status: 'upcoming',
          home: 'fcb',
          away: 'mci',
        }),
        match({
          id: 'bvb-inter',
          competitionId: 'ucl',
          kickoffAt: '2026-12-09T21:00:00+01:00',
          status: 'upcoming',
          home: 'bvb',
          away: 'inter',
        }),
        match({
          id: 'liv-porto',
          competitionId: 'ucl',
          kickoffAt: '2026-12-09T21:00:00+01:00',
          status: 'upcoming',
          home: 'liv',
          away: 'porto',
        }),
        match({
          id: 'lens-bodo',
          competitionId: 'uel',
          kickoffAt: '2026-12-10T21:00:00+01:00',
          status: 'upcoming',
          home: 'lens',
          away: 'bodo',
        }),
      ],
      now,
      { ...editorial, forcePairByDay: { '2026-12-07': ['avl', 'psg'] } },
    )
    const ids = board.weekChocs.map((m) => m.id)
    expect(ids).toEqual(['ars-rma', 'fcb-mci', 'bvb-inter', 'liv-porto', 'ol-om'])
    expect(ids).not.toContain('lens-bodo')
    expect(ids).not.toContain('viking-fey')
    expect(ids).not.toContain('vil-sabah')
    expect(ids).not.toContain('avl-psg')
    expect(board.frenchInEurope.map((m) => m.id)).toEqual(['lens-bodo'])
  })
})

describe('isTalkFootFeaturedMatch', () => {
  it('ouvre Villa–PSG dès le 1er rendu même avec ids SportMonks', () => {
    const now = new Date('2026-12-07T10:30:00+01:00')
    const m: Match = {
      id: 'sm-avl-psg',
      kickoffAt: '2026-12-08T21:00:00+01:00',
      status: 'upcoming',
      competition: { id: 'ucl', name: 'Ligue des champions', shortName: 'C1' },
      home: {
        id: '15',
        name: 'Aston Villa',
        shortName: 'Villa',
        sportMonksTeamId: 15,
        colors: { primary: '#670E36', secondary: '#95BFE5' },
      },
      away: {
        id: '591',
        name: 'Paris Saint-Germain',
        shortName: 'PSG',
        sportMonksTeamId: 591,
        colors: { primary: '#1b1f3a', secondary: '#e11d48' },
      },
    }
    expect(isTalkFootFeaturedMatch(m.id, [], ['psg'], now, m)).toBe(true)
  })
})
