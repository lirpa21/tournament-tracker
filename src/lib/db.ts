import { supabase } from './supabase';
import { Tournament, Match, TournamentFull, GroupWithMatches, CategoryFull, SportType, TournamentFormat, Standings } from '@/types/tournament';
import { generateRoundRobin, generateKnockoutMatches, generateDirectKnockoutMatches, calcStandingsBySport } from './tournament-logic';

// Types for category input
export interface CategoryInput {
  name: string;
  format: TournamentFormat;
  numGroups: number;
  teamsPerGroup: number;
  hasThirdPlace: boolean;
  sportType: SportType;
  bestOf: number;
  knockoutBestOf?: Record<string, number>;
  knockoutTeams?: number;
  teams: string[];
}

/**
 * Create a new tournament with categories, groups and matches
 */
export async function createTournament(
  name: string,
  categoriesInput: CategoryInput[],
  userId: string,
  startDate?: string,
  location?: string
): Promise<string> {
  // 1. Create tournament record
  const { data: tournament, error: tErr } = await supabase
    .from('tournaments')
    .insert({
      name,
      num_groups: categoriesInput[0]?.numGroups ?? 4,
      teams_per_group: categoriesInput[0]?.teamsPerGroup ?? 4,
      has_third_place: categoriesInput[0]?.hasThirdPlace || false,
      user_id: userId,
      start_date: startDate || null,
      location: location || null,
    })
    .select('id')
    .single();

  if (tErr || !tournament) throw new Error(tErr?.message || 'Failed to create tournament');
  const tournamentId = tournament.id;

  // 2. Create categories with empty groups
  for (let ci = 0; ci < categoriesInput.length; ci++) {
    const cat = categoriesInput[ci];

    const { data: category, error: cErr } = await supabase
      .from('categories')
      .insert({
        tournament_id: tournamentId,
        name: cat.name,
        format: cat.format,
        num_groups: cat.numGroups,
        teams_per_group: cat.teamsPerGroup,
        has_third_place: cat.hasThirdPlace,
        sport_type: cat.sportType,
        best_of: cat.bestOf,
        knockout_best_of: Object.keys(cat.knockoutBestOf || {}).length > 0 ? cat.knockoutBestOf : null,
        knockout_teams: cat.knockoutTeams || null,
        sort_order: ci,
      })
      .select('id')
      .single();

    if (cErr || !category) throw new Error(cErr?.message || 'Failed to create category');
    const categoryId = category.id;

    if (cat.format === 'league_only') {
      const { error: gErr } = await supabase
        .from('groups')
        .insert({
          tournament_id: tournamentId,
          category_id: categoryId,
          name: 'Bảng xếp hạng',
          teams: [],
          sort_order: 0,
        });
      if (gErr) throw new Error(gErr.message);
    } else if (cat.format === 'knockout_only') {
      // No groups needed at creation
    } else {
      const groupInserts = [];
      for (let g = 0; g < cat.numGroups; g++) {
        groupInserts.push({
          tournament_id: tournamentId,
          category_id: categoryId,
          name: `Bảng ${String.fromCharCode(65 + g)}`,
          teams: [],
          sort_order: g,
        });
      }
      const { error: gErr } = await supabase.from('groups').insert(groupInserts);
      if (gErr) throw new Error(gErr.message);
    }
  }

  return tournamentId;
}

/**
 * Start a tournament category: populate teams and generate matches
 */
