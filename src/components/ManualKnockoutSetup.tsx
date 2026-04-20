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
  // Check if all group matches are done
  const allGroupsDone = category.groups.every(g =>
    g.matches.filter(m => m.type === 'group').every(m => m.played)
  );

  // For 5/6/7 groups (manual knockout): allow setup even if groups are not done
  const isManualKnockout = [5, 6, 7].includes(category.groups.length);
  if ((!isManualKnockout && !allGroupsDone) || !canEdit) return null;
  if (category.knockoutMatches.length > 0) return null; // Already generated

  // Collect qualified teams from all groups
  const qualifiedTeams: { team: string; groupName: string; rank: number }[] = [];
  const sportType = (category.sport_type || 'football') as SportType;

  category.groups.forEach((group, gIdx) => {
    const groupMatches = group.matches.filter(m => m.type === 'group');
    const standings = calcStandingsBySport(group.teams, groupMatches, sportType);
    const label = group.name.replace('Bảng ', '');

    // Use rank_override if available for top 2
    const top2Tied = standings.length >= 2 && (standings[0].tiedRank || standings[1].tiedRank);
    if (top2Tied && group.rank_override?.length) {
      // Add all override-resolved teams with their resolved rank
      group.rank_override.forEach((team, i) => {
        qualifiedTeams.push({ team, groupName: label, rank: i + 1 });
      });
      // Add remaining teams not in override
      let nextRank = group.rank_override.length + 1;
      for (const s of standings) {
        if (!group.rank_override.includes(s.team)) {
          qualifiedTeams.push({ team: s.team, groupName: label, rank: nextRank++ });
        }
      }
    } else {
      // Add all teams with their rank
      standings.forEach((s, i) => {
        qualifiedTeams.push({ team: s.team, groupName: label, rank: i + 1 });
      });
    }
  });

  // Determine initial matchup count from knockout_teams setting
  const knockoutTeams = category.knockout_teams;
  const initialMatchups = knockoutTeams ? knockoutTeams / 2 : 2;
  
  // State: list of matchups (pairs)
  const [matchups, setMatchups] = useState<{ team1: string | null; team2: string | null }[]>(
    Array.from({ length: initialMatchups }, () => ({ team1: null, team2: null }))
  );
  const [saving, setSaving] = useState(false);
  const [hasThirdPlace, setHasThirdPlace] = useState(category.has_third_place);

  // Teams already assigned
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

  // Validate: all matchups must have both teams
  const isValid = matchups.length >= 1 && matchups.every(m => m.team1 && m.team2);
  // Number of matches must be power of 2
  const isPowerOf2 = matchups.length > 0 && (matchups.length & (matchups.length - 1)) === 0;

  const getRoundName = (matchCount: number): string => {
    if (matchCount === 1) return 'Chung Kết';
    if (matchCount === 2) return 'Bán Kết';
    if (matchCount === 4) return 'Tứ Kết';
    return `Vòng ${matchCount * 2}`;
  };

  const handleGenerate = async () => {
    if (!isValid || !isPowerOf2 || saving) return;
    setSaving(true);

    try {
      const { supabase } = await import('@/lib/supabase');

      const allKnockoutMatches: Omit<Match, 'id'>[] = [];
      const kbo = category.knockout_best_of as Record<string, number> | null;

      // First round from user's matchups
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

      // Generate subsequent empty rounds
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

      // Third-place match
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

      const { error } = await supabase
        .from('matches')
        .insert(allKnockoutMatches);

      if (error) throw error;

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
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center">
          <Trophy className="w-5 h-5 text-slate-900" />
        </div>
        <div>
          <h3 className="text-white font-semibold">Thiết lập vòng loại trực tiếp</h3>
          <p className="text-xs text-slate-400">Chọn các cặp đấu từ đội đã qua vòng bảng</p>
        </div>
      </div>

      {/* Available teams */}
      <div className="mb-6">
        <p className="text-xs text-slate-400 mb-2">Đội có thể chọn ({availableTeams.length} đội còn lại):</p>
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

      {/* Matchups */}
      <div className="space-y-3 mb-6">
        {matchups.map((matchup, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="text-xs text-slate-500 w-8 text-right shrink-0">#{idx + 1}</span>
            <select
              value={matchup.team1 || ''}
              onChange={e => updateMatchup(idx, 'team1', e.target.value || null)}
              className="flex-1 px-3 py-2.5 bg-slate-900/50 border border-white/10 rounded-xl text-sm text-white focus:border-violet-500 outline-none"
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
            <span className="text-slate-500 text-xs">vs</span>
            <select
              value={matchup.team2 || ''}
              onChange={e => updateMatchup(idx, 'team2', e.target.value || null)}
              className="flex-1 px-3 py-2.5 bg-slate-900/50 border border-white/10 rounded-xl text-sm text-white focus:border-violet-500 outline-none"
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
            {matchups.length > 1 && (
              <button
                onClick={() => removeMatchup(idx)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
              >
                <X className="w-4 h-4" />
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
          <span className="text-xs text-red-400">
            ⚠ Số cặp phải là 2, 4, 8 hoặc 16 (hiện: {matchups.length})
          </span>
        )}
      </div>

      {/* Third place option */}
      <label className="flex items-center gap-2 mb-6 cursor-pointer">
        <input
          type="checkbox"
          checked={hasThirdPlace}
          onChange={e => setHasThirdPlace(e.target.checked)}
          className="w-4 h-4 rounded border-white/20 bg-slate-800 text-violet-500 focus:ring-violet-500"
        />
        <span className="text-sm text-slate-300">Trận tranh hạng 3</span>
      </label>

      {/* Generate button */}
      <button
        onClick={handleGenerate}
        disabled={!isValid || !isPowerOf2 || saving}
        className={`w-full py-3 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
          isValid && isPowerOf2 && !saving
            ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white hover:from-violet-400 hover:to-fuchsia-400 shadow-lg shadow-violet-500/20'
            : 'bg-slate-700/50 text-slate-500 cursor-not-allowed'
        }`}
      >
        {saving ? (
          'Đang tạo...'
        ) : (
          <>
            <Trophy className="w-4 h-4" />
            Tạo vòng loại trực tiếp ({matchups.length} cặp → {getRoundName(matchups.length)})
          </>
        )}
      </button>
    </div>
  );
}
