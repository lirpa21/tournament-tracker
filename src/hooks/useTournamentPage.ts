'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { generateKnockoutMatches, calcStandingsBySport } from '@/lib/tournament-logic';
import { TournamentFull, Match, CategoryFull } from '@/types/tournament';
import { getTournament, saveMatchResult, checkAndGenerateKnockout, advanceKnockoutWinner, resetThirdPlaceDecision, checkIsCollaborator, refreshKnockoutIfNeeded, resetKnockoutMatch } from '@/lib/db';
import { useAuth } from '@/components/AuthProvider';
import { signOut } from '@/lib/auth';
import { checkIsAdmin } from '@/lib/admin';
import { useRealtimeTournament } from '@/hooks/useRealtimeTournament';

export type TabType = 'groups' | 'knockout' | 'setup';

export interface PreviewBracket {
  matches: Match[];
  thirdPlaceMatch: Match | null;
  thirdPlaceTie?: {
    candidates: {
      team: string;
      groupIdx: number;
      groupName: string;
      stats: { pts: number; gd: number; gf: number; pointsWon?: number; pointsLost?: number };
    }[];
  };
}

export function useTournamentPage() {
  const router = useRouter();
  const params = useParams();
  const tournamentId = params.id as string;
  const { user } = useAuth();

  const [tournament, setTournament] = useState<TournamentFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('groups');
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

    if (selectedMatch.type !== 'group' && !matchWinner) {
      if (score1 > score2) {
        matchWinner = selectedMatch.team1;
      } else if (score2 > score1) {
        matchWinner = selectedMatch.team2;
      } else if (penalty1 !== null && penalty2 !== null) {
        matchWinner = penalty1 > penalty2 ? selectedMatch.team1 : selectedMatch.team2;
      }
    }

    const savedMatch = selectedMatch;
    const savedCategory = activeCategory;
    setMatchModalOpen(false);
    setSelectedMatch(null);

    // Optimistic local state update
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
        await refreshKnockoutIfNeeded(savedCategory.id, tournamentId);
        const generated = await checkAndGenerateKnockout(tournamentId, savedCategory.id);
        if (generated) {
          setActiveTab('knockout');
        }
      }

      loadTournament();
    } catch (e) {
      console.error('Error saving match:', e);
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

  // Generate preview bracket for group_knockout when no real knockout yet
  const hasKnockout = activeCategory ? activeCategory.knockoutMatches.length > 0 : false;
  const progress = getGroupProgress();

  const previewBracket: PreviewBracket | null = (() => {
    if (!activeCategory) return null;
    if (hasKnockout || activeCategory.format !== 'group_knockout') return null;
    if (activeCategory.groups.length === 0) return null;
    if ([5, 6, 7].includes(activeCategory.groups.length)) return null;

    const numGroups = activeCategory.groups.length;
    const groupNames = activeCategory.groups.map(g => g.name);

    const qualified: { team: string; groupIdx: number; rank: number }[] = [];
    const thirdPlaceCandidates: { team: string; groupIdx: number; label: string; standings: { pts: number; gd: number; pointsWon?: number; pointsLost?: number } }[] = [];

    activeCategory.groups.forEach((group, gIdx) => {
      const allPlayed = group.matches.length > 0 && group.matches.every(m => m.played);
      const label = groupNames[gIdx]?.replace('Bảng ', '') || String.fromCharCode(65 + gIdx);

      if (allPlayed && group.teams.length >= 2) {
        const standings = calcStandingsBySport(group.teams, group.matches, activeCategory.sport_type);
        const top2Tied = standings[0]?.tiedRank || standings[1]?.tiedRank;
        if (top2Tied && group.rank_override?.length) {
          qualified.push({ team: `${group.rank_override[0]}§Nhất bảng ${label}`, groupIdx: gIdx, rank: 1 });
          qualified.push({ team: `${group.rank_override[1]}§Nhì bảng ${label}`, groupIdx: gIdx, rank: 2 });
        } else {
          qualified.push({ team: `${standings[0].team}§Nhất bảng ${label}`, groupIdx: gIdx, rank: 1 });
          qualified.push({ team: `${standings[1].team}§Nhì bảng ${label}`, groupIdx: gIdx, rank: 2 });
        }
        if (numGroups === 3 && standings.length >= 3) {
          thirdPlaceCandidates.push({
            team: standings[2].team,
            groupIdx: gIdx,
            label,
            standings: { pts: standings[2].pts, gd: standings[2].gd, pointsWon: standings[2].pointsWon, pointsLost: standings[2].pointsLost },
          });
        }
      } else {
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
      thirdPlaceCandidates.sort((a, b) => {
        if (b.standings.pts !== a.standings.pts) return b.standings.pts - a.standings.pts;
        if (b.standings.gd !== a.standings.gd) return b.standings.gd - a.standings.gd;
        const aPtsDiff = (a.standings.pointsWon || 0) - (a.standings.pointsLost || 0);
        const bPtsDiff = (b.standings.pointsWon || 0) - (b.standings.pointsLost || 0);
        return bPtsDiff - aPtsDiff;
      });

      if (thirdPlaceCandidates.length === 3) {
        const c1 = thirdPlaceCandidates[1];
        const c2 = thirdPlaceCandidates[2];
        const c1PtsDiff = (c1.standings.pointsWon || 0) - (c1.standings.pointsLost || 0);
        const c2PtsDiff = (c2.standings.pointsWon || 0) - (c2.standings.pointsLost || 0);
        const isTied = c1.standings.pts === c2.standings.pts
          && c1.standings.gd === c2.standings.gd
          && c1PtsDiff === c2PtsDiff;

        if (isTied) {
          const c0 = thirdPlaceCandidates[0];
          const c0PtsDiff = (c0.standings.pointsWon || 0) - (c0.standings.pointsLost || 0);
          const allThreeTied = c0.standings.pts === c1.standings.pts
            && c0.standings.gd === c1.standings.gd
            && c0PtsDiff === c1PtsDiff;

          const tiedCandidates = allThreeTied
            ? thirdPlaceCandidates
            : [c1, c2];

          const eliminatedIdx = activeCategory.eliminated_third_group;
          if (eliminatedIdx !== null && eliminatedIdx !== undefined) {
            for (const c of thirdPlaceCandidates) {
              if (c.groupIdx === eliminatedIdx) continue;
              const teamLabel = c.team ? `${c.team}§3rd ${c.label}` : `§3rd bảng ${c.label}`;
              qualified.push({ team: teamLabel, groupIdx: c.groupIdx, rank: 3 });
            }
          } else {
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
          for (let i = 0; i < 2 && i < thirdPlaceCandidates.length; i++) {
            const c = thirdPlaceCandidates[i];
            const teamLabel = c.team ? `${c.team}§3rd ${c.label}` : `§3rd bảng ${c.label}`;
            qualified.push({ team: teamLabel, groupIdx: c.groupIdx, rank: 3 });
          }
        }
      } else {
        for (let i = 0; i < 2 && i < thirdPlaceCandidates.length; i++) {
          const c = thirdPlaceCandidates[i];
          const teamLabel = c.team ? `${c.team}§3rd ${c.label}` : `§3rd bảng ${c.label}`;
          qualified.push({ team: teamLabel, groupIdx: c.groupIdx, rank: 3 });
        }
      }
    }

    const { roundMatches } = generateKnockoutMatches(qualified, numGroups);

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

  return {
    // Core data
    tournament,
    tournamentId,
    loading,
    user,
    activeCategory,
    hasMultipleCategories,

    // Tab state
    activeTab,
    setActiveTab,
    activeCategoryIdx,
    setActiveCategoryIdx,
    mobileGroupIdx,
    setMobileGroupIdx,

    // Permissions
    isOwner,
    isCollaborator,
    isAdminUser,
    canEdit,

    // Modal states
    selectedMatch,
    setSelectedMatch,
    matchModalOpen,
    setMatchModalOpen,
    championOpen,
    setChampionOpen,
    settingsOpen,
    setSettingsOpen,
    shareStatus,
    lockMessage,
    setLockMessage,

    // Refs
    contentRef,

    // Computed
    hasKnockout,
    progress,
    previewBracket,
    lockedGroupIds,

    // Handlers
    loadTournament,
    handleMatchClick,
    handleSaveMatch,
    handleSignOut,
    handleShare,
  };
}
