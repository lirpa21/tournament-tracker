import { Match, Standings, SportType } from '@/types/tournament';

/**
 * Safely parse sets data (could be array or JSON string)
 */
export function parseSets(sets: unknown): number[][] | null {
  if (!sets) return null;
  if (Array.isArray(sets)) return sets;
  if (typeof sets === 'string') {
    try {
      const parsed = JSON.parse(sets);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* ignore */ }
  }
  return null;
}

/**
 * Generate round-robin matches for a group of teams
 */
export function generateRoundRobin(teams: string[]): { team1: string; team2: string; round: number }[] {
  const matches: { team1: string; team2: string; round: number }[] = [];
  const n = teams.length;
  if (n < 2) return matches;

  // Circle method for round-robin scheduling
  // If odd number of teams, add a BYE placeholder
  const list = [...teams];
  const hasBye = n % 2 !== 0;
  if (hasBye) list.push('__BYE__');

  const totalTeams = list.length;
  const numRounds = totalTeams - 1;
  const half = totalTeams / 2;

  // Circle method generates matches including __BYE__ matches
  // We need to track full schedule (with BYE) for reordering, but only output real matches
  const fullRoundMatches = new Map<number, { team1: string; team2: string }[]>();
  for (let round = 0; round < numRounds; round++) {
    const rm: { team1: string; team2: string }[] = [];
    for (let i = 0; i < half; i++) {
      const home = i === 0 ? list[0] : list[((round + i - 1) % (totalTeams - 1)) + 1];
      const away = list[((round + (totalTeams - 1) - i - 1) % (totalTeams - 1)) + 1];
      rm.push({ team1: home, team2: away });
    }
    fullRoundMatches.set(round, rm);
  }

  // Reorder rounds so team[0] faces opponents in original team list order
  const firstTeam = teams[0];
  const opponents = (hasBye ? [...teams.slice(1), '__BYE__'] : teams.slice(1));
  const roundOrder: number[] = [];

  for (const opp of opponents) {
    for (const [roundIdx, rm] of fullRoundMatches) {
      if (roundOrder.includes(roundIdx)) continue;
      const hasMatch = rm.some(m =>
        (m.team1 === firstTeam && m.team2 === opp) ||
        (m.team2 === firstTeam && m.team1 === opp)
      );
      if (hasMatch) {
        roundOrder.push(roundIdx);
        break;
      }
    }
  }

  // Assign new round numbers, filtering out BYE matches
  roundOrder.forEach((origRound, newIdx) => {
    const rm = fullRoundMatches.get(origRound)!;
    rm.forEach(m => {
      if (m.team1 === '__BYE__' || m.team2 === '__BYE__') return; // skip BYE
      matches.push({ team1: m.team1, team2: m.team2, round: newIdx + 1 });
    });
  });

  // For 5+ teams, optimize the order so no team plays two consecutive matches
  // (For 4 teams, it's mathematically impossible — every non-conflicting match pair
  //  forms a perfect matching with only 3 disjoint edges, no Hamiltonian path exists)
  if (n >= 5) {
    return optimizeScheduleOrder(matches);
  }

  return matches;
}

/**
 * Reorder matches so no team plays two consecutive matches,
 * AND distribute rest gaps as fairly as possible across all teams.
 *
 * Scoring: for each team, compute gaps between consecutive matches.
 * Ideal gap = totalRest / numGaps (e.g. 2.0 for 5 teams in 10 matches).
 * Score = Σ (gap - idealGap)² across all teams. Lower = fairer.
 *
 * Uses backtracking DFS to enumerate valid orderings and keeps the best.
 * Caps exploration at MAX_NODES to stay fast for larger groups.
 */
