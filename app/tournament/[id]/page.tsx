'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { LayoutGrid, Trophy, Users, Share2, Check, Link } from 'lucide-react';
import Header from '@/components/Header';
import GroupCard from '@/components/GroupCard';
import KnockoutBracket from '@/components/KnockoutBracket';
import MatchModal from '@/components/MatchModal';
import ConfirmModal from '@/components/ConfirmModal';
import TeamSetup from '@/components/TeamSetup';
import ChampionModal from '@/components/ChampionModal';
import CollaboratorManager from '@/components/CollaboratorManager';
import { TournamentFull, Match, CategoryFull } from '@/types/tournament';
import { getTournament, saveMatchResult, checkAndGenerateKnockout, advanceKnockoutWinner, deleteTournament, resetCategoryTeams, checkIsCollaborator } from '@/lib/db';
import { useAuth } from '@/components/AuthProvider';
import { signOut } from '@/lib/auth';
import { checkIsAdmin } from '@/lib/admin';

export default function TournamentPage() {
  const router = useRouter();
  const params = useParams();
  const tournamentId = params.id as string;
  const { user } = useAuth();

  const [tournament, setTournament] = useState<TournamentFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'groups' | 'knockout' | 'setup'>('groups');
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0);

  // Modal states
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [matchModalOpen, setMatchModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [championOpen, setChampionOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle');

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
  const handleMatchClick = (match: Match) => {
    if (!canEdit) return;
    setSelectedMatch(match);
    setMatchModalOpen(true);
  };

  // Save match result
  const handleSaveMatch = async (score1: number, score2: number, penalty1: number | null, penalty2: number | null, sets: number[][] | null, winner: string | null) => {
    if (!selectedMatch || !tournament || !canEdit || !activeCategory) return;

    try {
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

      await saveMatchResult(selectedMatch.id, score1, score2, penalty1, penalty2, matchWinner, sets);

      if (selectedMatch.type === 'knockout' && matchWinner && selectedMatch.round_index !== null) {
        const loser = matchWinner === selectedMatch.team1 ? selectedMatch.team2! : selectedMatch.team1!;
        await advanceKnockoutWinner(
          tournamentId,
          activeCategory.id,
          selectedMatch.round_index,
          selectedMatch.match_index,
          matchWinner,
          loser
        );

        const finalRoundIndex = Math.max(...activeCategory.knockoutMatches.map(m => m.round_index || 0));
        if (selectedMatch.round_index === finalRoundIndex && selectedMatch.match_index === 0) {
          setChampionOpen(true);
        }
      }

      setMatchModalOpen(false);
      setSelectedMatch(null);

      if (selectedMatch.type === 'group') {
        const generated = await checkAndGenerateKnockout(tournamentId, activeCategory.id);
        if (generated) {
          setActiveTab('knockout');
        }
      }

      await loadTournament();
    } catch (e) {
      console.error('Error saving match:', e);
    }
  };

  // Reset tournament — owner only
  const handleReset = async () => {
    if (!isOwner) return;
    setConfirmOpen(false);
    try {
      await deleteTournament(tournamentId);
      router.push('/dashboard');
    } catch (e) {
      console.error('Error deleting tournament:', e);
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

  return (
    <>
      <Header
        tournamentName={tournament.name}
        onReset={() => router.push('/create')}
        showReset={isOwner}
        userEmail={user?.email}
        onSignOut={user ? handleSignOut : undefined}
        isAdmin={isAdminUser}
      />




      <main className="max-w-[1600px] mx-auto px-6 py-6">
        {/* Share + Info Bar */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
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
          <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
            {tournament.categories.map((cat, idx) => (
              <button
                key={cat.id}
                onClick={() => { setActiveCategoryIdx(idx); setActiveTab('groups'); }}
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

          // Check if no matches have been played yet
          const allMatches = [
            ...activeCategory.groups.flatMap(g => g.matches),
            ...activeCategory.knockoutMatches,
          ];
          const hasAnyPlayed = allMatches.some(m => m.played);

          return (
            <>

              {activeCategory.format === 'group_knockout' && (
                <nav className="flex gap-1 mb-6 border-b border-white/5 pb-px">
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
                </nav>
              )}

              {/* Groups Tab — for group_knockout and league_only */}
              {(activeTab === 'groups' || activeCategory.format === 'league_only') && activeCategory.format !== 'knockout_only' && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {activeCategory.groups.map(group => (
                    <GroupCard
                      key={group.id}
                      group={group}
                      sportType={activeCategory.sport_type}
                      bestOf={activeCategory.best_of}
                      onMatchClick={handleMatchClick}
                    />
                  ))}
                </div>
              )}

              {/* Knockout Tab — not for league_only */}
              {(activeTab === 'knockout' || activeCategory.format === 'knockout_only') && activeCategory.format !== 'league_only' && (
                <div>
                  {!hasKnockout && activeCategory.format !== 'knockout_only' ? (
                    <div className="flex flex-col items-center justify-center py-20">
                      <div className="text-5xl mb-4">⏳</div>
                      <h3 className="text-xl font-bold text-white mb-2">Chưa hoàn thành vòng bảng</h3>
                      <p className="text-slate-400 mb-6">
                        Hoàn thành tất cả trận đấu vòng bảng để mở vòng loại trực tiếp
                      </p>
                      <div className="w-80 h-3 bg-slate-800 rounded-full overflow-hidden mb-2">
                        <div
                          className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 rounded-full transition-all duration-500"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                      <span className="text-sm text-slate-500">
                        {progress.played}/{progress.total} trận ({progress.percent}%)
                      </span>
                    </div>
                  ) : (
                    <KnockoutBracket
                      matches={activeCategory.knockoutMatches}
                      thirdPlaceMatch={activeCategory.thirdPlaceMatch}
                      onMatchClick={handleMatchClick}
                      hasThirdPlace={activeCategory.has_third_place}
                    />
                  )}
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
        {/* Collaborator Manager — outside category tabs */}
        {isOwner && (
          <div className="mt-6">
            <CollaboratorManager
              tournamentId={tournamentId}
              isOwner={isOwner}
            />
          </div>
        )}
      </main>

      {/* Modals — for owners & collaborators */}
      {canEdit && (
        <>
          <MatchModal
            isOpen={matchModalOpen}
            match={selectedMatch}
            showPenalty={selectedMatch?.type !== 'group'}
            sportType={activeCategory?.sport_type}
            bestOf={activeCategory?.best_of}
            onSave={handleSaveMatch}
            onClose={() => {
              setMatchModalOpen(false);
              setSelectedMatch(null);
            }}
          />


        </>
      )}

      <ChampionModal
        isOpen={championOpen}
        champion={activeCategory.champion || ''}
        onClose={() => setChampionOpen(false)}
      />
    </>
  );
}
