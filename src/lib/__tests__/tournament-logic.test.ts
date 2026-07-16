import { describe, it, expect } from 'vitest';
import {
  parseSets,
  generateRoundRobin,
  calcStandings,
  calcStandingsBySport,
  calcStandingsRacket,
  getRoundName,
  getKnockoutRoundNames,
  generateKnockoutMatches,
  generateDirectKnockoutMatches,
} from '../tournament-logic';
import { Match } from '@/types/tournament';

// ─── Helper to create a Match object ───
function makeMatch(overrides: Partial<Match> & { team1: string; team2: string }): Match {
  return {
    id: `m-${overrides.team1}-${overrides.team2}`,
    tournament_id: 't1',
    category_id: 'c1',
    group_id: 'g1',
    type: 'group',
    round_index: null,
    match_index: 0,
    round_name: null,
    score1: null,
    score2: null,
    penalty1: null,
    penalty2: null,
    sets: null,
    best_of: null,
    played: false,
    winner: null,
    ...overrides,
  };
}

// ═══════════════════════════════════════
// 1. parseSets
// ═══════════════════════════════════════
describe('parseSets', () => {
  it('returns array as-is', () => {
    const input = [[11, 9], [8, 11], [11, 7]];
    expect(parseSets(input)).toEqual(input);
  });

  it('parses valid JSON string', () => {
    const json = '[[11,9],[8,11]]';
    expect(parseSets(json)).toEqual([[11, 9], [8, 11]]);
  });

  it('returns null for invalid JSON', () => {
    expect(parseSets('not-json')).toBeNull();
  });

  it('returns null for null/undefined', () => {
    expect(parseSets(null)).toBeNull();
    expect(parseSets(undefined)).toBeNull();
  });
});

// ═══════════════════════════════════════
// 2. generateRoundRobin
// ═══════════════════════════════════════
describe('generateRoundRobin', () => {
  it('generates correct number of matches for 4 teams', () => {
    const matches = generateRoundRobin(['A', 'B', 'C', 'D']);
    // C(4,2) = 6 matches
    expect(matches).toHaveLength(6);
  });

  it('generates correct number of matches for 5 teams (odd)', () => {
    const matches = generateRoundRobin(['A', 'B', 'C', 'D', 'E']);
    // C(5,2) = 10 matches
    expect(matches).toHaveLength(10);
  });

  it('every pair plays exactly once', () => {
    const teams = ['A', 'B', 'C', 'D'];
    const matches = generateRoundRobin(teams);

    const pairSet = new Set<string>();
    for (const m of matches) {
      const pair = [m.team1, m.team2].sort().join('-');
      expect(pairSet.has(pair)).toBe(false); // No duplicate
      pairSet.add(pair);
    }

    // All pairs covered: C(4,2) = 6
    expect(pairSet.size).toBe(6);
  });

  it('returns empty for less than 2 teams', () => {
    expect(generateRoundRobin(['A'])).toHaveLength(0);
    expect(generateRoundRobin([])).toHaveLength(0);
  });

  it('assigns round numbers starting from 1', () => {
    const matches = generateRoundRobin(['A', 'B', 'C', 'D']);
    const rounds = new Set(matches.map(m => m.round));
    expect(rounds.has(0)).toBe(false);
    expect(rounds.has(1)).toBe(true);
  });
});

// ═══════════════════════════════════════
// 3. calcStandings (football)
// ═══════════════════════════════════════
describe('calcStandings (football)', () => {
  const teams = ['A', 'B', 'C'];

  it('calculates points correctly: W=3, D=1, L=0', () => {
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 2, score2: 1, played: true }),  // A wins
      makeMatch({ team1: 'B', team2: 'C', score1: 1, score2: 1, played: true }),  // Draw
      makeMatch({ team1: 'A', team2: 'C', score1: 3, score2: 0, played: true }),  // A wins
    ];

    const standings = calcStandings(teams, matches);

    const sA = standings.find(s => s.team === 'A')!;
    const sB = standings.find(s => s.team === 'B')!;
    const sC = standings.find(s => s.team === 'C')!;

    expect(sA.pts).toBe(6); // 2 wins = 6pts
    expect(sA.won).toBe(2);
    expect(sA.gf).toBe(5);
    expect(sA.ga).toBe(1);
    expect(sA.gd).toBe(4);

    expect(sB.pts).toBe(1); // 1 draw = 1pt
    expect(sB.drawn).toBe(1);
    expect(sB.lost).toBe(1);

    expect(sC.pts).toBe(1); // 1 draw = 1pt
    expect(sC.lost).toBe(1);
  });

  it('sorts by pts > gd > gf', () => {
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 2, score2: 0, played: true }), // A: 3pts, gd+2
      makeMatch({ team1: 'B', team2: 'C', score1: 3, score2: 0, played: true }), // B: 3pts, gd+1 (3-2=1)
      makeMatch({ team1: 'A', team2: 'C', score1: 0, score2: 0, played: true }), // Draw
    ];

    const standings = calcStandings(teams, matches);
    // A: 4pts (3+1), B: 3pts, C: 1pt
    expect(standings[0].team).toBe('A');
    expect(standings[1].team).toBe('B');
    expect(standings[2].team).toBe('C');
  });

  it('ignores unplayed matches', () => {
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 2, score2: 1, played: true }),
      makeMatch({ team1: 'A', team2: 'C', score1: null, score2: null, played: false }),
    ];

    const standings = calcStandings(teams, matches);
    const sA = standings.find(s => s.team === 'A')!;
    expect(sA.played).toBe(1);
  });
});

