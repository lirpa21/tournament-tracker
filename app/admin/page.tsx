'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BarChart3, Users, Trophy, Search, Trash2, Ban,
  ShieldCheck, ShieldOff, ArrowLeft, Activity, UserX,
  TrendingUp, Loader2, ChevronLeft, ChevronRight, ExternalLink, Crown, Mail
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import ConfirmModal from '@/components/ConfirmModal';
import {
  checkIsAdmin, getAdminStats, getAdminUsers, getAdminTournaments,
  adminDeleteTournament, adminBanUser, adminDeleteUser,
  adminPromoteUser, adminDemoteUser,
  AdminStats, AdminUser, AdminTournament
} from '@/lib/admin';
import { authFetch } from '@/lib/authFetch';

type Tab = 'overview' | 'users' | 'tournaments';

export default function AdminPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  // Overview
  const [stats, setStats] = useState<AdminStats | null>(null);

  // Users
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userTotal, setUserTotal] = useState(0);
  const [usersLoading, setUsersLoading] = useState(false);

  // Tournaments
  const [tournaments, setTournaments] = useState<AdminTournament[]>([]);
  const [tournamentSearch, setTournamentSearch] = useState('');
  const [tournamentPage, setTournamentPage] = useState(1);
  const [tournamentTotal, setTournamentTotal] = useState(0);
  const [tournamentsLoading, setTournamentsLoading] = useState(false);
  const [ownerFilter, setOwnerFilter] = useState('');
  const [selectedTournaments, setSelectedTournaments] = useState<Set<string>>(new Set());

  // Confirm modal
  const [confirmAction, setConfirmAction] = useState<{
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Email sending state
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  // Check admin
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/auth/login');
      return;
    }
    checkIsAdmin(user.id).then((admin) => {
      setIsAdmin(admin);
      setCheckingAdmin(false);
      if (!admin) router.push('/dashboard');
    });
  }, [user, authLoading, router]);

  // Load stats
  const loadStats = useCallback(async () => {
    try {
      const data = await getAdminStats();
      setStats(data);
    } catch (e) {
      console.error('Error loading stats:', e);
    }
  }, []);

  // Load users
  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await getAdminUsers(userSearch, userPage);
      setUsers(data.users);
      setUserTotal(data.total);
    } catch (e) {
      console.error('Error loading users:', e);
    } finally {
      setUsersLoading(false);
    }
  }, [userSearch, userPage]);

  // Load tournaments
  const loadTournaments = useCallback(async () => {
    setTournamentsLoading(true);
    try {
      const data = await getAdminTournaments(tournamentSearch, tournamentPage);
      setTournaments(data.tournaments);
      setTournamentTotal(data.total);
    } catch (e) {
      console.error('Error loading tournaments:', e);
    } finally {
      setTournamentsLoading(false);
    }
  }, [tournamentSearch, tournamentPage]);

  // Load data based on active tab
  useEffect(() => {
    if (!isAdmin) return;
    if (activeTab === 'overview') loadStats();
    if (activeTab === 'users') loadUsers();
    if (activeTab === 'tournaments') loadTournaments();
  }, [isAdmin, activeTab, loadStats, loadUsers, loadTournaments]);

  // Handlers
  const handleDeleteTournament = (t: AdminTournament) => {
    setConfirmAction({
      message: `Xoá giải đấu "${t.name}"? Hành động này không thể hoàn tác.`,
      onConfirm: async () => {
        await adminDeleteTournament(t.id);
        setConfirmAction(null);
        setSelectedTournaments(prev => { const n = new Set(prev); n.delete(t.id); return n; });
        loadTournaments();
        loadStats();
      },
    });
  };

  const handleBanUser = (u: AdminUser) => {
    const isBanned = u.banned_until && new Date(u.banned_until) > new Date();
    setConfirmAction({
      message: isBanned
        ? `Mở khoá tài khoản ${u.email}?`
        : `Khoá tài khoản ${u.email}? User sẽ không thể đăng nhập.`,
      onConfirm: async () => {
        await adminBanUser(u.id, !isBanned);
        setConfirmAction(null);
        loadUsers();
      },
    });
  };

  const handleDeleteUser = (u: AdminUser) => {
    setConfirmAction({
      message: `Xoá vĩnh viễn tài khoản ${u.email} và tất cả giải đấu của họ? Không thể hoàn tác!`,
      onConfirm: async () => {
        await adminDeleteUser(u.id);
        setConfirmAction(null);
        loadUsers();
        loadStats();
      },
    });
  };

  const handleToggleAdmin = (u: AdminUser) => {
    if (u.id === user?.id) return; // Cannot change own admin status
    setConfirmAction({
      message: u.is_admin
        ? `Hạ quyền admin của ${u.email}? User sẽ không còn truy cập Admin Dashboard.`
        : `Thăng ${u.email} lên Admin? User sẽ có đầy đủ quyền quản trị.`,
      onConfirm: async () => {
        if (u.is_admin) {
          await adminDemoteUser(u.id);
        } else {
          await adminPromoteUser(u.id);
        }
        setConfirmAction(null);
        loadUsers();
      },
    });
  };

  const handleSendEmail = async (t: AdminTournament) => {
    setSendingEmailId(t.id);
    try {
      const res = await authFetch('/api/email/congratulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: t.owner_email,
          tournamentName: t.name,
          champion: t.champion,
          tournamentId: t.id,
        }),
      });
      if (res.ok) {
        alert(`✅ Đã gửi email chúc mừng đến ${t.owner_email}`);
      } else {
        const data = await res.json();
        alert(`❌ Gửi email thất bại: ${data.error || 'Unknown error'}`);
      }
    } catch {
      alert('❌ Lỗi kết nối khi gửi email');
    } finally {
      setSendingEmailId(null);
    }
  };

  const formatDate = (d: string) => new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formatDateTime = (d: string | null) => d ? new Date(d).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

  const PAGE_SIZE = 20;
  const userTotalPages = Math.ceil(userTotal / PAGE_SIZE);
  const tournamentTotalPages = Math.ceil(tournamentTotal / PAGE_SIZE);

  if (authLoading || checkingAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Đang xác thực quyền admin...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) return null;

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Tổng quan', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'users', label: 'Người dùng', icon: <Users className="w-4 h-4" /> },
    { id: 'tournaments', label: 'Giải đấu', icon: <Trophy className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a1a]">
      {/* Top Bar */}
      <div className="border-b border-white/5 bg-slate-900/50 backdrop-blur-xl">
        <div className="max-w-[1400px] mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors text-sm">
              <ArrowLeft className="w-4 h-4" />
              Dashboard
            </Link>
            <span className="text-slate-600">|</span>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-red-500 to-pink-500 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-white">Admin</span>
            </div>
          </div>
          <span className="text-xs text-slate-500">{user?.email}</span>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-6 py-6">
        {/* Tabs */}
        <nav className="flex gap-1 mb-8 border-b border-white/5 pb-px">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                activeTab === tab.id
                  ? 'border-violet-500 text-violet-400'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="animate-fadeIn">
            {!stats ? (
              <div className="flex justify-center py-20">
                <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                  {[
                    { label: 'Tổng người dùng', value: stats.total_users, icon: <Users className="w-5 h-5" />, color: 'from-violet-500 to-purple-500', bg: 'bg-violet-500/10', tab: 'users' as Tab },
                    { label: 'Tổng giải đấu', value: stats.total_tournaments, icon: <Trophy className="w-5 h-5" />, color: 'from-amber-500 to-orange-500', bg: 'bg-amber-500/10', tab: 'tournaments' as Tab },
                    { label: 'Đang hoạt động', value: stats.active_tournaments, icon: <Activity className="w-5 h-5" />, color: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-500/10', tab: 'tournaments' as Tab },
                    { label: 'Tổng trận đấu', value: stats.total_matches, icon: <BarChart3 className="w-5 h-5" />, color: 'from-cyan-500 to-blue-500', bg: 'bg-cyan-500/10', tab: 'tournaments' as Tab },
                  ].map((card, i) => (
                    <div key={i} onClick={() => setActiveTab(card.tab)} className={`p-5 rounded-2xl ${card.bg} border border-white/5 cursor-pointer hover:border-white/15 hover:scale-[1.02] transition-all`}>
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${card.color} flex items-center justify-center mb-3 text-white`}>
                        {card.icon}
                      </div>
                      <p className="text-2xl font-extrabold text-white">{card.value.toLocaleString()}</p>
                      <p className="text-xs text-slate-400 mt-1">{card.label}</p>
                    </div>
                  ))}
                </div>

                {/* Secondary stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Hoàn thành', value: stats.completed_tournaments, sub: 'giải đấu', tab: 'tournaments' as Tab },
                    { label: 'Trận đã đấu', value: stats.played_matches, sub: `/ ${stats.total_matches} trận`, tab: 'tournaments' as Tab },
                    { label: 'User mới (7 ngày)', value: stats.recent_signups_7d, sub: 'người dùng', icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />, tab: 'users' as Tab },
                    { label: 'Giải mới (7 ngày)', value: stats.recent_tournaments_7d, sub: 'giải đấu', icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />, tab: 'tournaments' as Tab },
                  ].map((s, i) => (
                    <div key={i} onClick={() => setActiveTab(s.tab)} className="p-4 rounded-xl bg-slate-800/30 border border-white/5 cursor-pointer hover:border-white/15 hover:bg-slate-800/50 transition-all">
                      <div className="flex items-center gap-1.5 mb-1">
                        <p className="text-lg font-bold text-white">{s.value}</p>
                        {s.icon}
                      </div>
                      <p className="text-xs text-slate-500">{s.label} <span className="text-slate-600">{s.sub}</span></p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="animate-fadeIn">
            {/* Search */}
            <div className="relative mb-6">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                placeholder="Tìm theo email..."
                value={userSearch}
                onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }}
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-800/50 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-violet-500/50"
              />
            </div>

            {usersLoading ? (
              <div className="flex justify-center py-20">
                <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/5">
                        <th className="text-left py-3 px-4 text-slate-500 font-medium">Email</th>
                        <th className="text-left py-3 px-4 text-slate-500 font-medium">Đăng ký</th>
                        <th className="text-left py-3 px-4 text-slate-500 font-medium">Đăng nhập cuối</th>
                        <th className="text-center py-3 px-4 text-slate-500 font-medium">Giải đấu</th>
                        <th className="text-center py-3 px-4 text-slate-500 font-medium">Trạng thái</th>
                        <th className="text-right py-3 px-4 text-slate-500 font-medium">Hành động</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => {
                        const isBanned = u.banned_until && new Date(u.banned_until) > new Date();
                        return (
                          <tr key={u.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center text-white text-xs font-bold">
                                  {u.email?.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <span className="text-white">{u.email}</span>
                                  {u.is_admin && (
                                    <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/20">ADMIN</span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-400">{formatDate(u.created_at)}</td>
                            <td className="py-3 px-4 text-slate-400">{formatDateTime(u.last_sign_in_at)}</td>
                            <td className="py-3 px-4 text-center text-white font-medium">{u.tournament_count}</td>
                            <td className="py-3 px-4 text-center">
                              {isBanned ? (
                                <span className="px-2 py-0.5 rounded-full text-xs bg-red-500/10 text-red-400 border border-red-500/20">Đã khoá</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Hoạt động</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {/* Admin toggle - not for self */}
                                {u.id !== user?.id && (
                                  <button
                                    onClick={() => handleToggleAdmin(u)}
                                    title={u.is_admin ? 'Hạ quyền admin' : 'Thăng admin'}
                                    className={`p-2 rounded-lg transition-all ${
                                      u.is_admin
                                        ? 'text-red-400 hover:bg-red-500/10'
                                        : 'text-violet-400 hover:bg-violet-500/10'
                                    }`}
                                  >
                                    <Crown className="w-4 h-4" />
                                  </button>
                                )}
                                {/* Ban/Delete - not for admins or self */}
                                {!u.is_admin && u.id !== user?.id && (
                                  <>
                                    <button
                                      onClick={() => handleBanUser(u)}
                                      title={isBanned ? 'Mở khoá' : 'Khoá'}
                                      className={`p-2 rounded-lg transition-all ${
                                        isBanned
                                          ? 'text-emerald-400 hover:bg-emerald-500/10'
                                          : 'text-amber-400 hover:bg-amber-500/10'
                                      }`}
                                    >
                                      {isBanned ? <ShieldOff className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                                    </button>
                                    <button
                                      onClick={() => handleDeleteUser(u)}
                                      title="Xoá user"
                                      className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 transition-all"
                                    >
                                      <UserX className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {userTotalPages > 1 && (
                  <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/5">
                    <span className="text-xs text-slate-500">{userTotal} người dùng</span>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={userPage === 1}
                        onClick={() => setUserPage(p => p - 1)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm text-slate-400">{userPage} / {userTotalPages}</span>
                      <button
                        disabled={userPage === userTotalPages}
                        onClick={() => setUserPage(p => p + 1)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Tournaments Tab */}
        {activeTab === 'tournaments' && (
          <div className="animate-fadeIn">
            {/* Search + Owner Filter */}
            <div className="flex gap-3 mb-6">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Tìm theo tên giải đấu..."
                  value={tournamentSearch}
                  onChange={(e) => { setTournamentSearch(e.target.value); setTournamentPage(1); }}
                  className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-800/50 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-violet-500/50"
                />
              </div>
              <select
                value={ownerFilter}
                onChange={(e) => { setOwnerFilter(e.target.value); setTournamentPage(1); }}
                className="px-4 py-3 rounded-xl bg-slate-800/50 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500/50 appearance-none min-w-[180px]"
              >
                <option value="">Tất cả chủ sở hữu</option>
                {[...new Set(tournaments.map(t => t.owner_email))].sort().map((email) => (
                  <option key={email} value={email}>{email}</option>
                ))}
              </select>
            </div>

            {tournamentsLoading ? (
              <div className="flex justify-center py-20">
                <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
              </div>
            ) : (
              <>
                {/* Bulk action bar */}
                {selectedTournaments.size > 0 && (
                  <div className="flex items-center gap-3 mb-4 px-4 py-3 rounded-xl bg-violet-500/10 border border-violet-500/20">
                    <span className="text-sm text-violet-300 font-medium">Đã chọn {selectedTournaments.size} giải đấu</span>
                    <button
                      onClick={() => {
                        const names = tournaments.filter(t => selectedTournaments.has(t.id)).map(t => t.name);
                        setConfirmAction({
                          message: `Xoá ${names.length} giải đấu?\n${names.join(', ')}\n\nHành động này không thể hoàn tác.`,
                          onConfirm: async () => {
                            for (const id of selectedTournaments) {
                              await adminDeleteTournament(id);
                            }
                            setSelectedTournaments(new Set());
                            setConfirmAction(null);
                            loadTournaments();
                            loadStats();
                          },
                        });
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Xoá đã chọn
                    </button>
                    <button
                      onClick={() => setSelectedTournaments(new Set())}
                      className="ml-auto text-xs text-slate-400 hover:text-white transition-colors"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/5">
                        <th className="text-left py-3 px-4 w-10">
                          <input
                            type="checkbox"
                            checked={(() => {
                              const visible = tournaments.filter(t => !ownerFilter || t.owner_email === ownerFilter);
                              return visible.length > 0 && visible.every(t => selectedTournaments.has(t.id));
                            })()}
                            onChange={(e) => {
                              const visible = tournaments.filter(t => !ownerFilter || t.owner_email === ownerFilter);
                              if (e.target.checked) {
                                setSelectedTournaments(prev => {
                                  const n = new Set(prev);
                                  visible.forEach(t => n.add(t.id));
                                  return n;
                                });
                              } else {
                                setSelectedTournaments(prev => {
                                  const n = new Set(prev);
                                  visible.forEach(t => n.delete(t.id));
                                  return n;
                                });
                              }
                            }}
                            className="w-4 h-4 rounded border-white/20 bg-slate-800 text-violet-500 focus:ring-violet-500/30 cursor-pointer"
                          />
                        </th>
                        <th className="text-left py-3 px-4 text-slate-500 font-medium">Tên giải đấu</th>
                        <th className="text-left py-3 px-4 text-slate-500 font-medium">Chủ sở hữu</th>
                        <th className="text-center py-3 px-4 text-slate-500 font-medium">Trận đấu</th>
                        <th className="text-center py-3 px-4 text-slate-500 font-medium">Trạng thái</th>
                        <th className="text-left py-3 px-4 text-slate-500 font-medium">Ngày tạo</th>
                        <th className="text-right py-3 px-4 text-slate-500 font-medium">Hành động</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tournaments.filter(t => !ownerFilter || t.owner_email === ownerFilter).map((t) => {
                        const status = t.champion
                          ? { label: 'Hoàn thành', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' }
                          : t.played_count > 0
                          ? { label: 'Đang diễn ra', color: 'bg-amber-500/10 text-amber-400 border-amber-500/20' }
                          : { label: 'Chưa bắt đầu', color: 'bg-slate-500/10 text-slate-400 border-slate-500/20' };
                        return (
                          <tr key={t.id} className={`border-b border-white/5 hover:bg-white/[0.02] transition-colors ${selectedTournaments.has(t.id) ? 'bg-violet-500/5' : ''}`}>
                            <td className="py-3 px-4 w-10">
                              <input
                                type="checkbox"
                                checked={selectedTournaments.has(t.id)}
                                onChange={(e) => {
                                  setSelectedTournaments(prev => {
                                    const n = new Set(prev);
                                    if (e.target.checked) { n.add(t.id); } else { n.delete(t.id); }
                                    return n;
                                  });
                                }}
                                className="w-4 h-4 rounded border-white/20 bg-slate-800 text-violet-500 focus:ring-violet-500/30 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-4">
                              <Link href={`/tournament/${t.id}`} className="text-white hover:text-violet-400 transition-colors flex items-center gap-1.5">
                                {t.name}
                                <ExternalLink className="w-3 h-3 opacity-40" />
                              </Link>
                            </td>
                            <td className="py-3 px-4 text-slate-400">{t.owner_email}</td>
                            <td className="py-3 px-4 text-center text-slate-300">
                              {t.played_count}/{t.match_count}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-xs border ${status.color}`}>
                                {status.label}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-400">{formatDate(t.created_at)}</td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {/* Send email */}
                                <button
                                  onClick={() => handleSendEmail(t)}
                                  disabled={sendingEmailId === t.id}
                                  title="Gửi email chúc mừng"
                                  className="p-2 rounded-lg text-violet-400 hover:bg-violet-500/10 transition-all disabled:opacity-50"
                                >
                                  {sendingEmailId === t.id
                                    ? <Loader2 className="w-4 h-4 animate-spin" />
                                    : <Mail className="w-4 h-4" />
                                  }
                                </button>
                                <button
                                  onClick={() => handleDeleteTournament(t)}
                                  title="Xoá giải đấu"
                                  className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 transition-all"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {tournamentTotalPages > 1 && (
                  <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/5">
                    <span className="text-xs text-slate-500">{tournamentTotal} giải đấu</span>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={tournamentPage === 1}
                        onClick={() => setTournamentPage(p => p - 1)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm text-slate-400">{tournamentPage} / {tournamentTotalPages}</span>
                      <button
                        disabled={tournamentPage === tournamentTotalPages}
                        onClick={() => setTournamentPage(p => p + 1)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!confirmAction}
        message={confirmAction?.message || ''}
        onConfirm={async () => {
          if (confirmAction) await confirmAction.onConfirm();
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
