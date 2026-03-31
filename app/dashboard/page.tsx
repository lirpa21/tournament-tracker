'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Trophy, Plus, Calendar, Users, Swords, Crown, Trash2, Loader2 } from 'lucide-react';
import Header from '@/components/Header';
import { getUserTournaments, getCollaboratingTournaments, getTournamentStats, deleteTournament } from '@/lib/db';
import { checkIsAdmin } from '@/lib/admin';
import { useAuth } from '@/components/AuthProvider';
import { signOut } from '@/lib/auth';
import { Tournament } from '@/types/tournament';
import ConfirmModal from '@/components/ConfirmModal';

interface TournamentWithStats extends Tournament {
  stats?: {
    totalGroupMatches: number;
    playedGroupMatches: number;
    hasKnockout: boolean;
    totalKnockoutMatches: number;
    playedKnockoutMatches: number;
  };
}

export default function Home() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [tournaments, setTournaments] = useState<TournamentWithStats[]>([]);
  const [collabTournaments, setCollabTournaments] = useState<TournamentWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadWithStats = async (list: Tournament[]): Promise<TournamentWithStats[]> => {
    return Promise.all(
      list.map(async (t) => {
        try {
          const stats = await getTournamentStats(t.id);
          return { ...t, stats };
        } catch {
          return { ...t };
        }
      })
    );
  };

  const loadTournaments = async () => {
    if (!user) return;
    try {
      const [owned, collab] = await Promise.all([
        getUserTournaments(user.id),
        getCollaboratingTournaments(user.id),
      ]);
      const [ownedWithStats, collabWithStats] = await Promise.all([
        loadWithStats(owned),
        loadWithStats(collab),
      ]);
      setTournaments(ownedWithStats);
      setCollabTournaments(collabWithStats);
    } catch (e) {
      console.error('Error loading tournaments:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/');
      return;
    }
    loadTournaments();
    checkIsAdmin(user.id).then(setIsAdmin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading]);

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteTournament(deleteId);
      setDeleteId(null);
      await loadTournaments();
    } catch (e) {
      console.error('Error deleting tournament:', e);
    }
  };

  const getStatus = (t: TournamentWithStats) => {
    if (t.champion) return { label: 'Hoàn thành', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', icon: '🏆' };
    const isKnockoutOnly = t.num_groups === 0;
    const isLeague = t.num_groups === 1;
    if (isKnockoutOnly) {
      if (t.stats && t.stats.playedKnockoutMatches > 0) return { label: 'Đang thi đấu', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20', icon: '⚡' };
      return { label: 'Loại trực tiếp', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', icon: '⚡' };
    }
    if (isLeague) {
      if (t.stats && t.stats.playedGroupMatches > 0) return { label: 'Đang thi đấu', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20', icon: '🏅' };
      return { label: 'League', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', icon: '🏅' };
    }
    if (t.stats?.hasKnockout) return { label: 'Đang ở vòng knockout', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20', icon: '⚔️' };
    if (t.stats && t.stats.playedGroupMatches > 0) return { label: 'Vòng bảng', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', icon: '📊' };
    return { label: 'Chưa bắt đầu', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20', icon: '📋' };
  };

  const getProgress = (t: TournamentWithStats) => {
    if (!t.stats) return 0;
    const total = t.stats.totalGroupMatches + t.stats.totalKnockoutMatches;
    const played = t.stats.playedGroupMatches + t.stats.playedKnockoutMatches;
    if (total === 0) return 0;
    return Math.round((played / total) * 100);
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Đang tải...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Header
        tournamentName={undefined}
        onReset={() => {}}
        showReset={false}
        userEmail={user?.email}
        onSignOut={handleSignOut}
        isAdmin={isAdmin}
      />

      <main className="max-w-[1200px] mx-auto px-6 py-8">
        {/* Title + Create Button */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-white">Giải đấu của tôi</h2>
            <p className="text-sm text-slate-400 mt-1">
              {tournaments.length > 0
                ? `${tournaments.length} giải đấu`
                : 'Chưa có giải đấu nào'}
            </p>
          </div>
          <Link
            href="/create"
            className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-semibold hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20 hover:shadow-violet-500/40"
          >
            <Plus className="w-5 h-5" />
            Tạo giải đấu
          </Link>
        </div>

        {/* Empty State */}
        {tournaments.length === 0 && collabTournaments.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-24 h-24 bg-gradient-to-br from-amber-400/20 to-orange-500/20 rounded-3xl flex items-center justify-center mb-6">
              <Trophy className="w-12 h-12 text-amber-400" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Chưa có giải đấu nào</h3>
            <p className="text-slate-400 mb-6 text-center max-w-sm">
              Tạo giải đấu đầu tiên của bạn để bắt đầu theo dõi kết quả
            </p>
            <Link
              href="/create"
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-semibold hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20"
            >
              <Plus className="w-5 h-5" />
              Tạo giải đấu mới
            </Link>
          </div>
        )}

        {/* Tournament Grid */}
        {tournaments.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {tournaments.map((t, i) => {
              const status = getStatus(t);
              const progress = getProgress(t);

              return (
                <div
                  key={t.id}
                  className="group relative bg-slate-800/50 border border-white/5 rounded-2xl overflow-hidden hover:border-violet-500/30 transition-all duration-300 hover:shadow-lg hover:shadow-violet-500/5 animate-fadeIn"
                  style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'both' }}
                >
                  {/* Card Link */}
                  <Link href={`/tournament/${t.id}`} className="block p-6">
                    {/* Status Badge */}
                    <div className="flex items-center justify-between mb-4 pr-8">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${status.color}`}>
                        <span>{status.icon}</span>
                        {status.label}
                      </span>
                      {t.champion && (
                        <div className="flex items-center gap-1 text-amber-400">
                          <Crown className="w-4 h-4 flex-shrink-0" />
                          <span className="text-xs font-medium truncate max-w-[100px]">{t.champion}</span>
                        </div>
                      )}
                    </div>

                    {/* Tournament Name */}
                    <h3 className="text-lg font-bold text-white mb-3 group-hover:text-violet-300 transition-colors line-clamp-2">
                      {t.name}
                    </h3>

                    {/* Info Row */}
                    <div className="flex items-center gap-4 text-xs text-slate-400 mb-4">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDate(t.created_at)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {t.num_groups === 0
                          ? 'Loại trực tiếp'
                          : t.num_groups === 1
                          ? `League • ${t.teams_per_group} đội`
                          : `${t.num_groups} bảng × ${t.teams_per_group} đội`}
                      </span>
                      {t.has_third_place && (
                        <span className="flex items-center gap-1">
                          <Swords className="w-3.5 h-3.5" />
                          Hạng 3
                        </span>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Tiến độ</span>
                        <span className="text-slate-400 font-medium">{progress}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            t.champion
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                              : 'bg-gradient-to-r from-violet-500 to-fuchsia-500'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </Link>

                  {/* Delete Button */}
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      setDeleteId(t.id);
                    }}
                    className="absolute top-4 right-4 p-2 rounded-lg opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                    title="Xóa giải đấu"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Collaborating Tournaments */}
        {collabTournaments.length > 0 && (
          <>
            <div className="flex items-center gap-3 mb-5 mt-10">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 flex items-center justify-center">
                <span className="text-sm">🤝</span>
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Giải đấu cộng tác</h2>
                <p className="text-xs text-slate-500">{collabTournaments.length} giải đấu bạn được mời cập nhật kết quả</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {collabTournaments.map((t, i) => {
                const status = getStatus(t);
                const progress = getProgress(t);
                return (
                  <div
                    key={t.id}
                    className="group relative bg-slate-800/50 border border-emerald-500/10 rounded-2xl overflow-hidden hover:border-emerald-500/30 transition-all duration-300 hover:shadow-lg hover:shadow-emerald-500/5 animate-fadeIn"
                    style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'both' }}
                  >
                    <Link href={`/tournament/${t.id}`} className="block p-6">
                      <div className="flex items-center justify-between mb-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${status.color}`}>
                          <span>{status.icon}</span>
                          {status.label}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          🤝 Cộng tác
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-white mb-3 group-hover:text-emerald-300 transition-colors line-clamp-2">
                        {t.name}
                      </h3>
                      <div className="flex items-center gap-4 text-xs text-slate-400 mb-4">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDate(t.created_at)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {t.num_groups === 0
                            ? 'Loại trực tiếp'
                            : t.num_groups === 1
                            ? `League • ${t.teams_per_group} đội`
                            : `${t.num_groups} bảng × ${t.teams_per_group} đội`}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Tiến độ</span>
                          <span className="text-slate-400 font-medium">{progress}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              t.champion
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                            }`}
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      <ConfirmModal
        isOpen={!!deleteId}
        message="Bạn có chắc muốn xóa giải đấu này? Hành động này không thể hoàn tác."
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </>
  );
}