export async function startTournament(
  categoryId: string,
  tournamentId: string,
  groupedTeams: { groupId: string; teams: string[] }[]
): Promise<void> {
  // Get category info
  const { data: category } = await supabase
    .from('categories')
    .select('format, has_third_place, best_of, knockout_best_of, knockout_teams')
    .eq('id', categoryId)
    .single();

  if (!category) throw new Error('Category not found');

  if (category.format === 'knockout_only') {
    // Flatten all teams (groupedTeams will have 1 entry with groupId = '')
    const allTeams = groupedTeams.flatMap(g => g.teams);
    const { roundMatches } = generateDirectKnockoutMatches(allTeams);

    const knockoutInserts: Omit<Match, 'id'>[] = roundMatches.map(m => {
      // Get per-round best_of from category knockout_best_of config
      const kbo = (category as Record<string, unknown>).knockout_best_of as Record<string, number> | null;
      const matchBestOf = kbo?.[m.roundName] ?? (category as Record<string, unknown>).best_of as number ?? null;
      return {
        tournament_id: tournamentId,
        category_id: categoryId,
        group_id: null,
        type: 'knockout' as const,
        round_index: m.roundIndex,
        match_index: m.matchIndex,
        round_name: m.roundName,
        team1: m.team1,
        team2: m.team2,
        score1: null, score2: null, penalty1: null, penalty2: null,
        sets: null, best_of: matchBestOf, played: false, winner: null,
      };
    });

    if (category.has_third_place) {
      knockoutInserts.push({
        tournament_id: tournamentId,
        category_id: categoryId,
        group_id: null,
        type: 'thirdplace',
        round_index: null, match_index: 0,
        round_name: 'Tranh Hạng 3',
        team1: null, team2: null,
        score1: null, score2: null, penalty1: null, penalty2: null,
        sets: null, best_of: null, played: false, winner: null,
      });
    }

    if (knockoutInserts.length > 0) {
      const { error } = await supabase.from('matches').insert(knockoutInserts);
      if (error) throw new Error(error.message);
    }
  } else {
    // league_only or group_knockout: update groups with teams, generate round-robin
    const matchInserts: Omit<Match, 'id'>[] = [];

    for (const gt of groupedTeams) {
      // Update group teams
      const { error: uErr } = await supabase
        .from('groups')
        .update({ teams: gt.teams })
        .eq('id', gt.groupId);
      if (uErr) throw new Error(uErr.message);

      // Generate round-robin matches
      const roundRobinPairs = generateRoundRobin(gt.teams);
      roundRobinPairs.forEach((pair, mIdx) => {
        matchInserts.push({
          tournament_id: tournamentId,
          category_id: categoryId,
          group_id: gt.groupId,
          type: 'group',
          round_index: pair.round, match_index: mIdx,
          round_name: `Lượt ${pair.round}`,
          team1: pair.team1, team2: pair.team2,
          score1: null, score2: null, penalty1: null, penalty2: null,
          sets: null, best_of: null, played: false, winner: null,
        });
      });
    }

    if (matchInserts.length > 0) {
      const { error } = await supabase.from('matches').insert(matchInserts);
      if (error) throw new Error(error.message);
    }
  }
}

/**
 * Reset a category's teams: delete all matches and clear group teams
 */
export async function resetCategoryTeams(
  categoryId: string,
  tournamentId: string
): Promise<void> {
  // Delete all matches for this category (keep teams in groups for pre-fill)
  const { error: mErr } = await supabase
    .from('matches')
    .delete()
    .eq('category_id', categoryId)
    .eq('tournament_id', tournamentId);
  if (mErr) throw new Error(mErr.message);
}

/**
 * Rename teams in all matches and group data for a category.
 * renames = array of { oldName, newName }
 */
export async function renameTeams(
  categoryId: string,
  tournamentId: string,
  renames: { oldName: string; newName: string }[]
): Promise<void> {
  if (renames.length === 0) return;

  // 1. Get all matches for this category
  const { data: matches, error: mErr } = await supabase
    .from('matches')
    .select('id, team1, team2, winner')
    .eq('category_id', categoryId)
    .eq('tournament_id', tournamentId);
  if (mErr) throw new Error(mErr.message);

  // Build rename map
  const renameMap = new Map<string, string>();
  for (const r of renames) {
    renameMap.set(r.oldName, r.newName);
  }

  // 2. Update matches
  for (const match of (matches || [])) {
    const updates: Record<string, string | null> = {};
    if (match.team1 && renameMap.has(match.team1)) updates.team1 = renameMap.get(match.team1)!;
    if (match.team2 && renameMap.has(match.team2)) updates.team2 = renameMap.get(match.team2)!;
    if (match.winner && renameMap.has(match.winner)) updates.winner = renameMap.get(match.winner)!;
    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.from('matches').update(updates).eq('id', match.id);
      if (error) throw new Error(error.message);
    }
  }

  // 3. Update group teams arrays
  const { data: groups, error: gErr } = await supabase
    .from('groups')
    .select('id, teams')
    .eq('category_id', categoryId);
  if (gErr) throw new Error(gErr.message);

  for (const group of (groups || [])) {
    if (!group.teams || !Array.isArray(group.teams)) continue;
    const updatedTeams = group.teams.map((t: string) => renameMap.get(t) || t);
    if (JSON.stringify(updatedTeams) !== JSON.stringify(group.teams)) {
      const { error } = await supabase.from('groups').update({ teams: updatedTeams }).eq('id', group.id);
      if (error) throw new Error(error.message);
    }
  }

  // 4. Update category champion if renamed
  const { data: cat, error: cErr } = await supabase
    .from('categories')
    .select('champion')
    .eq('id', categoryId)
    .single();
  if (!cErr && cat?.champion && renameMap.has(cat.champion)) {
    await supabase.from('categories').update({ champion: renameMap.get(cat.champion) }).eq('id', categoryId);
  }
}

