'use client';

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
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

        // Use target knockout size for round naming (or next power of 2)
        const targetSize = category.knockout_teams ? category.knockout_teams / 2 : matchups.length;
        const firstName = isPowerOf2 ? getRoundName(matchups.length) : getRoundName(targetSize);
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

  // Build bracket rounds for preview
  const bracketRounds = useMemo(() => {
    const rounds: { name: string; count: number }[] = [];
    let count = totalFirstRound;
    if (count <= 0 || !isPowerOf2) return rounds;
    rounds.push({ name: getRoundName(count), count });
    while (count > 1) {
      count = Math.floor(count / 2);
      rounds.push({ name: getRoundName(count), count });
    }
    return rounds;
  }, [totalFirstRound, isPowerOf2]);

  // Get team label (rank + group)
  const getTeamLabel = (teamName: string | null) => {
    if (!teamName) return null;
    const found = qualifiedTeams.find(t => t.team === teamName);
    if (!found) return null;
    const rankNames = ['Nhất', 'Nhì', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám'];
    return `${rankNames[found.rank - 1] || `#${found.rank}`} bảng ${found.groupName}`;
  };

  // SVG connector refs
  const bracketRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const drawLines = useCallback(() => {
    if (!bracketRef.current || !svgRef.current || !isPowerOf2 || bracketRounds.length < 2) return;
    const container = bracketRef.current;
    const svg = svgRef.current;

    // Reset transforms
    container.querySelectorAll<HTMLElement>('[data-r]').forEach(el => { el.style.transform = ''; });
    void container.offsetHeight;

    // Reposition later rounds
    for (let rIdx = 1; rIdx < bracketRounds.length; rIdx++) {
      for (let mIdx = 0; mIdx < bracketRounds[rIdx].count; mIdx++) {
        const src1 = container.querySelector(`[data-r="${rIdx - 1}"][data-m="${mIdx * 2}"]`);
        const src2 = container.querySelector(`[data-r="${rIdx - 1}"][data-m="${mIdx * 2 + 1}"]`);
        const dest = container.querySelector(`[data-r="${rIdx}"][data-m="${mIdx}"]`) as HTMLElement;
        if (!src1 || !src2 || !dest) continue;
        const s1 = src1.getBoundingClientRect();
        const s2 = src2.getBoundingClientRect();
        const d = dest.getBoundingClientRect();
        const targetY = (s1.top + s1.height / 2 + s2.top + s2.height / 2) / 2;
        const offset = targetY - (d.top + d.height / 2);
        if (Math.abs(offset) > 0.5) dest.style.transform = `translateY(${offset}px)`;
      }
      void container.offsetHeight;
    }

    // Draw SVG lines
    const cRect = container.getBoundingClientRect();
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const line = (x1: number, y1: number, x2: number, y2: number) => {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', String(x1)); l.setAttribute('y1', String(y1));
      l.setAttribute('x2', String(x2)); l.setAttribute('y2', String(y2));
      l.setAttribute('stroke', 'rgba(139,92,246,0.3)'); l.setAttribute('stroke-width', '2');
      svg.appendChild(l);
    };
    for (let rIdx = 0; rIdx < bracketRounds.length - 1; rIdx++) {
      for (let pIdx = 0; pIdx < bracketRounds[rIdx + 1].count; pIdx++) {
        const m1El = container.querySelector(`[data-r="${rIdx}"][data-m="${pIdx * 2}"]`);
        const m2El = container.querySelector(`[data-r="${rIdx}"][data-m="${pIdx * 2 + 1}"]`);
        const nEl = container.querySelector(`[data-r="${rIdx + 1}"][data-m="${pIdx}"]`);
        if (!m1El || !m2El || !nEl) continue;
        const m1 = m1El.getBoundingClientRect(), m2 = m2El.getBoundingClientRect(), n = nEl.getBoundingClientRect();
        const y1v = m1.top + m1.height / 2 - cRect.top, y2v = m2.top + m2.height / 2 - cRect.top;
        const yN = n.top + n.height / 2 - cRect.top;
        const xS = m1.right - cRect.left, xE = n.left - cRect.left, xM = (xS + xE) / 2;
        line(xS, y1v, xM, y1v); line(xS, y2v, xM, y2v); line(xM, y1v, xM, y2v); line(xM, yN, xE, yN);
      }
    }
  }, [bracketRounds, isPowerOf2]);

  useEffect(() => {
    const timer = requestAnimationFrame(drawLines);
    const handleResize = () => requestAnimationFrame(drawLines);
    window.addEventListener('resize', handleResize);
    return () => { cancelAnimationFrame(timer); window.removeEventListener('resize', handleResize); };
  }, [drawLines, matchups]);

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

      {/* Bracket-style matchup selector */}
      <div className="overflow-x-auto pb-2 mb-4">
        <div ref={bracketRef} className="relative flex gap-0 min-w-max items-start">
          <svg ref={svgRef} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }} />

          {/* First round — selectable */}
          <div className="flex-shrink-0 px-1 flex flex-col" style={{ zIndex: 2 }}>
            <div className="text-center text-xs font-semibold text-amber-400 mb-4 uppercase tracking-wider">
              {getRoundName(totalFirstRound || matchups.length)}
            </div>
            <div className="flex flex-col gap-4">
              {matchups.map((matchup, idx) => {
                const label1 = getTeamLabel(matchup.team1);
                const label2 = getTeamLabel(matchup.team2);
                return (
                  <div key={idx} className="flex items-center gap-0" data-r="0" data-m={idx}>
                    {/* Labels */}
                    <div className="w-24 shrink-0 text-right pr-2 flex flex-col gap-0">
                      <span className={`text-[0.65rem] leading-[26px] truncate ${label1 ? 'text-slate-400' : 'text-transparent'}`}>
                        {label1 || '.'}
                      </span>
                      <span className={`text-[0.65rem] leading-[26px] truncate ${label2 ? 'text-slate-400' : 'text-transparent'}`}>
                        {label2 || '.'}
                      </span>
                    </div>
                    {/* Bracket box */}
                    <div className="relative group">
                      <div className="bg-slate-900/60 border border-white/10 rounded-lg overflow-hidden w-44 hover:border-violet-500/30 transition-all">
                        <select
                          value={matchup.team1 || ''}
                          onChange={e => updateMatchup(idx, 'team1', e.target.value || null)}
                          className={`w-full px-3 py-1.5 text-xs border-b border-white/5 outline-none cursor-pointer ${matchup.team1 ? 'bg-slate-900/80 text-white font-medium' : 'bg-slate-900/40 text-slate-500 italic'} hover:bg-slate-800/80`}
                        >
                          <option value="">Chọn đội...</option>
                          {qualifiedTeams.filter(t => !assignedTeams.has(t.team) || t.team === matchup.team1).map(t => (
                            <option key={t.team} value={t.team}>{t.rank === 1 ? '🥇' : t.rank === 2 ? '🥈' : t.rank === 3 ? '🥉' : `#${t.rank}`} {t.team} ({t.groupName})</option>
                          ))}
                        </select>
                        <select
                          value={matchup.team2 || ''}
                          onChange={e => updateMatchup(idx, 'team2', e.target.value || null)}
                          className={`w-full px-3 py-1.5 text-xs outline-none cursor-pointer ${matchup.team2 ? 'bg-slate-900/80 text-white font-medium' : 'bg-slate-900/40 text-slate-500 italic'} hover:bg-slate-800/80`}
                        >
                          <option value="">Chọn đội...</option>
                          {qualifiedTeams.filter(t => !assignedTeams.has(t.team) || t.team === matchup.team2).map(t => (
                            <option key={t.team} value={t.team}>{t.rank === 1 ? '🥇' : t.rank === 2 ? '🥈' : t.rank === 3 ? '🥉' : `#${t.rank}`} {t.team} ({t.groupName})</option>
                          ))}
                        </select>
                      </div>
                      {matchups.length > 1 && (
                        <button onClick={() => removeMatchup(idx)} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-500/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[0.5rem] leading-none">✕</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Subsequent rounds — TBD */}
          {isPowerOf2 && bracketRounds.slice(1).map((round, rIdx) => (
            <div key={rIdx + 1} className="flex-shrink-0 px-5 flex flex-col" style={{ zIndex: 2 }}>
              <div className="text-center text-xs font-semibold text-violet-400 mb-4 uppercase tracking-wider">
                {round.count === 1 ? `🏆 ${round.name}` : round.name}
              </div>
              <div className="flex flex-col justify-around flex-1" style={{ gap: `${8 + (Math.pow(2, rIdx + 1) - 1) * 40}px` }}>
                {Array.from({ length: round.count }).map((_, mIdx) => (
                  <div key={mIdx} data-r={rIdx + 1} data-m={mIdx} className="bg-slate-900/60 border border-white/5 rounded-lg overflow-hidden w-40">
                    <div className="px-3 py-1.5 text-xs text-slate-600 border-b border-white/5 italic">TBD</div>
                    <div className="px-3 py-1.5 text-xs text-slate-600 italic">TBD</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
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
            Lưu {matchups.length} cặp đấu{isPowerOf2 ? ` → ${getRoundName(matchups.length)}` : ''}
          </>
        )}
      </button>
    </div>
  );
}