// ═══════════════════════════════════════
// 4. calcStandingsRacket
// ═══════════════════════════════════════
describe('calcStandingsRacket', () => {
  const teams = ['X', 'Y', 'Z'];

  it('calculates wins=1pt, tracks sets and points', () => {
    const matches: Match[] = [
      makeMatch({
        team1: 'X', team2: 'Y',
        score1: 2, score2: 1,
        sets: [[11, 9], [8, 11], [11, 7]],
        winner: 'X', played: true,
      }),
    ];

    const standings = calcStandingsRacket(teams, matches);
    const sX = standings.find(s => s.team === 'X')!;
    const sY = standings.find(s => s.team === 'Y')!;

    expect(sX.pts).toBe(1);
    expect(sX.won).toBe(1);
    expect(sX.setsWon).toBe(2);
    expect(sX.setsLost).toBe(1);
    expect(sX.pointsWon).toBe(11 + 8 + 11); // 30
    expect(sX.pointsLost).toBe(9 + 11 + 7);  // 27

    expect(sY.pts).toBe(0);
    expect(sY.lost).toBe(1);
    expect(sY.setsWon).toBe(1);
    expect(sY.setsLost).toBe(2);
  });

  it('sorts by pts > set diff > point diff > points won', () => {
    const matches: Match[] = [
      makeMatch({
        team1: 'X', team2: 'Y',
        sets: [[11, 9], [11, 8]],
        winner: 'X', played: true,
      }),
      makeMatch({
        team1: 'Y', team2: 'Z',
        sets: [[11, 5], [11, 3]],
        winner: 'Y', played: true,
      }),
      makeMatch({
        team1: 'X', team2: 'Z',
        sets: [[11, 9], [11, 8]],
        winner: 'X', played: true,
      }),
    ];

    const standings = calcStandingsRacket(teams, matches);
    expect(standings[0].team).toBe('X'); // 2 wins
    expect(standings[1].team).toBe('Y'); // 1 win
    expect(standings[2].team).toBe('Z'); // 0 wins
  });
});

// ═══════════════════════════════════════
// 5. Tiebreakers
// ═══════════════════════════════════════
describe('Tiebreakers', () => {
  it('uses head-to-head when 2 teams tied on points (football)', () => {
    const teams = ['A', 'B', 'C'];
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 1, score2: 0, played: true }), // A beats B
      makeMatch({ team1: 'A', team2: 'C', score1: 0, score2: 3, played: true }), // C beats A
      makeMatch({ team1: 'B', team2: 'C', score1: 0, score2: 3, played: true }), // C beats B
    ];

    const standings = calcStandings(teams, matches);
    // C: 6pts, A: 3pts, B: 0pts — H2H: A beat B → A above B
    expect(standings[0].team).toBe('C');
    expect(standings[1].team).toBe('A');
    expect(standings[2].team).toBe('B');
  });

  it('falls back to GD when H2H is a draw (football)', () => {
    const teams = ['A', 'B', 'C'];
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 1, score2: 1, played: true }), // Draw
      makeMatch({ team1: 'A', team2: 'C', score1: 4, score2: 0, played: true }), // A wins big
      makeMatch({ team1: 'B', team2: 'C', score1: 1, score2: 0, played: true }), // B wins small
    ];

    const standings = calcStandings(teams, matches);
    // A: 4pts (gd: +4), B: 4pts (gd: 0). Same pts, H2H draw → GD tiebreak
    expect(standings[0].team).toBe('A');
    expect(standings[1].team).toBe('B');
  });

  it('marks tiedRank when 3+ teams fully tied', () => {
    const teams = ['A', 'B', 'C'];
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 1, score2: 0, played: true }),
      makeMatch({ team1: 'B', team2: 'C', score1: 1, score2: 0, played: true }),
      makeMatch({ team1: 'C', team2: 'A', score1: 1, score2: 0, played: true }),
    ];

    const standings = calcStandings(teams, matches);
    // All have 3pts, gd=0, gf=1 — fully tied
    expect(standings.every(s => s.pts === 3)).toBe(true);
    expect(standings.every(s => s.tiedRank === true)).toBe(true);
  });
});

// ═══════════════════════════════════════
// 6. getRoundName / getKnockoutRoundNames
// ═══════════════════════════════════════
describe('getRoundName', () => {
  it('returns correct Vietnamese round names', () => {
    expect(getRoundName(1)).toBe('Chung Kết');
    expect(getRoundName(2)).toBe('Bán Kết');
    expect(getRoundName(4)).toBe('Tứ Kết');
    expect(getRoundName(8)).toBe('Vòng 16');
  });
});