/**
 * Toggle third place match for a category
 */
export async function toggleThirdPlace(categoryId: string, value: boolean): Promise<void> {
  const { error } = await supabase
    .from('categories')
    .update({ has_third_place: value })
    .eq('id', categoryId);
  if (error) throw new Error(error.message);
}

/**
 * Get full tournament data with categories
 */
export async function getTournament(id: string): Promise<TournamentFull | null> {
  const { data: tournament, error: tErr } = await supabase
    .from('tournaments')
    .select('*')
    .eq('id', id)
    .single();

  if (tErr || !tournament) return null;

  // Load categories
  const { data: categories } = await supabase
    .from('categories')
    .select('*')
    .eq('tournament_id', id)
    .order('sort_order');

  // Load all groups
  const { data: allGroups } = await supabase
    .from('groups')
    .select('*')
    .eq('tournament_id', id)
    .order('sort_order');

  // Load all matches
  const { data: allMatches } = await supabase
    .from('matches')
    .select('*')
    .eq('tournament_id', id);

  const cats = categories || [];
  const groups = allGroups || [];
  const matches = allMatches || [];

  // Build category data
  const categoryFulls: CategoryFull[] = cats.map(cat => {
    const catGroups = groups.filter(g => g.category_id === cat.id);
    const catMatches = matches.filter(m => m.category_id === cat.id);

    const groupsWithMatches: GroupWithMatches[] = catGroups.map(g => ({
      ...g,
      matches: catMatches.filter(m => m.group_id === g.id).sort((a, b) => (a.round_index || 0) - (b.round_index || 0) || a.match_index - b.match_index),
    }));

    const knockoutMatches = catMatches
      .filter(m => m.type === 'knockout')
      .sort((a, b) => (a.round_index || 0) - (b.round_index || 0) || a.match_index - b.match_index);

    const thirdPlaceMatch = catMatches.find(m => m.type === 'thirdplace') || null;

    return {
      ...cat,
      groups: groupsWithMatches,
      knockoutMatches,
      thirdPlaceMatch,
    };
  });

  // Legacy aliases: use first category for backward compatibility
  const firstCat = categoryFulls[0];

  return {
    ...tournament,
    categories: categoryFulls,
    groups: firstCat?.groups || [],
    knockoutMatches: firstCat?.knockoutMatches || [],
    thirdPlaceMatch: firstCat?.thirdPlaceMatch || null,
  };
}

/**
 * Save match result
 * For knockout matches, only marks as "played" when a winner is determined.
 * For group matches, any score entry counts as played (ties are valid).
 */
export async function saveMatchResult(
  matchId: string,
  score1: number,
  score2: number,
  penalty1: number | null,
  penalty2: number | null,
  winner: string | null,
  sets: number[][] | null = null,
  matchType: 'group' | 'knockout' = 'group'
): Promise<void> {
  // Knockout matches are only "played" when they have a definitive winner
  // Group matches are always "played" once scores are entered
  const played = matchType === 'group' || winner !== null;

  const { error } = await supabase
    .from('matches')
    .update({
      score1,
      score2,
      penalty1,
      penalty2,
      sets: sets || null,
      played,
      winner,
    })
    .eq('id', matchId);

  if (error) throw new Error(error.message);

  // Auto-clear stale rank_override for group matches
  // First get the match to find its group
  const { data: match } = await supabase
    .from('matches')
    .select('group_id, category_id')
    .eq('id', matchId)
    .single();

  if (match?.group_id) {
    await clearStaleRankOverride(match.group_id, match.category_id);
  }
}

/**
 * Clear rank_override if tied teams have changed (after a match result update)
 */
