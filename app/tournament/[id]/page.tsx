'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { LayoutGrid, Trophy, Users, Share2, Check, Settings } from 'lucide-react';
import { generateKnockoutMatches, calcStandingsBySport } from '@/lib/tournament-logic';
import Header from '@/components/Header';
import GroupCard from '@/components/GroupCard';
import MobileGroupTabs from '@/components/MobileGroupTabs';
import KnockoutBracket from '@/components/KnockoutBracket';
import MatchModal from '@/components/MatchModal';

import TeamSetup from '@/components/TeamSetup';
import ChampionModal from '@/components/ChampionModal';
import TournamentSettingsModal from '@/components/TournamentSettingsModal';
import ExportMenu from '@/components/ExportMenu';
import ThirdPlaceTieResolver from '@/components/ThirdPlaceTieResolver';
import ManualKnockoutSetup from '@/components/ManualKnockoutSetup';
import { TournamentFull, Match, CategoryFull } from '@/types/tournament';
import { getTournament, saveMatchResult, checkAndGenerateKnockout, advanceKnockoutWinner, resetThirdPlaceDecision, checkIsCollaborator, refreshKnockoutIfNeeded, resetKnockoutMatch } from '@/lib/db';
import { useAuth } from '@/components/AuthProvider';
import { signOut } from '@/lib/auth';
import { checkIsAdmin } from '@/lib/admin';
import { useRealtimeTournament } from '@/hooks/useRealtimeTournament';