describe('getKnockoutRoundNames', () => {
  it('returns correct round sequence for 4 groups', () => {
    // 4 groups × 2 = 8 teams → QF, SF, F
    const rounds = getKnockoutRoundNames(4, 'group_knockout');
    expect(rounds).toEqual(['Tứ Kết', 'Bán Kết', 'Chung Kết']);
  });

  it('returns correct round sequence for 2 groups', () => {
    // 2 groups → 4 teams → SF, F
    const rounds = getKnockoutRoundNames(2, 'group_knockout');
    expect(rounds).toEqual(['Bán Kết', 'Chung Kết']);
  });

  it('handles knockout_only format', () => {
    const rounds = getKnockoutRoundNames(0, 'knockout_only', 8);
    expect(rounds).toEqual(['Tứ Kết', 'Bán Kết', 'Chung Kết']);
  });
});

// ═══════════════════════════════════════
// 7. generateKnockoutMatches / generateDirectKnockoutMatches
// ═══════════════════════════════════════
describe('generateKnockoutMatches', () => {
  it('generates correct bracket for 4 groups', () => {
    const qualified = [
      { team: 'A1', groupIdx: 0, rank: 1 },
      { team: 'A2', groupIdx: 0, rank: 2 },
      { team: 'B1', groupIdx: 1, rank: 1 },
      { team: 'B2', groupIdx: 1, rank: 2 },
      { team: 'C1', groupIdx: 2, rank: 1 },
      { team: 'C2', groupIdx: 2, rank: 2 },
      { team: 'D1', groupIdx: 3, rank: 1 },
      { team: 'D2', groupIdx: 3, rank: 2 },
    ];

    const { roundMatches } = generateKnockoutMatches(qualified, 4);

    // 4 QF + 2 SF + 1 F = 7 matches
    expect(roundMatches).toHaveLength(7);

    const qf = roundMatches.filter(m => m.roundIndex === 0);
    const sf = roundMatches.filter(m => m.roundIndex === 1);
    const f = roundMatches.filter(m => m.roundIndex === 2);

    expect(qf).toHaveLength(4);
    expect(sf).toHaveLength(2);
    expect(f).toHaveLength(1);

    // QF teams should be populated
    qf.forEach(m => {
      expect(m.team1).not.toBeNull();
      expect(m.team2).not.toBeNull();
    });

    // SF and F should have null teams (TBD)
    sf.forEach(m => {
      expect(m.team1).toBeNull();
      expect(m.team2).toBeNull();
    });

    // Cross-group: 1st vs 2nd from different groups
    qf.forEach(m => {
      expect(m.team1).not.toBe(m.team2);
    });
  });
});

describe('generateDirectKnockoutMatches', () => {
  it('generates seeded bracket for 8 teams', () => {
    const teams = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'];
    const { roundMatches } = generateDirectKnockoutMatches(teams);

    // 4 QF + 2 SF + 1 F = 7
    expect(roundMatches).toHaveLength(7);

    const qf = roundMatches.filter(m => m.roundIndex === 0);
    // Seeded: 1v8, 2v7, 3v6, 4v5
    expect(qf[0]).toMatchObject({ team1: 'S1', team2: 'S8' });
    expect(qf[1]).toMatchObject({ team1: 'S2', team2: 'S7' });
    expect(qf[2]).toMatchObject({ team1: 'S3', team2: 'S6' });
    expect(qf[3]).toMatchObject({ team1: 'S4', team2: 'S5' });
  });

  it('pads to power of 2 with byes for 6 teams', () => {
    const teams = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'];
    const { roundMatches } = generateDirectKnockoutMatches(teams);

    const firstRound = roundMatches.filter(m => m.roundIndex === 0);
    // 8 slots → 4 first-round matches
    expect(firstRound).toHaveLength(4);

    // Last 2 positions are byes (null)
    const byeMatches = firstRound.filter(m => m.team1 === null || m.team2 === null);
    expect(byeMatches.length).toBe(2);
  });
});

// ═══════════════════════════════════════
// 8. calcStandingsBySport delegation
// ═══════════════════════════════════════
describe('calcStandingsBySport', () => {
  it('delegates to football standings for sport="football"', () => {
    const teams = ['A', 'B'];
    const matches: Match[] = [
      makeMatch({ team1: 'A', team2: 'B', score1: 2, score2: 0, played: true }),
    ];

    const standings = calcStandingsBySport(teams, matches, 'football');
    expect(standings[0].team).toBe('A');
    expect(standings[0].pts).toBe(3); // Football: win = 3pts
  });

  it('delegates to racket standings for sport="racket"', () => {
    const teams = ['A', 'B'];
    const matches: Match[] = [
      makeMatch({
        team1: 'A', team2: 'B',
        sets: [[11, 5], [11, 3]],
        winner: 'A', played: true,
      }),
    ];

    const standings = calcStandingsBySport(teams, matches, 'racket');
    expect(standings[0].team).toBe('A');
    expect(standings[0].pts).toBe(1); // Racket: win = 1pt
  });
});