async function clearStaleRankOverride(groupId: string, categoryId: string | null): Promise<void> {
  // Load group
  const { data: group } = await supabase
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .single();

  if (!group || !group.rank_override) return;

  // Load category for sport type
  let sportType: SportType = 'racket';
  if (categoryId) {
    const { data: cat } = await supabase
      .from('categories')
      .select('sport_type')
      .eq('id', categoryId)
      .single();
    if (cat) sportType = (cat.sport_type || 'racket') as SportType;
  }

  // Load group matches
  const { data: matches } = await supabase
    .from('matches')
    .select('*')
    .eq('group_id', groupId);

  if (!matches) return;

  // Calc current tied teams
  const standings = calcStandingsBySport(group.teams, matches as Match[], sportType);
  const currentTied = standings.filter(s => s.tiedRank).map(s => s.team).sort();
  const overrideTeams = [...(group.rank_override as string[])].sort();

  // If tied teams changed → clear override
  const sameTeams = currentTied.length === overrideTeams.length &&
    currentTied.every((t, i) => t === overrideTeams[i]);

  if (!sameTeams) {
   await supabase
      .from('groups')
      .update({ rank_override: null })
      .eq('id', groupId);
  }
}

/**
 * Refresh knockout bracket after group result change.
 * Only if no knockout match has been played yet.
 * Deletes existing knockout so it can be regenerated with new standings.
 * Returns true if knockout was refreshed.
 */
export async function refreshKnockoutIfNeeded(categoryId: string, tournamentId: string): Promise<boolean> {
  // Check if knockout matches exist
  const { data: knockoutMatches } = await supabase
    .from('matches')
    .select('id, played')
    .eq('category_id', categoryId)
    .eq('tournament_id', tournamentId)
    .in('type', ['knockout', 'thirdplace']);

  if (!knockoutMatches || knockoutMatches.length === 0) return false;

  // If any knockout match has been played, don't refresh
  if (knockoutMatches.some(m => m.played)) return false;

  // Delete all unplayed knockout matches → will be regenerated
  const { error } = await supabase
    .from('matches')
    .delete()
    .eq('category_id', categoryId)
    .eq('tournament_id', tournamentId)
    .in('type', ['knockout', 'thirdplace']);
  if (error) throw new Error(error.message);

  // Clear champion + 3rd-place decision on category
  await supabase
    .from('categories')
    .update({ champion: null, eliminated_third_group: null })
    .eq('id', categoryId);

  return true;
}

/**
 * Reset a knockout match result — cascade clears subsequent rounds.
 * Removes winner from next round, recursively resets if next round was also played.
 * Also handles third-place match (removes loser from 3rd-place).
 */
export async function resetKnockoutMatch(
  matchId: string,
  categoryId: string,
  tournamentId: string
): Promise<void> {
  // Get the match info
  const { data: match } = await supabase
    .from('matches')
    .select('*')
    .eq('id', matchId)
    .single();

  if (!match || !match.played) return;

  const roundIndex = match.round_index;
  const matchIndex = match.match_index;
  const winner = match.winner;
  const loser = winner === match.team1 ? match.team2 : match.team1;

  // 1. Reset this match
  await supabase
    .from('matches')
    .update({
      score1: null, score2: null,
      penalty1: null, penalty2: null,
      sets: null, played: false, winner: null,
    })
    .eq('id', matchId);

  // 2. Clear winner from next round match (cascade)
  if (roundIndex !== null && winner) {
    const nextRoundIndex = roundIndex + 1;
    const nextMatchIndex = Math.floor(matchIndex / 2);

    const { data: nextMatch } = await supabase
      .from('matches')
      .select('*')
      .eq('category_id', categoryId)
      .eq('tournament_id', tournamentId)
      .eq('type', 'knockout')
      .eq('round_index', nextRoundIndex)
      .eq('match_index', nextMatchIndex)
      .single();

    if (nextMatch) {
      const isTeam1 = nextMatch.team1 === winner;
      const isTeam2 = nextMatch.team2 === winner;
      if (isTeam1 || isTeam2) {
        // If next match was also played, recursively reset it first
        if (nextMatch.played) {
          await resetKnockoutMatch(nextMatch.id, categoryId, tournamentId);
        }
        // Clear the winner from the slot
        await supabase
          .from('matches')
          .update(isTeam1 ? { team1: null } : { team2: null })
          .eq('id', nextMatch.id);
      }
    }

    // 3. Handle third-place match — loser goes to 3rd-place
    if (loser) {
      const { data: thirdPlaceMatch } = await supabase
        .from('matches')
        .select('*')
        .eq('category_id', categoryId)
        .eq('tournament_id', tournamentId)
        .eq('type', 'thirdplace')
        .single();

      if (thirdPlaceMatch) {
        const isT1 = thirdPlaceMatch.team1 === loser;
        const isT2 = thirdPlaceMatch.team2 === loser;
        if (isT1 || isT2) {
          if (thirdPlaceMatch.played) {
            // Reset 3rd-place match and clear team
            await supabase
              .from('matches')
              .update({
                score1: null, score2: null,
                penalty1: null, penalty2: null,
                sets: null, played: false, winner: null,
                ...(isT1 ? { team1: null } : { team2: null }),
              })
              .eq('id', thirdPlaceMatch.id);
          } else {
            await supabase
              .from('matches')
              .update(isT1 ? { team1: null } : { team2: null })
              .eq('id', thirdPlaceMatch.id);
          }
        }
      }
    }
  }

  // 4. Clear champion
  await supabase
    .from('categories')
    .update({ champion: null })
    .eq('id', categoryId);
}

