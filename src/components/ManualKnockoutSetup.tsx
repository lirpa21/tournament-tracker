'use client';

import { useState } from 'react';
import { Trophy, Plus, X, ArrowRight } from 'lucide-react';
import { calcStandingsBySport } from '@/lib/tournament-logic';
import { CategoryFull, GroupWithMatches, Match, SportType } from '@/types/tournament';

interface ManualKnockoutSetupProps {
  category: CategoryFull;
  tournamentId: string;
  onGenerated: () => void;
  canEdit: boolean;
}

interface KnockoutSlot {
  team: string | null;
  label: string;
}

export default function ManualKnockoutSetup({ category, tournamentId, onGenerated, canEdit }: ManualKnockoutSetupProps) {
  if (!canEdit) return null;

  const isManualKnockout = [5, 6, 7].includes(category.groups.length);
  if (!isManualKnockout) {
    // Non-manual: need all groups done and no knockout yet
    const allGroupsDone = category.groups.every(g =>
      g.matches.filter(m => m.type === 'group').every(m => m.played)
    );
    if (!allGroupsDone || category.knockoutMatches.length > 0) return null;
  }

  // For 5/6/7 groups: determine completed vs incomplete groups
  const completedGroups = category.groups.filter(g => {
    const groupMatches = g.matches.filter(m => m.type === 'group');
    return groupMatches.length > 0 && groupMatches.every(m => m.played);
  });
  const incompleteGroups = category.groups.filter(g => {
    const groupMatches = g.matches.filter(m => m.type === 'group');
    return groupMatches.length === 0 || !groupMatches.every(m => m.played);
  });

  const hasExistingKnockout = category.knockoutMatches.length > 0;
  const allGroupsDone = incompleteGroups.length === 0;

  // If knockout already exists AND all groups done → setup complete, hide
  if (hasExistingKnockout && allGroupsDone) return null;

  // If knockout exists but some groups still playing → show "add matches" mode
  // If no knockout yet → show full setup

  // Collect teams from COMPLETED groups only
  const qualifiedTeams: { team: string; groupName: string; rank: number }[] = [];
  const sportType = (category.sport_type || 'football') as SportType;

  completedGroups.forEach(group => {
    const groupMatches = group.matches.filter(m => m.type === 'group');
    const standings = calcStandingsBySport(group.teams, groupMatches, sportType);
    const label = group.name.replace('Bảng ', '');

    const top2Tied = standings.length >= 2 && (standings[0].tiedRank || standings[1].tiedRank);
    if (top2Tied && group.rank_override?.length) {
      group.rank_override.forEach((team, i) => {
        qualifiedTeams.push({ team, groupName: label, rank: i + 1 });
      });
      let nextRank = group.rank_override.length + 1;
      for (const s of standings) {
        if (!group.rank_override.includes(s.team)) {
          qualifiedTeams.push({ team: s.team, groupName: label, rank: nextRank++ });
        }
      }
    } else {
      standings.forEach((s, i) => {
        qualifiedTeams.push({ team: s.team, groupName: label, rank: i + 1 });
      });
    }
  });

  // Teams already in knockout matches (from existing bracket)
  const teamsInKnockout = new Set<string>();
  category.knockoutMatches.forEach(m => {
    if (m.team1) teamsInKnockout.add(m.team1);
    if (m.team2) teamsInKnockout.add(m.team2);
  });

  // Filter out teams already in knockout
  const teamsNotInKnockout = qualifiedTeams.filter(t => !teamsInKnockout.has(t.team));

  // If no completed groups have new teams to add, and knockout exists → nothing to do
  if (hasExistingKnockout && teamsNotInKnockout.length === 0 && !allGroupsDone) {
    // Show waiting message for remaining groups
    return (
      <div className="bg-slate-800/40 border border-white/5 rounded-2xl p-6 mt-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center">
            <Trophy className="w-5 h-5 text-slate-900" />
          </div>
          <div>
            <h3 className="text-white font-semibold">Đang chờ bảng đấu còn lại</h3>
            <p className="text-xs text-slate-400">
              {completedGroups.length}/{category.groups.length} bảng đã hoàn thành
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {category.groups.map(g => {
            const done = completedGroups.includes(g);
            return (
              <span
                key={g.id}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  done
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/20'
                }`}
              >
                {done ? '✅' : '⏳'} {g.name}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  // No completed groups yet
  if (completedGroups.length === 0) {
    return (
      <div className="bg-slate-800/40 border border-white/5 rounded-2xl p-6 mt-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-slate-500 to-slate-600 rounded-xl flex items-center justify-center">
            <Trophy className="w-5 h-5 text-slate-300" />
          </div>
          <div>
            <h3 className="text-white font-semibold">Chờ hoàn thành vòng bảng</h3>
            <p className="text-xs text-slate-400">Hoàn thành ít nhất 1 bảng đấu để bắt đầu chọn cặp knockout</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ManualKnockoutForm
      category={category}
      tournamentId={tournamentId}
      onGenerated={onGenerated}
      qualifiedTeams={teamsNotInKnockout}
      allQualifiedTeams={qualifiedTeams}
      teamsInKnockout={teamsInKnockout}
      hasExistingKnockout={hasExistingKnockout}
      completedGroups={completedGroups}
      incompleteGroups={incompleteGroups}
    />
  );
}

// --- Form component ---
function ManualKnockoutForm({
  category,
  tournamentId,
  onGenerated,
  qualifiedTeams,
  allQualifiedTeams,
  teamsInKnockout,
  hasExistingKnockout,
  completedGroups,
  incompleteGroups,
}: {
  category: CategoryFull;
  tournamentId: string;
  onGenerated: () => void;
  qualifiedTeams: { team: string; groupName: string; rank: number }[];
  allQualifiedTeams: { team: string; groupName: string; rank: number }[];
  teamsInKnockout: Set<string>;
  hasExistingKnockout: boolean;
  completedGroups: CategoryFull['groups'];
  incompleteGroups: CategoryFull['groups'];
}) {
  const knockoutTeams = category.knockout_teams;
  const initialMatchups = hasExistingKnockout ? 1 : (knockoutTeams ? knockoutTeams / 2 : 2);

  const [matchups, setMatchups] = useState<{ team1: string | null; team2: string | null }[]>(
    Array.from({ length: Math.min(initialMatchups, Math.floor(qualifiedTeams.length / 2)) || 1 }, () => ({ team1: null, team2: null }))
  );
  const [saving, setSaving] = useState(false);
  const [hasThirdPlace, setHasThirdPlace] = useState(category.has_third_place);

  const assignedTeams = new Set(matchups.flatMap(m => [m.team1, m.team2].filter(Boolean)));
  const availableTeams = qualifiedTeams.filter(t => !assignedTeams.has(t.team));

  const updateMatchup = (idx: number, field: 'team1' | 'team2', value: string | null) => {
    setMatchups(prev => prev.map((m, i) => i === idx ? { ...m, [field]: value } : m));
  };

  const addMatchup = () => {
    setMatchups(prev => [...prev, { team1: null, team2: null }]);
  };

  const removeMatchup = (idx: number) => {
    if (matchups.length <= 1) return;
    setMatchups(prev => prev.filter((_, i) => i !== idx));
  };

  const isValid = matchups.length >= 1 && matchups.every(m => m.team1 && m.team2);

  // For incremental mode: total matches = existing first round + new
  const existingFirstRound = category.knockoutMatches.filter(m => m.round_index === 0).length;
  const totalFirstRound = hasExistingKnockout ? existingFirstRound + matchups.length : matchups.length;
  const isPowerOf2 = totalFirstRound > 0 && (totalFirstRound & (totalFirstRound - 1)) === 0;

  const getRoundName = (matchCount: number): string => {
    if (matchCount === 1) return 'Chung Kết';
    if (matchCount === 2) return 'Bán Kết';
    if (matchCount === 4) return 'Tứ Kết';
    return `Vòng ${matchCount * 2}`;
  };

  const handleGenerate = async () => {
    if (!isValid || saving) return;
    setSaving(true);

    try {
      const { supabase } = await import('@/lib/supabase');
      const kbo = category.knockout_best_of as Record<string, number> | null;

      if (hasExistingKnockout) {
        // --- INCREMENTAL MODE: add first-round matches to existing bracket ---
        const newFirstRoundMatches: Omit<Match, 'id'>[] = [];
        const startIdx = existingFirstRound;
        const firstRoundName = category.knockoutMatches.find(m => m.round_index === 0)?.round_name || getRoundName(totalFirstRound);
        const matchBestOf = kbo?.[firstRoundName] ?? category.best_of ?? null;

        matchups.forEach((m, idx) => {
          newFirstRoundMatches.push({
            tournament_id: tournamentId,
            category_id: category.id,
            group_id: null,
            type: 'knockout',
            round_index: 0,
            match_index: startIdx + idx,
            round_name: firstRoundName,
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
          });
        });

        // Insert new first-round matches
        const { error } = await supabase
          .from('matches')
          .insert(newFirstRoundMatches);
        if (error) throw error;

        // If all groups are done AND total is power of 2, rebuild subsequent rounds
        if (isPowerOf2) {
          // Delete old subsequent rounds (round_index > 0) to rebuild
          await supabase
            .from('matches')
            .delete()
            .eq('category_id', category.id)
            .eq('tournament_id', tournamentId)
            .eq('type', 'knockout')
            .gt('round_index', 0);

          // Also delete thirdplace
          await supabase
            .from('matches')
            .delete()
            .eq('category_id', category.id)
            .eq('tournament_id', tournamentId)
            .eq('type', 'thirdplace');

          // Rebuild subsequent rounds
          let matchCount = totalFirstRound;
          let roundIndex = 1;
          const subsequentMatches: Omit<Match, 'id'>[] = [];

          while (matchCount > 1) {
            matchCount = Math.floor(matchCount / 2);
            const roundName = getRoundName(matchCount);
            const bestOf = kbo?.[roundName] ?? category.best_of ?? null;
            for (let i = 0; i < matchCount; i++) {
              subsequentMatches.push({
                tournament_id: tournamentId,
                category_id: category.id,
                group_id: null,
                type: 'knockout',
                round_index: roundIndex,
                match_index: i,
                round_name: roundName,
                team1: null,
                team2: null,
                score1: null,
                score2: null,
                penalty1: null,
                penalty2: null,
                sets: null,
                best_of: bestOf,
                played: false,
                winner: null,
              });
            }
            roundIndex++;
          }

          // Third-place match
          if (hasThirdPlace) {
            subsequentMatches.push({
              tournament_id: tournamentId,
              category_id: category.id,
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
              best_of: kbo?.['Tranh Hạng 3'] ?? category.best_of ?? null,
              played: false,
              winner: null,
            });
          }

          if (subsequentMatches.length > 0) {
            const { error: err2 } = await supabase
              .from('matches')
              .insert(subsequentMatches);
            if (err2) throw err2;
          }
        }
      } else {
        // --- FULL MODE: first-time generation ---
        const allKnockoutMatches: Omit<Match, 'id'>[] = [];

        const firstName = getRoundName(matchups.length);
        matchups.forEach((m, idx) => {
          const matchBestOf = kbo?.[firstName] ?? category.best_of ?? null;
          allKnockoutMatches.push({
            tournament_id: tournamentId,
            category_id: category.id,
            group_id: null,
            type: 'knockout',
            round_index: 0,
            match_index: idx,
            round_name: firstName,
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
          });
        });

        // Generate subsequent rounds only if power of 2
        if (isPowerOf2) {
          let matchCount = matchups.length;
          let roundIndex = 1;
          while (matchCount > 1) {
            matchCount = Math.floor(matchCount / 2);
            const roundName = getRoundName(matchCount);
            const matchBestOf = kbo?.[roundName] ?? category.best_of ?? null;
            for (let i = 0; i < matchCount; i++) {
              allKnockoutMatches.push({
                tournament_id: tournamentId,
                category_id: category.id,
                group_id: null,
                type: 'knockout',
                round_index: roundIndex,
                match_index: i,
                round_name: roundName,
                team1: null,
                team2: null,
                score1: null,
                score2: null,
                penalty1: null,
                penalty2: null,
                sets: null,
                best_of: matchBestOf,
                played: false,
                winner: null,
              });
            }
            roundIndex++;
          }

          if (hasThirdPlace) {
            allKnockoutMatches.push({
              tournament_id: tournamentId,
              category_id: category.id,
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
              best_of: kbo?.['Tranh Hạng 3'] ?? category.best_of ?? null,
              played: false,
              winner: null,
            });
          }
        }

        const { error } = await supabase
          .from('matches')
          .insert(allKnockoutMatches);
        if (error) throw error;
      }

      onGenerated();
    } catch (e) {
      console.error('Error generating knockout:', e);
      alert('Lỗi tạo vòng loại trực tiếp');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-slate-800/40 border border-white/5 rounded-2xl p-6 mt-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center">
          <Trophy className="w-5 h-5 text-slate-900" />
        </div>
        <div>
          <h3 className="text-white font-semibold">
            {hasExistingKnockout ? 'Thêm cặp đấu knockout' : 'Thiết lập vòng loại trực tiếp'}
          </h3>
          <p className="text-xs text-slate-400">
            {hasExistingKnockout
              ? `Thêm đội từ bảng vừa hoàn thành (${existingFirstRound} cặp hiện có)`
              : 'Chọn các cặp đấu từ đội đã qua vòng bảng'}
          </p>
        </div>
      </div>

      {/* Group progress */}
      {incompleteGroups.length > 0 && (
        <div className="mb-4 p-3 bg-amber-500/5 border border-amber-500/10 rounded-xl">
          <p className="text-xs text-amber-400 mb-2">
            📋 {completedGroups.length}/{category.groups.length} bảng đã hoàn thành — có thể chọn đội từ bảng đã xong
          </p>
          <div className="flex flex-wrap gap-1.5">
            {category.groups.map(g => {
              const done = completedGroups.includes(g);
              return (
                <span
                  key={g.id}
                  className={`px-2 py-0.5 rounded text-[0.65rem] font-medium ${
                    done
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-slate-700/50 text-slate-500'
                  }`}
                >
                  {done ? '✅' : '⏳'} {g.name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Available teams */}
      <div className="mb-6">
        <p className="text-xs text-slate-400 mb-2">Đội có thể chọn ({qualifiedTeams.length - assignedTeams.size} đội còn lại):</p>
        <div className="flex flex-wrap gap-1.5">
          {qualifiedTeams.map(t => (
            <span
              key={t.team}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                assignedTeams.has(t.team)
                  ? 'bg-slate-700/50 text-slate-500 line-through'
                  : t.rank === 1
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/20'
                  : t.rank === 2
                  ? 'bg-violet-500/15 text-violet-300 border border-violet-500/20'
                  : 'bg-slate-500/15 text-slate-300 border border-slate-500/20'
              }`}
            >
              {t.rank === 1 ? '🥇' : t.rank === 2 ? '🥈' : t.rank === 3 ? '🥉' : `#${t.rank}`} {t.team} ({t.groupName})
            </span>
          ))}
        </div>
      </div>

      {/* Matchups — bracket style */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        {matchups.map((matchup, idx) => (
          <div key={idx} className="relative group">
            {/* Match number label */}
            <span className="absolute -top-2 left-3 px-1.5 text-[0.6rem] font-bold text-violet-400 bg-slate-800 rounded z-10">
              Trận {hasExistingKnockout ? existingFirstRound + idx + 1 : idx + 1}
            </span>
            <div className="bg-slate-900/60 border border-white/10 rounded-lg overflow-hidden hover:border-violet-500/30 transition-all">
              {/* Team 1 */}
              <select
                value={matchup.team1 || ''}
                onChange={e => updateMatchup(idx, 'team1', e.target.value || null)}
                className={`w-full px-3 py-2.5 text-sm border-b border-white/5 outline-none cursor-pointer transition-colors ${
                  matchup.team1
                    ? 'bg-slate-900/80 text-white font-medium'
                    : 'bg-slate-900/40 text-slate-500 italic'
                } hover:bg-slate-800/80 focus:bg-slate-800`}
              >
                <option value="">Chọn đội...</option>
                {qualifiedTeams
                  .filter(t => !assignedTeams.has(t.team) || t.team === matchup.team1)
                  .map(t => (
                    <option key={t.team} value={t.team}>
                      {t.rank === 1 ? '🥇' : t.rank === 2 ? '🥈' : t.rank === 3 ? '🥉' : `#${t.rank}`} {t.team} (Bảng {t.groupName})
                    </option>
                  ))}
              </select>
              {/* Team 2 */}
              <select
                value={matchup.team2 || ''}
                onChange={e => updateMatchup(idx, 'team2', e.target.value || null)}
                className={`w-full px-3 py-2.5 text-sm outline-none cursor-pointer transition-colors ${
                  matchup.team2
                    ? 'bg-slate-900/80 text-white font-medium'
                    : 'bg-slate-900/40 text-slate-500 italic'
                } hover:bg-slate-800/80 focus:bg-slate-800`}
              >
                <option value="">Chọn đội...</option>
                {qualifiedTeams
                  .filter(t => !assignedTeams.has(t.team) || t.team === matchup.team2)
                  .map(t => (
                    <option key={t.team} value={t.team}>
                      {t.rank === 1 ? '🥇' : t.rank === 2 ? '🥈' : t.rank === 3 ? '🥉' : `#${t.rank}`} {t.team} (Bảng {t.groupName})
                    </option>
                  ))}
              </select>
            </div>
            {/* Delete button */}
            {matchups.length > 1 && (
              <button
                onClick={() => removeMatchup(idx)}
                className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-500/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg text-xs"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Add matchup + validation */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {availableTeams.length >= 2 && (
          <button
            onClick={addMatchup}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm cặp đấu
          </button>
        )}

        {!isPowerOf2 && matchups.length > 0 && (
          <span className="text-xs text-amber-400">
            ⚠ Tổng số cặp vòng 1 phải là 2, 4, 8, 16 (hiện: {totalFirstRound})
            {incompleteGroups.length > 0 && ' — có thể thêm sau khi các bảng khác hoàn thành'}
          </span>
        )}
      </div>

      {/* Third place option — only for full setup or final incremental */}
      {(!hasExistingKnockout || isPowerOf2) && (
        <label className="flex items-center gap-2 mb-6 cursor-pointer">
          <input
            type="checkbox"
            checked={hasThirdPlace}
            onChange={e => setHasThirdPlace(e.target.checked)}
            className="w-4 h-4 rounded border-white/20 bg-slate-800 text-violet-500 focus:ring-violet-500"
          />
          <span className="text-sm text-slate-300">Trận tranh hạng 3</span>
        </label>
      )}

      {/* Generate button */}
      <button
        onClick={handleGenerate}
        disabled={!isValid || saving}
        className={`w-full py-3 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
          isValid && !saving
            ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white hover:from-violet-400 hover:to-fuchsia-400 shadow-lg shadow-violet-500/20'
            : 'bg-slate-700/50 text-slate-500 cursor-not-allowed'
        }`}
      >
        {saving ? (
          'Đang tạo...'
        ) : hasExistingKnockout ? (
          <>
            <Plus className="w-4 h-4" />
            Thêm {matchups.length} cặp đấu{isPowerOf2 ? ` → ${getRoundName(totalFirstRound)}` : ''}
          </>
        ) : (
          <>
            <Trophy className="w-4 h-4" />
            Tạo vòng loại trực tiếp ({matchups.length} cặp{isPowerOf2 ? ` → ${getRoundName(matchups.length)}` : ''})
          </>
        )}
      </button>
    </div>
  );
}