export function optimizeScheduleOrder(
  pairs: { team1: string; team2: string; round: number }[]
): { team1: string; team2: string; round: number }[] {
  const total = pairs.length;
  if (total <= 2) return pairs;

  // Collect all teams
  const teamSet = new Set<string>();
  pairs.forEach(p => { teamSet.add(p.team1); teamSet.add(p.team2); });
  const teams = [...teamSet];
  const numTeams = teams.length;

  // Each team plays (numTeams - 1) matches out of total
  const matchesPerTeam = numTeams - 1;
  const idealGap = (total - matchesPerTeam) / Math.max(matchesPerTeam - 1, 1);

  // Check if two matches conflict (share a team)
  const conflicts = (a: number, b: number): boolean => {
    const pa = pairs[a], pb = pairs[b];
    return pa.team1 === pb.team1 || pa.team1 === pb.team2
        || pa.team2 === pb.team1 || pa.team2 === pb.team2;
  };

  // Precompute: which teams are in each match (as indices)
  const teamIdx = new Map<string, number>();
  teams.forEach((t, i) => teamIdx.set(t, i));
  const matchTeams: [number, number][] = pairs.map(p => [teamIdx.get(p.team1)!, teamIdx.get(p.team2)!]);

  // Score a complete ordering — lower is better (fairer gaps)
  // Two-level scoring:
  //   primary: sum of (gap - idealGap)² across all gaps (minimize total deviation)
  //   secondary: max(teamGapSum) - min(teamGapSum) (spread unfairness evenly between teams)
  // Combined: primary * 1000 + secondary
  function scoreSolution(order: number[]): number {
    const positions: number[][] = Array.from({ length: numTeams }, () => []);
    order.forEach((mIdx, pos) => {
      const [t1, t2] = matchTeams[mIdx];
      positions[t1].push(pos);
      positions[t2].push(pos);
    });

    let primary = 0;
    const teamGapSums: number[] = [];
    for (let t = 0; t < numTeams; t++) {
      const pos = positions[t];
      let teamSum = 0;
      for (let i = 1; i < pos.length; i++) {
        const gap = pos[i] - pos[i - 1] - 1;
        primary += (gap - idealGap) * (gap - idealGap);
        teamSum += gap;
      }
      teamGapSums.push(teamSum);
    }
    const secondary = Math.max(...teamGapSums) - Math.min(...teamGapSums);
    return primary * 1000 + secondary;
  }

  // Multi-start backtracking: try each match as first, DFS from there
  let bestScore = Infinity;
  let bestResult: number[] | null = null;
  const MAX_NODES_PER_START = Math.max(2000, Math.floor(50000 / total));

  for (let startIdx = 0; startIdx < total; startIdx++) {
    const used = new Array(total).fill(false);
    const result: number[] = [];
    let nodesExplored = 0;

    function solve(): void {
      if (nodesExplored >= MAX_NODES_PER_START) return;

      if (result.length === total) {
        nodesExplored++;
        const score = scoreSolution(result);
        if (score < bestScore) {
          bestScore = score;
          bestResult = [...result];
        }
        return;
      }

      for (let i = 0; i < total; i++) {
        if (nodesExplored >= MAX_NODES_PER_START) return;
        if (used[i]) continue;
        if (result.length > 0 && conflicts(result[result.length - 1], i)) continue;

        used[i] = true;
        result.push(i);
        solve();
        result.pop();
        used[i] = false;
      }
    }

    // Start with this match
    used[startIdx] = true;
    result.push(startIdx);
    solve();

    // Early exit if perfect score found
    if (bestScore === 0) break;
  }

  if (bestResult) {
    const finalResult = bestResult as number[];

    // Greedy round assignment: ensure no team plays twice in the same round
    const roundAssignments: number[] = [];
    let currentRound = 1;
    let teamsInRound = new Set<string>();

    for (const idx of finalResult) {
      const m = pairs[idx];
      // If either team already plays in this round, start a new round
      if (teamsInRound.has(m.team1) || teamsInRound.has(m.team2)) {
        currentRound++;
        teamsInRound = new Set();
      }
      teamsInRound.add(m.team1);
      teamsInRound.add(m.team2);
      roundAssignments.push(currentRound);
    }

    return finalResult.map((idx, i) => ({
      ...pairs[idx],
      round: roundAssignments[i],
    }));
  }

  // Fallback: return original order
  return pairs;
}

/**
 * Calculate standings based on sport type
 */
export function calcStandingsBySport(teams: string[], matches: Match[], sportType: SportType): Standings[] {
  if (sportType === 'racket') {
    return calcStandingsRacket(teams, matches);
  }
  return calcStandings(teams, matches);
}