export default function TournamentPage() {
  const router = useRouter();
  const params = useParams();
  const tournamentId = params.id as string;
  const { user } = useAuth();

  const [tournament, setTournament] = useState<TournamentFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'groups' | 'knockout' | 'setup'>('groups');
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0);
  const [mobileGroupIdx, setMobileGroupIdx] = useState(0);

  // Modal states
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [matchModalOpen, setMatchModalOpen] = useState(false);

  const [championOpen, setChampionOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  // Export refs
  const contentRef = useRef<HTMLDivElement>(null);

  // Permissions
  const isOwner = !!(user && tournament && tournament.user_id === user.id);
  const [isCollaborator, setIsCollaborator] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const canEdit = isOwner || isCollaborator;

  const loadTournament = useCallback(async () => {
    try {
      const data = await getTournament(tournamentId);
      if (!data) {
        router.push('/dashboard');
        return;
      }
      setTournament(data);
    } catch (e) {
      console.error('Error loading tournament:', e);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, router]);

  useEffect(() => {
    loadTournament();
  }, [loadTournament]);

  // Realtime: auto-reload when other users change matches/groups
  const { suppressEcho } = useRealtimeTournament(tournamentId, loadTournament);

  // Check collaborator status
  useEffect(() => {
    if (user && tournamentId && !isOwner) {
      checkIsCollaborator(tournamentId, user.id).then(setIsCollaborator);
    }
  }, [user, tournamentId, isOwner]);

  // Check admin status
  useEffect(() => {
    if (user) {
      checkIsAdmin(user.id).then(setIsAdminUser);
    }
  }, [user]);

  // Current active category
  const activeCategory: CategoryFull | null = tournament?.categories?.[activeCategoryIdx] || null;
  const hasMultipleCategories = (tournament?.categories?.length || 0) > 1;

  // Match click handler — owners & collaborators can edit
  // Compute locked groups: groups containing teams from played knockout matches
  const lockedGroupIds = (() => {
    if (!activeCategory) return new Set<string>();
    const playedKnockout = activeCategory.knockoutMatches.filter(m => m.played);
    if (playedKnockout.length === 0) return new Set<string>();

    const knockoutTeams = new Set<string>();
    playedKnockout.forEach(m => {
      if (m.team1) knockoutTeams.add(m.team1);
      if (m.team2) knockoutTeams.add(m.team2);
    });

    const locked = new Set<string>();
    activeCategory.groups.forEach(g => {
      if (g.teams.some(t => knockoutTeams.has(t))) {
        locked.add(g.id);
      }
    });
    return locked;
  })();

  const handleMatchClick = (match: Match) => {
    if (!canEdit) return;
    // Block group match edit if group is locked (teams already played in knockout)
    if (match.type === 'group' && match.group_id && lockedGroupIds.has(match.group_id)) {
      setLockMessage('Không thể chỉnh sửa trận vòng bảng khi đã có đội trong bảng này thi đấu vòng knockout.\n\nĐể sửa, hãy vào Vòng Loại Trực Tiếp → mở trận knockout → bấm "Huỷ kết quả" trước.');
      return;
    }
    setSelectedMatch(match);
    setMatchModalOpen(true);
  };

  // Save match result — optimistic update for instant feel
  const handleSaveMatch = async (score1: number, score2: number, penalty1: number | null, penalty2: number | null, sets: number[][] | null, winner: string | null) => {
    if (!selectedMatch || !tournament || !canEdit || !activeCategory) return;

    let matchWinner = winner;

    // For football group matches, winner is not needed
    // For knockout, determine winner
    if (selectedMatch.type !== 'group' && !matchWinner) {
      if (score1 > score2) {
        matchWinner = selectedMatch.team1;
      } else if (score2 > score1) {
        matchWinner = selectedMatch.team2;
      } else if (penalty1 !== null && penalty2 !== null) {
        matchWinner = penalty1 > penalty2 ? selectedMatch.team1 : selectedMatch.team2;
      }
    }

    // 1. Close modal immediately (optimistic)
    const savedMatch = selectedMatch;
    const savedCategory = activeCategory;
    setMatchModalOpen(false);
    setSelectedMatch(null);

    // 2. Optimistic local state update — apply score instantly
    setTournament(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        categories: prev.categories.map(cat => {
          if (cat.id !== savedCategory.id) return cat;
          const updateMatches = (matches: Match[]) =>
            matches.map(m => m.id === savedMatch.id ? {
              ...m,
              score1,
              score2,
              penalty1,
              penalty2,
              winner: matchWinner,
              sets: sets ? JSON.stringify(sets) as unknown as null : m.sets,
              played: savedMatch.type === 'group' || matchWinner !== null,
            } as Match : m);
          return {
            ...cat,
            groups: cat.groups.map(g => ({
              ...g,
              matches: updateMatches(g.matches),
            })),
            knockoutMatches: updateMatches(cat.knockoutMatches),
          };
        }),
      };
    });

    // 3. Save in background + reload for consistency
    try {
      suppressEcho();
      await saveMatchResult(savedMatch.id, score1, score2, penalty1, penalty2, matchWinner, sets, savedMatch.type as 'group' | 'knockout');

      if (savedMatch.type === 'knockout' && matchWinner && savedMatch.round_index !== null) {
        const loser = matchWinner === savedMatch.team1 ? savedMatch.team2! : savedMatch.team1!;
        await advanceKnockoutWinner(
          tournamentId,
          savedCategory.id,
          savedMatch.round_index,
          savedMatch.match_index,
          matchWinner,
          loser
        );

        const finalRoundIndex = Math.max(...savedCategory.knockoutMatches.map(m => m.round_index || 0));
        if (savedMatch.round_index === finalRoundIndex && savedMatch.match_index === 0) {
          setChampionOpen(true);
        }
      }

      if (savedMatch.type === 'group') {
        // Refresh knockout bracket if it exists but no match has been played yet
        await refreshKnockoutIfNeeded(savedCategory.id, tournamentId);
        const generated = await checkAndGenerateKnockout(tournamentId, savedCategory.id);
        if (generated) {
          setActiveTab('knockout');
        }
      }

      // Background reload for full consistency (realtime data, knockout brackets, etc.)
      loadTournament();
    } catch (e) {
      console.error('Error saving match:', e);
      // Rollback: reload from server on error
      loadTournament();
    }
  };



  const handleSignOut = async () => {
    await signOut();
    router.push('/auth/login');
  };

  const getGroupProgress = () => {
    if (!activeCategory) return { played: 0, total: 0, percent: 0 };
    const total = activeCategory.groups.reduce((sum, g) => sum + g.matches.length, 0);
    const played = activeCategory.groups.reduce((sum, g) => sum + g.matches.filter(m => m.played).length, 0);
    const percent = total > 0 ? Math.round((played / total) * 100) : 0;
    return { played, total, percent };
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/tournament/${tournamentId}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus('copied');
      setTimeout(() => setShareStatus('idle'), 2000);
    } catch {
      // Fallback for older browsers
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setShareStatus('copied');
      setTimeout(() => setShareStatus('idle'), 2000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Đang tải giải đấu...</p>
        </div>
      </div>
    );
  }

  if (!tournament || !activeCategory) return null;

  const progress = getGroupProgress();
  const hasKnockout = activeCategory.knockoutMatches.length > 0;

  // Generate preview bracket for group_knockout when no real knockout yet
  // Skip for 5/6/7 groups (they use ManualKnockoutSetup)
  const previewBracket = (() => {
    if (hasKnockout || activeCategory.format !== 'group_knockout') return null;
    if (activeCategory.groups.length === 0) return null;
    if ([5, 6, 7].includes(activeCategory.groups.length)) return null;

    const numGroups = activeCategory.groups.length;
    const groupNames = activeCategory.groups.map(g => g.name); // "Bảng A", "Bảng B"...

    // Build qualified list with placeholders or real team names
    const qualified: { team: string; groupIdx: number; rank: number }[] = [];
    const thirdPlaceCandidates: { team: string; groupIdx: number; label: string; standings: { pts: number; gd: number; pointsWon?: number; pointsLost?: number } }[] = [];

    activeCategory.groups.forEach((group, gIdx) => {
      const allPlayed = group.matches.length > 0 && group.matches.every(m => m.played);
      const label = groupNames[gIdx]?.replace('Bảng ', '') || String.fromCharCode(65 + gIdx);

      if (allPlayed && group.teams.length >= 2) {
        // Group completed - real team name § group origin label
        const standings = calcStandingsBySport(group.teams, group.matches, activeCategory.sport_type);
        // Use rank_override for tie-resolved groups
        const top2Tied = standings[0]?.tiedRank || standings[1]?.tiedRank;
        if (top2Tied && group.rank_override?.length) {
          qualified.push({ team: `${group.rank_override[0]}§Nhất bảng ${label}`, groupIdx: gIdx, rank: 1 });
          qualified.push({ team: `${group.rank_override[1]}§Nhì bảng ${label}`, groupIdx: gIdx, rank: 2 });
        } else {
          qualified.push({ team: `${standings[0].team}§Nhất bảng ${label}`, groupIdx: gIdx, rank: 1 });
          qualified.push({ team: `${standings[1].team}§Nhì bảng ${label}`, groupIdx: gIdx, rank: 2 });
        }
        // Collect 3rd for comparison
        if (numGroups === 3 && standings.length >= 3) {
          thirdPlaceCandidates.push({
            team: standings[2].team,
            groupIdx: gIdx,
            label,
            standings: { pts: standings[2].pts, gd: standings[2].gd, pointsWon: standings[2].pointsWon, pointsLost: standings[2].pointsLost },
          });
        }
      } else {
        // Group not done - empty name § label (shows TBD in card, label outside)
        qualified.push({ team: `§Nhất bảng ${label}`, groupIdx: gIdx, rank: 1 });
        qualified.push({ team: `§Nhì bảng ${label}`, groupIdx: gIdx, rank: 2 });
        if (numGroups === 3) {
          thirdPlaceCandidates.push({
            team: '',
            groupIdx: gIdx,
            label,
            standings: { pts: 0, gd: 0 },
          });
        }
      }
    });

    // For 3 groups: add best 2 third-place teams
    if (numGroups === 3) {
      const allGroupsDone = activeCategory.groups.every(g =>
        g.matches.length > 0 && g.matches.every(m => m.played)
      );

      if (!allGroupsDone) {
        // Groups not done — show generic setup-style labels (no prediction)
        const genericQF = [
          { team1: '§Nhất bảng 2 đội', team2: '§Ba bảng 3 đội(2)' },
          { team1: '§Nhất bảng 3 đội(1)', team2: '§Nhì bảng 3 đội(2)' },
          { team1: '§Nhất bảng 3 đội(2)', team2: '§Nhì bảng 3 đội(1)' },
          { team1: '§Nhì bảng 2 đội', team2: '§Ba bảng 3 đội(1)' },
        ];
        const previewMatches: Match[] = [];
        genericQF.forEach((m, i) => {
          previewMatches.push({
            id: `preview-${i}`,
            tournament_id: '', category_id: '', group_id: null,
            type: 'knockout', round_index: 0, match_index: i,
            round_name: 'Tứ kết',
            team1: m.team1, team2: m.team2,
            score1: null, score2: null, penalty1: null, penalty2: null,
                  sets: null, best_of: null, played: false, winner: null,
          });
        });
        // Semi-finals
        for (let i = 0; i < 2; i++) {
          previewMatches.push({
            id: `preview-sf-${i}`,
            tournament_id: '', category_id: '', group_id: null,
            type: 'knockout', round_index: 1, match_index: i,
            round_name: 'Bán kết',
            team1: null, team2: null,
            score1: null, score2: null, penalty1: null, penalty2: null,
                  sets: null, best_of: null, played: false, winner: null,
          });
        }
        // Final
        previewMatches.push({
          id: 'preview-final',
          tournament_id: '', category_id: '', group_id: null,
          type: 'knockout', round_index: 2, match_index: 0,
          round_name: 'Chung kết',
          team1: null, team2: null,
          score1: null, score2: null, penalty1: null, penalty2: null,
                sets: null, best_of: null, played: false, winner: null,
        });

        const thirdPlacePreview = activeCategory.has_third_place ? {
          id: 'preview-3rd',
          tournament_id: '', category_id: '', group_id: null,
          type: 'thirdplace' as const,
          round_index: null, match_index: 0, round_name: 'Tranh Hạng 3',
          team1: null, team2: null,
          score1: null, score2: null, penalty1: null, penalty2: null,
                sets: null, best_of: null, played: false, winner: null,
        } : null;

        return { matches: previewMatches, thirdPlaceMatch: thirdPlacePreview };
      }

      // All groups done — process 3rd-place with real data
      // Sort by pts → gd → point diff
      thirdPlaceCandidates.sort((a, b) => {
        if (b.standings.pts !== a.standings.pts) return b.standings.pts - a.standings.pts;
        if (b.standings.gd !== a.standings.gd) return b.standings.gd - a.standings.gd;
        const aPtsDiff = (a.standings.pointsWon || 0) - (a.standings.pointsLost || 0);
        const bPtsDiff = (b.standings.pointsWon || 0) - (b.standings.pointsLost || 0);
        return bPtsDiff - aPtsDiff;
      });

      if (thirdPlaceCandidates.length === 3) {
        // Check if position 2 and 3 are tied (meaning we can't determine which 2 advance)
        const c1 = thirdPlaceCandidates[1];
        const c2 = thirdPlaceCandidates[2];
        const c1PtsDiff = (c1.standings.pointsWon || 0) - (c1.standings.pointsLost || 0);
        const c2PtsDiff = (c2.standings.pointsWon || 0) - (c2.standings.pointsLost || 0);
        const isTied = c1.standings.pts === c2.standings.pts
          && c1.standings.gd === c2.standings.gd
          && c1PtsDiff === c2PtsDiff;

        if (isTied) {
          // Also check if pos 0 is tied with pos 1 (all 3 equal)
          const c0 = thirdPlaceCandidates[0];
          const c0PtsDiff = (c0.standings.pointsWon || 0) - (c0.standings.pointsLost || 0);
          const allThreeTied = c0.standings.pts === c1.standings.pts
            && c0.standings.gd === c1.standings.gd
            && c0PtsDiff === c1PtsDiff;

          // Determine which candidates are tied
          const tiedCandidates = allThreeTied
            ? thirdPlaceCandidates  // All 3 tied
            : [c1, c2];            // Only positions 2-3 tied

          // Check if BTC already resolved
          const eliminatedIdx = activeCategory.eliminated_third_group;
          if (eliminatedIdx !== null && eliminatedIdx !== undefined) {
            // Use BTC decision: add all except eliminated
            for (const c of thirdPlaceCandidates) {
              if (c.groupIdx === eliminatedIdx) continue;
              const teamLabel = c.team ? `${c.team}§3rd ${c.label}` : `§3rd bảng ${c.label}`;
              qualified.push({ team: teamLabel, groupIdx: c.groupIdx, rank: 3 });
            }
          } else {
            // Not resolved yet — return tie info for UI
            return {
              matches: [],
              thirdPlaceMatch: null,
              thirdPlaceTie: {
                candidates: tiedCandidates.map(c => ({
                  team: c.team,
                  groupIdx: c.groupIdx,
                  groupName: `Bảng ${c.label}`,
                  stats: {
                    pts: c.standings.pts,
                    gd: c.standings.gd,
                    gf: 0,
                    pointsWon: c.standings.pointsWon,
                    pointsLost: c.standings.pointsLost,
                  },
                })),
              },
            };
          }
        } else {
          // No tie — pick best 2 normally
          for (let i = 0; i < 2 && i < thirdPlaceCandidates.length; i++) {
            const c = thirdPlaceCandidates[i];
            const teamLabel = c.team ? `${c.team}§3rd ${c.label}` : `§3rd bảng ${c.label}`;
            qualified.push({ team: teamLabel, groupIdx: c.groupIdx, rank: 3 });
          }
        }
      } else {
        // Less than 3 candidates (shouldn't happen)
        for (let i = 0; i < 2 && i < thirdPlaceCandidates.length; i++) {
          const c = thirdPlaceCandidates[i];
          const teamLabel = c.team ? `${c.team}§3rd ${c.label}` : `§3rd bảng ${c.label}`;
          qualified.push({ team: teamLabel, groupIdx: c.groupIdx, rank: 3 });
        }
      }
    }

    const { roundMatches } = generateKnockoutMatches(qualified, numGroups);

    // Convert to Match[] for KnockoutBracket
    const previewMatches: Match[] = roundMatches.map((m, i) => ({
      id: `preview-${i}`,
      tournament_id: '',
      category_id: '',
      group_id: null,
      type: 'knockout' as const,
      round_index: m.roundIndex,
      match_index: m.matchIndex,
      round_name: m.roundName,
      team1: m.team1,
      team2: m.team2,
      score1: null, score2: null,
      penalty1: null, penalty2: null,
            sets: null, best_of: null, played: false, winner: null,
    }));

    // Third place preview
    const thirdPlacePreview: Match | null = activeCategory.has_third_place ? {
      id: 'preview-3rd',
      tournament_id: '',
      category_id: '',
      group_id: null,
      type: 'thirdplace' as const,
      round_index: null,
      match_index: 0,
      round_name: 'Tranh Hạng 3',
      team1: null, team2: null,
      score1: null, score2: null,
      penalty1: null, penalty2: null,
            sets: null, best_of: null, played: false, winner: null,
    } : null;

    return { matches: previewMatches, thirdPlaceMatch: thirdPlacePreview };
  })();

  return (
    <>
      <Header
        onReset={() => router.push('/create')}
        showReset={isOwner}
        userEmail={user?.email}
        onSignOut={user ? handleSignOut : undefined}
        isAdmin={isAdminUser}
      />

      <main className="max-w-[1500px] mx-auto px-6 py-6">
        <div className="flex flex-col gap-3 mb-4">
          {/* Row: title (+ badge & buttons on desktop) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-white">{tournament.name}</h2>
              {/* Badge — hidden on mobile, shown inline on desktop */}
              {!isOwner && (
                <span className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
                  isCollaborator
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}>
                  {isCollaborator ? '🤝 Cộng tác viên' : '👁️ Chế độ xem'}
                </span>
              )}
            </div>
            {/* Buttons — hidden on mobile, shown on desktop */}
            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={handleShare}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  shareStatus === 'copied'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-800/50 text-slate-400 border border-white/10 hover:bg-white/5 hover:text-white'
                }`}
              >
                {shareStatus === 'copied' ? (
                  <><Check className="w-4 h-4" /> Đã copy link!</>
                ) : (
                  <><Share2 className="w-4 h-4" /> Chia sẻ</>
                )}
              </button>
              {isOwner && (
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all bg-slate-800/50 text-slate-400 border border-white/10 hover:bg-white/5 hover:text-white"
                >
                  <Settings className="w-4 h-4" />
                  Cài đặt
                </button>
              )}
            </div>
          </div>
          {/* Mobile-only row: badge left ← spacer → buttons right */}
          <div className="flex md:hidden items-center justify-between">
            <div>
              {!isOwner && (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                  isCollaborator
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}>
                  {isCollaborator ? '🤝 Cộng tác viên' : '👁️ Chế độ xem'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleShare}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  shareStatus === 'copied'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-800/50 text-slate-400 border border-white/10 hover:bg-white/5 hover:text-white'
                }`}
              >
                {shareStatus === 'copied' ? (
                  <><Check className="w-4 h-4" /> Đã copy link!</>
                ) : (
                  <><Share2 className="w-4 h-4" /> Chia sẻ</>
                )}
              </button>
              {isOwner && (
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all bg-slate-800/50 text-slate-400 border border-white/10 hover:bg-white/5 hover:text-white"
                >
                  <Settings className="w-4 h-4" />
                  Cài đặt
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tournament Info: Date & Location */}
        {(tournament.start_date || tournament.location) && (
          <div className="flex flex-wrap items-center gap-4 mb-4 text-sm text-slate-400">
            {tournament.start_date && (
              <span className="flex items-center gap-1.5">
                📅 {new Date(tournament.start_date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
              </span>
            )}
            {tournament.location && (
              <span className="flex items-center gap-1.5">
                📍 {tournament.location}
              </span>
            )}
          </div>
        )}

        {/* Category Selector — only show if multiple categories */}
        {hasMultipleCategories && (
          <div className="flex gap-2 mb-1 overflow-x-auto pb-2">
            {tournament.categories.map((cat, idx) => (
              <button
                key={cat.id}
                onClick={() => { setActiveCategoryIdx(idx); setActiveTab('groups'); setMobileGroupIdx(0); }}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  activeCategoryIdx === idx
                    ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30 shadow-lg shadow-violet-500/10'
                    : 'bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-white/5 hover:text-slate-300'
                }`}
              >
                {cat.champion && <span>🏆</span>}
                {cat.name}
                {cat.champion && (
                  <span className="text-xs text-amber-400 font-normal ml-1">• {cat.champion}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Check if teams need to be set up */}
        {(() => {
          const needsSetup = activeCategory.format === 'knockout_only'
            ? activeCategory.knockoutMatches.length === 0
            : activeCategory.groups.every(g => g.matches.length === 0);

          if (needsSetup) {
            return (
              <TeamSetup
                category={activeCategory}
                tournamentId={tournamentId}
                isOwner={isOwner}
                onStarted={loadTournament}
              />
            );
          }




          return (
            <>

              {activeCategory.format === 'group_knockout' && (
                <nav className="flex items-center gap-1 mb-6 border-b border-white/5 pb-px">
                  <button
                    onClick={() => setActiveTab('groups')}
                    className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                      activeTab === 'groups'
                        ? 'border-violet-500 text-violet-400'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    Vòng Bảng
                  </button>
                  <button
                    onClick={() => setActiveTab('knockout')}
                    className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                      activeTab === 'knockout'
                        ? 'border-violet-500 text-violet-400'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Trophy className="w-4 h-4" />
                    Vòng Loại Trực Tiếp
                  </button>
                  {canEdit && (
                  <button
                    onClick={() => setActiveTab('setup')}
                    className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                      activeTab === 'setup'
                        ? 'border-violet-500 text-violet-400'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Thiết lập
                  </button>
                  )}
                  {/* Export button — right aligned */}
                  {activeTab !== 'setup' && (
                    <div className="flex-1 flex justify-end border-b-2 border-transparent -mb-px py-1">
                      <ExportMenu
                        targetRef={contentRef}
                        filename={`${tournament.name}-${activeCategory.name}-${activeTab === 'groups' ? 'vòng-bảng' : 'knockout'}`}
                      />
                    </div>
                  )}
                </nav>
              )}

              {/* Groups Tab — for group_knockout and league_only */}
              {(activeTab === 'groups' || activeCategory.format === 'league_only') && activeCategory.format !== 'knockout_only' && (
                <>
                {activeCategory.format !== 'group_knockout' && (
                  <div className="flex justify-end mb-4">
                    <ExportMenu
                      targetRef={contentRef}
                      filename={`${tournament.name}-${activeCategory.name}-bảng-xếp-hạng`}
                    />
                  </div>
                )}

                <MobileGroupTabs
                  groups={activeCategory.groups}
                  activeIndex={mobileGroupIdx}
                  onSelect={setMobileGroupIdx}
                />

                {/* Desktop: show all groups in masonry layout */}
                {(() => {
                  const groups = activeCategory.groups;
                  const numCols = groups.length >= 5 ? 3 :
                    groups.length === 4 ? 2 :
                    groups.length === 3 ? 3 :
                    groups.length === 2 ? 2 : 1;
                  const colsClass = numCols === 3 ? 'cols-3' : numCols === 2 ? 'cols-2' : '';
                  // Reorder for CSS columns: columns flow top→bottom, so we
                  // interleave by column to maintain horizontal reading order
                  // e.g. 5 items, 3 cols → [A,D, B,E, C] renders as:
                  //   Col1: A,D | Col2: B,E | Col3: C
                  const rows = Math.ceil(groups.length / numCols);
                  const reordered: typeof groups = [];
                  for (let col = 0; col < numCols; col++) {
                    for (let row = 0; row < rows; row++) {
                      const idx = row * numCols + col;
                      if (idx < groups.length) reordered.push(groups[idx]);
                    }
                  }
                  return (
                    <div ref={contentRef}
                      className={`hidden lg:block group-grid ${colsClass}`}
                    >
                      {reordered.map(group => (
                        <GroupCard
                          key={group.id}
                          group={group}
                          sportType={activeCategory.sport_type}
                          bestOf={activeCategory.best_of}
                          onMatchClick={handleMatchClick}
                          isOwner={canEdit}
                          onTieResolved={loadTournament}
                        />
                      ))}
                    </div>
                  );
                })()}

                {/* Mobile: show only selected group */}
                <div className="lg:hidden" ref={activeCategory.groups.length <= 1 ? contentRef : undefined}>
                  {activeCategory.groups.length <= 1 ? (
                    activeCategory.groups.map(group => (
                      <GroupCard
                        key={group.id}
                        group={group}
                        sportType={activeCategory.sport_type}
                        bestOf={activeCategory.best_of}
                        onMatchClick={handleMatchClick}
                        isOwner={canEdit}
                        onTieResolved={loadTournament}
                      />
                    ))
                  ) : (
                    activeCategory.groups[mobileGroupIdx] && (
                      <GroupCard
                        key={activeCategory.groups[mobileGroupIdx].id}
                        group={activeCategory.groups[mobileGroupIdx]}
                        sportType={activeCategory.sport_type}
                        bestOf={activeCategory.best_of}
                        onMatchClick={handleMatchClick}
                        isOwner={canEdit}
                        onTieResolved={loadTournament}
                      />
                    )
                  )}
                </div>

                </>
              )}

              {/* Knockout Tab — not for league_only */}
              {(activeTab === 'knockout' || activeCategory.format === 'knockout_only') && activeCategory.format !== 'league_only' && (
                <div ref={contentRef}>
                  {hasKnockout ? (() => {
                    // Enrich real knockout matches with group origin labels
                    let enrichedMatches = activeCategory.knockoutMatches;

                    if (activeCategory.format === 'group_knockout' && activeCategory.groups.length > 0) {
                      // Build team-to-group-origin mapping
                      const teamOrigin = new Map<string, string>();
                      activeCategory.groups.forEach(group => {
                        const label = group.name.replace('Bảng ', '');
                        const allPlayed = group.matches.length > 0 && group.matches.every(m => m.played);
                        if (allPlayed && group.teams.length >= 2) {
                          const standings = calcStandingsBySport(group.teams, group.matches, activeCategory.sport_type);
                          // Use rank_override if available (for tie-resolved groups)
                          const top2Tied = standings[0]?.tiedRank || standings[1]?.tiedRank;
                          const rankNames = ['Nhất', 'Nhì', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám'];

                          if (top2Tied && group.rank_override?.length) {
                            // Map all override entries
                            group.rank_override.forEach((team, i) => {
                              teamOrigin.set(team, `${rankNames[i] || `#${i + 1}`} bảng ${label}`);
                            });
                            // Map remaining non-override teams
                            standings.forEach((s, i) => {
                              if (!group.rank_override!.includes(s.team) && !teamOrigin.has(s.team)) {
                                teamOrigin.set(s.team, `${rankNames[i] || `#${i + 1}`} bảng ${label}`);
                              }
                            });
                          } else {
                            // Map all standings entries
                            standings.forEach((s, i) => {
                              teamOrigin.set(s.team, `${rankNames[i] || `#${i + 1}`} bảng ${label}`);
                            });
                          }
                        }
                      });

                      // Only enrich first-round matches (round_index === 0)
                      if (teamOrigin.size > 0) {
                        enrichedMatches = activeCategory.knockoutMatches.map(m => {
                          if (m.round_index !== 0) return m;
                          const t1Label = m.team1 ? teamOrigin.get(m.team1) : null;
                          const t2Label = m.team2 ? teamOrigin.get(m.team2) : null;
                          if (!t1Label && !t2Label) return m;
                          return {
                            ...m,
                            team1: t1Label ? `${m.team1}§${t1Label}` : m.team1,
                            team2: t2Label ? `${m.team2}§${t2Label}` : m.team2,
                          };
                        });
                      }
                    }

                    return (
                      <div>
                        <KnockoutBracket
                          matches={enrichedMatches}
                          thirdPlaceMatch={activeCategory.thirdPlaceMatch}
                          onMatchClick={(m) => {
                            // Strip § labels before opening modal
                            const clean = {
                              ...m,
                              team1: m.team1?.split('§')[0] || m.team1,
                              team2: m.team2?.split('§')[0] || m.team2,
                            };
                            handleMatchClick(clean);
                          }}
                          hasThirdPlace={activeCategory.has_third_place}
                          bestOf={activeCategory.best_of}
                        />
                        {/* Reset 3rd-place decision button — only for 3-group with tie resolution, before any knockout match played */}
                        {isOwner && activeCategory.groups.length === 3
                          && activeCategory.eliminated_third_group !== null
                          && activeCategory.eliminated_third_group !== undefined
                          && !activeCategory.knockoutMatches.some(m => m.played)
                          && (
                          <div className="mt-4">
                            <button
                              onClick={async () => {
                                if (!confirm('Xoá vòng loại trực tiếp và chọn lại đội hạng 3?')) return;
                                await resetThirdPlaceDecision(activeCategory.id, tournamentId);
                                await loadTournament();
                              }}
                              className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 transition-all"
                            >
                              🔄 Chọn lại đội hạng 3
                            </button>
                          </div>
                        )}
                        {/* For 5/6/7 groups: show ManualKnockoutSetup below bracket to add more matches */}
                        {[5, 6, 7].includes(activeCategory.groups.length) && canEdit && (
                          <ManualKnockoutSetup
                            category={activeCategory}
                            tournamentId={tournamentId}
                            onGenerated={loadTournament}
                            canEdit={canEdit}
                          />
                        )}
                      </div>
                    );
                  })()
                  : activeCategory.format === 'knockout_only' ? null
                  : [5, 6, 7].includes(activeCategory.groups.length) ? (
                    canEdit ? (
                      <ManualKnockoutSetup
                        category={activeCategory}
                        tournamentId={tournamentId}
                        onGenerated={loadTournament}
                        canEdit={canEdit}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center py-16 text-center">
                        <div className="w-16 h-16 bg-gradient-to-br from-amber-400/20 to-orange-500/20 rounded-2xl flex items-center justify-center mb-4">
                          <span className="text-3xl">⏳</span>
                        </div>
                        <h3 className="text-white font-semibold text-lg mb-2">Đang chờ thiết lập vòng loại</h3>
                        <p className="text-sm text-slate-400 max-w-md mb-4">
                          Chủ giải đang thiết lập các cặp đấu vòng loại trực tiếp. Sơ đồ sẽ hiển thị khi có cặp đấu được xác nhận.
                        </p>
                        <div className="flex flex-wrap gap-2 justify-center">
                          {activeCategory.groups.map(g => {
                            const done = g.matches.filter(m => m.type === 'group').length > 0 
                              && g.matches.filter(m => m.type === 'group').every(m => m.played);
                            return (
                              <span key={g.id} className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                                done ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-700/50 text-slate-500'
                              }`}>
                                {done ? '✅' : '⏳'} {g.name}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )
                  ) : previewBracket ? (
                    <div>
                      {progress.percent < 100 && (
                        <div className="flex items-center gap-3 mb-6 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                          <span className="text-amber-400 text-lg">⏳</span>
                          <div className="flex-1">
                            <p className="text-sm text-amber-300 font-medium">Đang thi đấu vòng bảng</p>
                            <p className="text-xs text-slate-400 mt-0.5">{progress.played}/{progress.total} trận ({progress.percent}%) — Sơ đồ sẽ tự động cập nhật khi vòng bảng hoàn thành</p>
                          </div>
                          <div className="w-24 h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                              style={{ width: `${progress.percent}%` }}
                            />
                          </div>
                        </div>
                      )}
                      {/* 3rd-place tie resolver */}
                      {previewBracket.thirdPlaceTie && (
                        <div className="mb-6">
                          <ThirdPlaceTieResolver
                            categoryId={activeCategory.id}
                            candidates={previewBracket.thirdPlaceTie.candidates}
                            eliminatedGroupIdx={activeCategory.eliminated_third_group ?? null}
                            isOwner={isOwner}
                            sportType={activeCategory.sport_type}
                            onResolved={async () => {
                              await checkAndGenerateKnockout(tournamentId, activeCategory.id);
                              await loadTournament();
                            }}
                          />
                        </div>
                      )}
                      {previewBracket.matches.length > 0 && (
                        <KnockoutBracket
                          matches={previewBracket.matches}
                          thirdPlaceMatch={previewBracket.thirdPlaceMatch}
                          onMatchClick={() => {}}
                          hasThirdPlace={activeCategory.has_third_place}
                          bestOf={activeCategory.best_of}
                        />
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Setup Tab — team setup & bracket preview */}
              {activeTab === 'setup' && (
                <div className="space-y-6">
                  <TeamSetup
                    category={activeCategory}
                    tournamentId={tournamentId}
                    isOwner={isOwner}
                    onStarted={loadTournament}
                  />
                </div>
              )}
            </>
          );
        })()}
      </main>

      {/* Settings Modal */}
      <TournamentSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        tournamentId={tournamentId}
        isOwner={isOwner}
        currentName={tournament.name}
        currentDate={tournament.start_date}
        currentLocation={tournament.location}
        onSaved={loadTournament}
      />

      {/* Modals — for owners & collaborators */}
      {canEdit && (
        <>
          <MatchModal
            key={selectedMatch?.id}
            isOpen={matchModalOpen}
            match={selectedMatch}
            showPenalty={selectedMatch?.type !== 'group'}
            sportType={activeCategory?.sport_type}
            bestOf={selectedMatch?.best_of ?? activeCategory?.best_of}
            onSave={handleSaveMatch}
            onClose={() => {
              setMatchModalOpen(false);
              setSelectedMatch(null);
            }}
            onResetKnockout={selectedMatch?.played && (selectedMatch?.type === 'knockout' || selectedMatch?.type === 'thirdplace') ? async () => {
              if (!selectedMatch || !activeCategory) return;
              try {
                await resetKnockoutMatch(selectedMatch.id, activeCategory.id, tournamentId);
                setMatchModalOpen(false);
                setSelectedMatch(null);
                await loadTournament();
              } catch (e) {
                console.error('Error resetting knockout match:', e);
                alert('Lỗi khi huỷ kết quả trận đấu');
              }
            } : undefined}
          />


        </>
      )}

      <ChampionModal
        isOpen={championOpen}
        champion={activeCategory.champion || ''}
        onClose={() => setChampionOpen(false)}
      />

      {/* Lock notification modal */}
      {lockMessage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setLockMessage(null)}
        >
          <div
            className="bg-slate-800 border border-white/10 rounded-2xl w-full max-w-md mx-4 shadow-2xl shadow-black/40 animate-scaleIn"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
              <h3 className="text-white font-semibold">🔒 Bảng đấu đã khóa</h3>
            </div>
            <div className="px-6 py-6">
              <p className="text-slate-300 text-[0.95rem] whitespace-pre-line">{lockMessage}</p>
            </div>
            <div className="flex px-6 py-4 border-t border-white/5 justify-end">
              <button
                onClick={() => setLockMessage(null)}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-medium text-sm hover:from-violet-600 hover:to-fuchsia-600 transition-all"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