/**
 * Check if all group matches are complete for a category and generate knockout if needed
 */
export async function checkAndGenerateKnockout(tournamentId: string, categoryId: string): Promise<boolean> {
  // Load category
  const { data: category } = await supabase
    .from('categories')
    .select('*')
    .eq('id', categoryId)
    .single();

  if (!category) return false;

  // Load groups for this category
  const { data: groups } = await supabase
    .from('groups')
    .select('*')
    .eq('category_id', categoryId)
    .order('sort_order');

  // Load matches for this category
  const { data: allMatches } = await supabase
    .from('matches')
    .select('*')
    .eq('category_id', categoryId);

  const catGroups = groups || [];
  const catMatches = allMatches || [];

  // Check if knockout already exists
  if (catMatches.some(m => m.type === 'knockout')) return false;

  // Build groups with matches
  const groupsWithMatches = catGroups.map(g => ({
    ...g,
    matches: catMatches.filter((m: Match) => m.group_id === g.id),
  }));

  // Check if all group matches are done
  const allDone = groupsWithMatches.every(g => g.matches.every((m: Match) => m.played));
  if (!allDone) return false;

  // Get qualified teams (top 2 from each group)
  const qualified: { team: string; groupIdx: number; rank: number }[] = [];
  const thirdPlaceTeams: { team: string; groupIdx: number; standings: Standings }[] = [];

  for (let gIdx = 0; gIdx < groupsWithMatches.length; gIdx++) {
    const group = groupsWithMatches[gIdx];
    const sportType = (category.sport_type || 'football') as SportType;
    const standings = calcStandingsBySport(group.teams, group.matches, sportType);

    // Check if top 2 have unresolved ties
    const top2Tied = standings.length >= 2 &&
      (standings[0].tiedRank || standings[1].tiedRank);

    if (top2Tied) {
      // Check for rank_override
      const override = group.rank_override as string[] | null;
      if (!override || override.length < 2) {
        // Unresolved tie — block knockout generation
        return false;
      }
      // Use override order
      qualified.push({ team: override[0], groupIdx: gIdx, rank: 1 });
      qualified.push({ team: override[1], groupIdx: gIdx, rank: 2 });
    } else {
      qualified.push({ team: standings[0].team, groupIdx: gIdx, rank: 1 });
      qualified.push({ team: standings[1].team, groupIdx: gIdx, rank: 2 });
    }

    // Collect 3rd-place for comparison (for 3-group format)
    if (standings.length >= 3 && catGroups.length === 3) {
      thirdPlaceTeams.push({ team: standings[2].team, groupIdx: gIdx, standings: standings[2] });
    }
  }

  // For 3 groups: add best 2 third-place teams
  if (catGroups.length === 3 && thirdPlaceTeams.length >= 2) {
    // Sort 3rd-place teams: pts desc → gd desc → pointsWon desc
    thirdPlaceTeams.sort((a, b) => {
      if (b.standings.pts !== a.standings.pts) return b.standings.pts - a.standings.pts;
      if (b.standings.gd !== a.standings.gd) return b.standings.gd - a.standings.gd;
      const aPtsDiff = (a.standings.pointsWon || 0) - (a.standings.pointsLost || 0);
      const bPtsDiff = (b.standings.pointsWon || 0) - (b.standings.pointsLost || 0);
      return bPtsDiff - aPtsDiff;
    });

    // Detect tie between position 2 and 3 (can't determine which 2 advance)
    if (thirdPlaceTeams.length === 3) {
      const c1 = thirdPlaceTeams[1];
      const c2 = thirdPlaceTeams[2];
      const c1PtsDiff = (c1.standings.pointsWon || 0) - (c1.standings.pointsLost || 0);
      const c2PtsDiff = (c2.standings.pointsWon || 0) - (c2.standings.pointsLost || 0);
      const isTied = c1.standings.pts === c2.standings.pts
        && c1.standings.gd === c2.standings.gd
        && c1PtsDiff === c2PtsDiff;

      if (isTied) {
        // Check if BTC already resolved the tie
        const eliminatedIdx = category.eliminated_third_group;
        if (eliminatedIdx === null || eliminatedIdx === undefined) {
          // Unresolved 3rd-place tie — block knockout generation
          return false;
        }
        // Use BTC decision: add all except eliminated group
        for (const t of thirdPlaceTeams) {
          if (t.groupIdx === eliminatedIdx) continue;
          qualified.push({ team: t.team, groupIdx: t.groupIdx, rank: 3 });
        }
      } else {
        // No tie — take best 2
        qualified.push({ team: thirdPlaceTeams[0].team, groupIdx: thirdPlaceTeams[0].groupIdx, rank: 3 });
        qualified.push({ team: thirdPlaceTeams[1].team, groupIdx: thirdPlaceTeams[1].groupIdx, rank: 3 });
      }
    } else {
      // Only 2 third-place teams — take both
      qualified.push({ team: thirdPlaceTeams[0].team, groupIdx: thirdPlaceTeams[0].groupIdx, rank: 3 });
      qualified.push({ team: thirdPlaceTeams[1].team, groupIdx: thirdPlaceTeams[1].groupIdx, rank: 3 });
    }
  }

  // For 5, 6, 7 groups — skip auto generation (user will manually set up knockout)
  if ([5, 6, 7].includes(catGroups.length)) {
    return false; // Signal to UI that manual setup is needed
  }

  // Generate knockout matches
  const { roundMatches } = generateKnockoutMatches(qualified, catGroups.length);

  const knockoutInserts: Omit<Match, 'id'>[] = roundMatches.map(m => {
    const kbo = category.knockout_best_of as Record<string, number> | null;
    const matchBestOf = kbo?.[m.roundName] ?? category.best_of ?? null;
    return {
      tournament_id: tournamentId,
      category_id: categoryId,
      group_id: null,
      type: 'knockout' as const,
      round_index: m.roundIndex,
      match_index: m.matchIndex,
      round_name: m.roundName,
      team1: m.team1,
      team2: m.team2,
      score1: null,
      score2: null,
      penalty1: null,
      penalty2: null,
      sets: null,
      best_of: matchBestOf,
      played: false,
      winner: null,
    };
  });

  // Add third-place match if enabled
  if (category.has_third_place) {
    knockoutInserts.push({
      tournament_id: tournamentId,
      category_id: categoryId,
      group_id: null,
      type: 'thirdplace',
      round_index: null,
      match_index: 0,
      round_name: 'Tranh Hạng 3',
      team1: null,
      team2: null,
      score1: null,
      score2: null,
      penalty1: null,
      penalty2: null,
      sets: null,
      best_of: null,
      played: false,
      winner: null,
    });
  }

  const { error } = await supabase.from('matches').insert(knockoutInserts);
  if (error) throw new Error(error.message);

  return true;
}