/**
 * Calculate group standings for FOOTBALL
 */
export function calcStandings(teams: string[], matches: Match[]): Standings[] {
  const stats: Record<string, Standings> = {};
  teams.forEach(team => {
    stats[team] = { team, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0, tiedRank: false };
  });

  matches.forEach(m => {
    if (!m.played || m.score1 === null || m.score2 === null || !m.team1 || !m.team2) return;
    const s1 = stats[m.team1];
    const s2 = stats[m.team2];
    if (!s1 || !s2) return;

    s1.played++; s2.played++;
    s1.gf += m.score1; s1.ga += m.score2;
    s2.gf += m.score2; s2.ga += m.score1;

    if (m.score1 > m.score2) {
      s1.won++; s1.pts += 3;
      s2.lost++;
    } else if (m.score1 < m.score2) {
      s2.won++; s2.pts += 3;
      s1.lost++;
    } else {
      s1.drawn++; s2.drawn++;
      s1.pts++; s2.pts++;
    }
  });

  Object.values(stats).forEach(s => { s.gd = s.gf - s.ga; });

  const sorted = Object.values(stats).sort((a, b) =>
    b.pts - a.pts || b.gd - a.gd || b.gf - a.gf
  );

  return applyTiebreakers(sorted, matches, 'football');
}

/**
 * Calculate group standings for RACKET sports (pickleball, badminton, table tennis)
 * Points: Win = 1, Loss = 0, No draws
 * Columns: TR, T, B, ST (sets thắng), SB (sets bại), HS (hiệu số séc), Đ
 */
export function calcStandingsRacket(teams: string[], matches: Match[]): Standings[] {
  const stats: Record<string, Standings> = {};
  teams.forEach(team => {
    stats[team] = {
      team, played: 0, won: 0, drawn: 0, lost: 0,
      gf: 0, ga: 0, gd: 0, pts: 0,
      setsWon: 0, setsLost: 0, pointsWon: 0, pointsLost: 0,
      tiedRank: false,
    };
  });

  matches.forEach(m => {
    if (!m.played || !m.team1 || !m.team2) return;
    const s1 = stats[m.team1];
    const s2 = stats[m.team2];
    if (!s1 || !s2) return;

    s1.played++; s2.played++;

    // Count sets and points from sets data
    const setsData = parseSets(m.sets);
    if (setsData) {
      let sets1 = 0, sets2 = 0;
      setsData.forEach((set: number[]) => {
        if (set.length === 2) {
          s1.pointsWon = (s1.pointsWon || 0) + set[0];
          s1.pointsLost = (s1.pointsLost || 0) + set[1];
          s2.pointsWon = (s2.pointsWon || 0) + set[1];
          s2.pointsLost = (s2.pointsLost || 0) + set[0];
          if (set[0] > set[1]) sets1++;
          else if (set[1] > set[0]) sets2++;
        }
      });
      s1.setsWon = (s1.setsWon || 0) + sets1;
      s1.setsLost = (s1.setsLost || 0) + sets2;
      s2.setsWon = (s2.setsWon || 0) + sets2;
      s2.setsLost = (s2.setsLost || 0) + sets1;
    }

    // Determine winner (racket: always has a winner)
    if (m.winner === m.team1) {
      s1.won++; s1.pts += 1;
      s2.lost++;
    } else if (m.winner === m.team2) {
      s2.won++; s2.pts += 1;
      s1.lost++;
    }
  });

  // Set diff = setsWon - setsLost (stored in gd for sorting compatibility)
  Object.values(stats).forEach(s => {
    s.gd = (s.setsWon || 0) - (s.setsLost || 0);
    s.gf = s.setsWon || 0;
    s.ga = s.setsLost || 0;
  });

  const sorted = Object.values(stats).sort((a, b) => {
    const ptsDiffA = (a.pointsWon || 0) - (a.pointsLost || 0);
    const ptsDiffB = (b.pointsWon || 0) - (b.pointsLost || 0);
    return b.pts - a.pts || b.gd - a.gd || ptsDiffB - ptsDiffA || (b.pointsWon || 0) - (a.pointsWon || 0);
  });

  return applyTiebreakers(sorted, matches, 'racket');
}

/**
 * Apply tiebreaker rules to sorted standings
 */
function applyTiebreakers(sorted: Standings[], matches: Match[], sport: SportType): Standings[] {
  const result: Standings[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j < sorted.length && sorted[j].pts === sorted[i].pts) j++;
    const tiedGroup = sorted.slice(i, j);

    if (tiedGroup.length === 2) {
      const [teamA, teamB] = tiedGroup;
      const h2h = getHeadToHead(teamA.team, teamB.team, matches);

      if (h2h > 0) {
        result.push(teamA, teamB);
      } else if (h2h < 0) {
        result.push(teamB, teamA);
      } else {
        // H2H draw/not played → check secondary criteria
        if (teamA.gd !== teamB.gd) {
          result.push(teamA.gd > teamB.gd ? teamA : teamB, teamA.gd > teamB.gd ? teamB : teamA);
        } else {
          // For racket: point diff (HSĐ) → points won (ĐT)
          // For football: goals for (BT)
          if (sport === 'racket') {
            const aDiff = (teamA.pointsWon || 0) - (teamA.pointsLost || 0);
            const bDiff = (teamB.pointsWon || 0) - (teamB.pointsLost || 0);
            if (aDiff !== bDiff) {
              result.push(aDiff > bDiff ? teamA : teamB, aDiff > bDiff ? teamB : teamA);
            } else if ((teamA.pointsWon || 0) !== (teamB.pointsWon || 0)) {
              result.push((teamA.pointsWon || 0) > (teamB.pointsWon || 0) ? teamA : teamB, (teamA.pointsWon || 0) > (teamB.pointsWon || 0) ? teamB : teamA);
            } else {
              teamA.tiedRank = true;
              teamB.tiedRank = true;
              result.push(teamA, teamB);
            }
          } else {
            if (teamA.gf !== teamB.gf) {
              result.push(teamA.gf > teamB.gf ? teamA : teamB, teamA.gf > teamB.gf ? teamB : teamA);
            } else {
              teamA.tiedRank = true;
              teamB.tiedRank = true;
              result.push(teamA, teamB);
            }
          }
        }
      }
    } else if (tiedGroup.length >= 3) {
      for (let k = 0; k < tiedGroup.length - 1; k++) {
        const sameGd = tiedGroup[k].gd === tiedGroup[k + 1].gd;
        let sameSecondary: boolean;
        if (sport === 'racket') {
          const diffK = (tiedGroup[k].pointsWon || 0) - (tiedGroup[k].pointsLost || 0);
          const diffK1 = (tiedGroup[k + 1].pointsWon || 0) - (tiedGroup[k + 1].pointsLost || 0);
          sameSecondary = diffK === diffK1 && (tiedGroup[k].pointsWon || 0) === (tiedGroup[k + 1].pointsWon || 0);
        } else {
          sameSecondary = tiedGroup[k].gf === tiedGroup[k + 1].gf;
        }
        if (sameGd && sameSecondary) {
          tiedGroup[k].tiedRank = true;
          tiedGroup[k + 1].tiedRank = true;
        }
      }
      result.push(...tiedGroup);
    } else {
      result.push(...tiedGroup);
    }
    i = j;
  }
  return result;
}

/**
 * Get head-to-head result between two teams
 * Returns positive if teamA won, negative if teamB won, 0 if draw or no match
 */
function getHeadToHead(teamA: string, teamB: string, matches: Match[]): number {
  for (const m of matches) {
    if (!m.played || m.score1 === null || m.score2 === null) continue;
    if (m.team1 === teamA && m.team2 === teamB) {
      if (m.winner) return m.winner === teamA ? 1 : -1;
      return m.score1 - m.score2;
    }
    if (m.team1 === teamB && m.team2 === teamA) {
      if (m.winner) return m.winner === teamA ? 1 : -1;
      return m.score2 - m.score1;
    }
  }
  return 0;
}

/**
 * Get round name from match count
 */
export function getRoundName(matchCount: number): string {
  switch (matchCount) {
    case 1: return 'Chung Kết';
    case 2: return 'Bán Kết';
    case 4: return 'Tứ Kết';
    case 8: return 'Vòng 16';
    default: return `Vòng ${matchCount * 2}`;
  }
}