/**
 * Advance winner from knockout match to next round
 */
export async function advanceKnockoutWinner(
  tournamentId: string,
  categoryId: string,
  roundIndex: number,
  matchIndex: number,
  winner: string,
  loser: string
): Promise<void> {
  const { data: allKnockout } = await supabase
    .from('matches')
    .select('*')
    .eq('category_id', categoryId)
    .eq('type', 'knockout')
    .order('round_index')
    .order('match_index');

  if (!allKnockout) return;

  const nextRoundIndex = roundIndex + 1;
  const nextMatchIndex = Math.floor(matchIndex / 2);
  const slot = matchIndex % 2 === 0 ? 'team1' : 'team2';

  // Find next round match
  const nextMatch = allKnockout.find(
    m => m.round_index === nextRoundIndex && m.match_index === nextMatchIndex
  );

  if (nextMatch) {
    await supabase
      .from('matches')
      .update({ [slot]: winner })
      .eq('id', nextMatch.id);
  }

  // Check if this was a semifinal — update third-place match with loser
  const currentRound = allKnockout.filter(m => m.round_index === roundIndex);
  const nextRound = allKnockout.filter(m => m.round_index === nextRoundIndex);

  if (nextRound.length === 1 && currentRound.length === 2) {
    const { data: thirdPlace } = await supabase
      .from('matches')
      .select('*')
      .eq('category_id', categoryId)
      .eq('type', 'thirdplace')
      .single();

    if (thirdPlace) {
      const tpSlot = matchIndex === 0 ? 'team1' : 'team2';
      await supabase
        .from('matches')
        .update({ [tpSlot]: loser })
        .eq('id', thirdPlace.id);
    }
  }

  // Check if final is done — set champion on category
  if (!nextMatch) {
    await supabase
      .from('categories')
      .update({ champion: winner })
      .eq('id', categoryId);

    // Also check if ALL categories have champions → set tournament champion
    const { data: allCats } = await supabase
      .from('categories')
      .select('champion')
      .eq('tournament_id', tournamentId);

    if (allCats && allCats.every(c => c.champion)) {
      // All categories done — set tournament as complete (first champion or multi)
      const champions = allCats.map(c => c.champion).filter(Boolean);
      const tournamentChampion = champions.length === 1 ? champions[0] : '✅ Hoàn thành';
      await supabase
        .from('tournaments')
        .update({ champion: tournamentChampion })
        .eq('id', tournamentId);

      // Send congratulation email to tournament owner (fire-and-forget)
      try {
        const { data: { user } } = await supabase.auth.getUser();
        const { data: tData } = await supabase
          .from('tournaments')
          .select('name, user_id')
          .eq('id', tournamentId)
          .single();

        const ownerEmail = (tData && user && tData.user_id === user.id) ? user.email : null;

        if (ownerEmail && tData) {
          fetch('/api/email/congratulation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: ownerEmail,
              tournamentName: tData.name,
              champion: tournamentChampion,
              tournamentId,
            }),
          }).catch(() => {});
        }
      } catch {
        // Silently ignore email errors
      }
    }
  }
}