/** Get knockout round names from number of groups or teams */
export function getKnockoutRoundNames(numGroups: number, format: 'group_knockout' | 'knockout_only', numTeams?: number): string[] {
  let qualified: number;
  if (format === 'knockout_only') {
    qualified = numTeams || 8;
  } else {
    // 2 groups: top2 = 4 teams
    // 3 groups: top2 + 2 thirds = 8 teams
    // 4+ groups: top2 each
    if (numGroups === 2) qualified = 4;
    else if (numGroups === 3) qualified = 8;
    else qualified = numGroups * 2;
  }
  const totalSlots = Math.pow(2, Math.ceil(Math.log2(Math.max(2, qualified))));
  const rounds: string[] = [];
  let n = totalSlots / 2;
  while (n >= 1) {
    rounds.push(getRoundName(n));
    n = Math.floor(n / 2);
  }
  return rounds; // e.g. ["Tứ Kết", "Bán Kết", "Chung Kết"]
}

/**
 * Generate knockout bracket structure
 */
export function generateKnockoutMatches(
  qualifiedTeams: { team: string; groupIdx: number; rank: number }[],
  numGroups: number
): {
  roundMatches: { roundIndex: number; roundName: string; team1: string | null; team2: string | null; matchIndex: number }[];
} {
  const firstPlaces = qualifiedTeams.filter(q => q.rank === 1);
  const secondPlaces = qualifiedTeams.filter(q => q.rank === 2);
  const thirdPlaces = qualifiedTeams.filter(q => q.rank === 3);

  const allMatches: { roundIndex: number; roundName: string; team1: string | null; team2: string | null; matchIndex: number }[] = [];

  let firstRound: { team1: string; team2: string; matchIndex: number }[] = [];

  if (numGroups === 3) {
    // 3 groups: 6 top-2 + 2 best 3rd = 8 teams → Quarter-finals
    // Constraints: (1) No same-group QF  (2) No 2nd-vs-2nd QF
    // Each QF: 1st vs 3rd, 1st vs 2nd, or 3rd vs 2nd — all 3 seconds in separate matches
    const g = (rank: number, gIdx: number) => qualifiedTeams.find(q => q.rank === rank && q.groupIdx === gIdx);
    const t3Groups = thirdPlaces.map(t => t.groupIdx);
    const hasA3 = t3Groups.includes(0);
    const hasB3 = t3Groups.includes(1);

    if (!hasA3) {
      // 3rds from B,C — A group strongest → A1 gets 3rd (easier draw)
      const b3 = thirdPlaces.find(t => t.groupIdx === 1);
      const c3 = thirdPlaces.find(t => t.groupIdx === 2);
      firstRound = [
        { team1: g(1,0)?.team || '?', team2: c3?.team || '?', matchIndex: 0 },   // A1 vs C3  (1st vs 3rd ✓)
        { team1: g(1,1)?.team || '?', team2: g(2,2)?.team || '?', matchIndex: 1 }, // B1 vs C2  (1st vs 2nd ✓)
        { team1: g(1,2)?.team || '?', team2: g(2,1)?.team || '?', matchIndex: 2 }, // C1 vs B2  (1st vs 2nd ✓)
        { team1: g(2,0)?.team || '?', team2: b3?.team || '?', matchIndex: 3 },     // A2 vs B3  (2nd vs 3rd ✓)
      ];
    } else if (!hasB3) {
      // 3rds from A,C — B group strongest → B1 gets 3rd (easier draw)
      const a3 = thirdPlaces.find(t => t.groupIdx === 0);
      const c3 = thirdPlaces.find(t => t.groupIdx === 2);
      firstRound = [
        { team1: g(1,1)?.team || '?', team2: c3?.team || '?', matchIndex: 0 },     // B1 vs C3  (1st vs 3rd ✓)
        { team1: g(1,0)?.team || '?', team2: g(2,2)?.team || '?', matchIndex: 1 }, // A1 vs C2  (1st vs 2nd ✓)
        { team1: g(1,2)?.team || '?', team2: g(2,0)?.team || '?', matchIndex: 2 }, // C1 vs A2  (1st vs 2nd ✓)
        { team1: a3?.team || '?', team2: g(2,1)?.team || '?', matchIndex: 3 },     // A3 vs B2  (3rd vs 2nd ✓)
      ];
    } else {
      // 3rds from A,B — C group strongest → C1 gets 3rd (easier draw)
      const a3 = thirdPlaces.find(t => t.groupIdx === 0);
      const b3 = thirdPlaces.find(t => t.groupIdx === 1);
      firstRound = [
        { team1: g(1,2)?.team || '?', team2: b3?.team || '?', matchIndex: 0 },     // C1 vs B3  (1st vs 3rd ✓)
        { team1: g(1,0)?.team || '?', team2: g(2,2)?.team || '?', matchIndex: 1 }, // A1 vs C2  (1st vs 2nd ✓)
        { team1: g(1,1)?.team || '?', team2: g(2,0)?.team || '?', matchIndex: 2 }, // B1 vs A2  (1st vs 2nd ✓)
        { team1: a3?.team || '?', team2: g(2,1)?.team || '?', matchIndex: 3 },     // A3 vs B2  (3rd vs 2nd ✓)
      ];
    }
  } else {
    // Standard even groups: cross-match adjacent groups
    let mIdx = 0;

    // Top bracket: even group winners vs next group runners-up
    for (let i = 0; i < firstPlaces.length; i += 2) {
      if (i + 1 < secondPlaces.length) {
        firstRound.push({ team1: firstPlaces[i].team, team2: secondPlaces[i + 1].team, matchIndex: mIdx++ });
      }
    }

    // Bottom bracket: odd group winners vs previous group runners-up
    for (let i = 1; i < firstPlaces.length; i += 2) {
      firstRound.push({ team1: firstPlaces[i].team, team2: secondPlaces[i - 1].team, matchIndex: mIdx++ });
    }
  }

  const firstName = getRoundName(firstRound.length);
  firstRound.forEach(m => {
    allMatches.push({ roundIndex: 0, roundName: firstName, ...m });
  });

  // Subsequent rounds
  let matchCount = firstRound.length;
  let roundIndex = 1;
  while (matchCount > 1) {
    matchCount = Math.floor(matchCount / 2);
    const roundName = getRoundName(matchCount);
    for (let i = 0; i < matchCount; i++) {
      allMatches.push({ roundIndex, roundName, team1: null, team2: null, matchIndex: i });
    }
    roundIndex++;
  }

  return { roundMatches: allMatches };
}