/**
 * Update tournament basic info (name, date, location)
 */
export async function updateTournamentInfo(
  id: string,
  updates: { name?: string; start_date?: string | null; location?: string | null }
): Promise<void> {
  const { error } = await supabase
    .from('tournaments')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Delete a tournament
 */
export async function deleteTournament(id: string): Promise<void> {
  const { error } = await supabase.from('tournaments').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Get latest tournament
 */
export async function getLatestTournament(userId: string): Promise<Tournament | null> {
  const { data } = await supabase
    .from('tournaments')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  return data || null;
}

/**
 * Get all tournaments for a user
 */
export async function getUserTournaments(userId: string): Promise<Tournament[]> {
  const { data, error } = await supabase
    .from('tournaments')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Get tournaments where user is a collaborator
 */
export async function getCollaboratingTournaments(userId: string): Promise<Tournament[]> {
  // First get tournament IDs where user is collaborator
  const { data: collabs, error: cErr } = await supabase
    .from('tournament_collaborators')
    .select('tournament_id')
    .eq('user_id', userId);
  if (cErr || !collabs || collabs.length === 0) return [];

  const tournamentIds = collabs.map(c => c.tournament_id);
  const { data, error } = await supabase
    .from('tournaments')
    .select('*')
    .in('id', tournamentIds)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Get tournament summary stats
 */
export async function getTournamentStats(tournamentId: string): Promise<{
  totalGroupMatches: number;
  playedGroupMatches: number;
  hasKnockout: boolean;
  totalKnockoutMatches: number;
  playedKnockoutMatches: number;
}> {
  const { data: matches } = await supabase
    .from('matches')
    .select('type, played')
    .eq('tournament_id', tournamentId);

  const allMatches = matches || [];
  const groupMatches = allMatches.filter(m => m.type === 'group');
  const knockoutMatches = allMatches.filter(m => m.type === 'knockout' || m.type === 'thirdplace');

  return {
    totalGroupMatches: groupMatches.length,
    playedGroupMatches: groupMatches.filter(m => m.played).length,
    hasKnockout: knockoutMatches.length > 0,
    totalKnockoutMatches: knockoutMatches.length,
    playedKnockoutMatches: knockoutMatches.filter(m => m.played).length,
  };
}

// ===================== COLLABORATORS =====================

const MAX_COLLABORATORS = 5;

export interface Collaborator {
  id: string;
  tournament_id: string;
  user_id: string;
  user_email: string;
  role: string;
  created_at: string;
}

/**
 * Add a collaborator by email. Requires the user to already have an account.
 */
export async function addCollaborator(
  tournamentId: string,
  email: string
): Promise<void> {
  // 1. Check max limit
  const { count, error: cErr } = await supabase
    .from('tournament_collaborators')
    .select('id', { count: 'exact', head: true })
    .eq('tournament_id', tournamentId);
  if (cErr) throw new Error(cErr.message);
  if ((count || 0) >= MAX_COLLABORATORS) {
    throw new Error(`Tối đa ${MAX_COLLABORATORS} cộng tác viên cho mỗi giải đấu`);
  }

  // 2. Look up user by email using admin-safe RPC
  // Since we can't query auth.users from client, we'll use a custom RPC function
  // Fallback: insert with email, user_id will be matched via RPC
  const { data: userData, error: lookupErr } = await supabase
    .rpc('find_user_by_email', { target_email: email });
  
  if (lookupErr || !userData || (Array.isArray(userData) && userData.length === 0)) {
    throw new Error(`Không tìm thấy tài khoản với email "${email}". Người này cần đăng ký trước.`);
  }

  const userId = Array.isArray(userData) ? userData[0].id : userData.id;

  // 3. Check not self
  const { data: tournament } = await supabase
    .from('tournaments')
    .select('user_id')
    .eq('id', tournamentId)
    .single();
  if (tournament?.user_id === userId) {
    throw new Error('Không thể thêm chính chủ giải đấu làm cộng tác viên');
  }

  // 4. Insert
  const { error } = await supabase
    .from('tournament_collaborators')
    .insert({
      tournament_id: tournamentId,
      user_id: userId,
      user_email: email.toLowerCase(),
    });
  if (error) {
    if (error.code === '23505') throw new Error('Email này đã là cộng tác viên');
    throw new Error(error.message);
  }
}

/**
 * Remove a collaborator
 */
export async function removeCollaborator(collaboratorId: string): Promise<void> {
  const { error } = await supabase
    .from('tournament_collaborators')
    .delete()
    .eq('id', collaboratorId);
  if (error) throw new Error(error.message);
}

/**
 * Get all collaborators for a tournament
 */
export async function getCollaborators(tournamentId: string): Promise<Collaborator[]> {
  const { data, error } = await supabase
    .from('tournament_collaborators')
    .select('*')
    .eq('tournament_id', tournamentId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Check if current user is a collaborator for a tournament
 */
export async function checkIsCollaborator(tournamentId: string, userId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('tournament_collaborators')
    .select('id', { count: 'exact', head: true })
    .eq('tournament_id', tournamentId)
    .eq('user_id', userId);
  if (error) return false;
  return (count || 0) > 0;
}

/**
 * Save manual rank override for a group (when teams are tied)
 */
export async function saveRankOverride(groupId: string, orderedTeams: string[]): Promise<void> {
  const { error } = await supabase
    .from('groups')
    .update({ rank_override: orderedTeams })
    .eq('id', groupId);
  if (error) throw new Error(error.message);
}

/**
 * Save the eliminated third-place group decision (3-group tie resolution)
 */
export async function saveEliminatedThird(categoryId: string, groupIdx: number | null): Promise<void> {
  const { error } = await supabase
    .from('categories')
    .update({ eliminated_third_group: groupIdx })
    .eq('id', categoryId);
  if (error) throw new Error(error.message);
}

/**
 * Reset 3rd-place decision: delete knockout matches + clear eliminated_third_group
 */
export async function resetThirdPlaceDecision(categoryId: string, tournamentId: string): Promise<void> {
  // 1. Delete all knockout + thirdplace matches
  const { error: mErr } = await supabase
    .from('matches')
    .delete()
    .eq('category_id', categoryId)
    .eq('tournament_id', tournamentId)
    .in('type', ['knockout', 'thirdplace']);
  if (mErr) throw new Error(mErr.message);

  // 2. Clear eliminated_third_group + champion
  const { error: cErr } = await supabase
    .from('categories')
    .update({ eliminated_third_group: null, champion: null })
    .eq('id', categoryId);
  if (cErr) throw new Error(cErr.message);
}