/**
 * Generate knockout bracket directly from a list of teams (no group stage)
 * Seeded bracket: team 1 vs team N, team 2 vs team N-1, etc.
 */
export function generateDirectKnockoutMatches(
  teams: string[]
): {
  roundMatches: { roundIndex: number; roundName: string; team1: string | null; team2: string | null; matchIndex: number }[];
} {
  // Pad teams to nearest power of 2
  const totalSlots = Math.pow(2, Math.ceil(Math.log2(teams.length)));
  const paddedTeams: (string | null)[] = [...teams];
  while (paddedTeams.length < totalSlots) paddedTeams.push(null); // byes

  const allMatches: { roundIndex: number; roundName: string; team1: string | null; team2: string | null; matchIndex: number }[] = [];

  // First round: seeded matchups (1 vs N, 2 vs N-1, etc.)
  const firstRoundCount = totalSlots / 2;
  const firstName = getRoundName(firstRoundCount);

  for (let i = 0; i < firstRoundCount; i++) {
    allMatches.push({
      roundIndex: 0,
      roundName: firstName,
      team1: paddedTeams[i],
      team2: paddedTeams[totalSlots - 1 - i],
      matchIndex: i,
    });
  }

  // Subsequent rounds
  let matchCount = firstRoundCount;
  let roundIndex = 1;
  while (matchCount > 1) {
    matchCount = Math.floor(matchCount / 2);
    const roundName = getRoundName(matchCount);
    for (let i = 0; i < matchCount; i++) {
      allMatches.push({ roundIndex, roundName, team1: null, team2: null, matchIndex: i });
    }
    roundIndex++;
  }

  return { roundMatches: allMatches };
}
