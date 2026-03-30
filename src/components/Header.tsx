'use client';

import Link from 'next/link';
import { Trophy, Plus, Home, LogOut, ShieldCheck } from 'lucide-react';

interface HeaderProps {
  tournamentName?: string;
  onReset: () => void;
  showReset: boolean;
  userEmail?: string;
  onSignOut?: () => void;
  isAdmin?: boolean;
}

export default function Header({ tournamentName, onReset, showReset, userEmail, onSignOut, isAdmin }: HeaderProps) {
  return (
    <header className="sticky top-0 z-50 backdrop-blur-xl bg-slate-900/80 border-b border-white/5">
      <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
            <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Trophy className="w-5 h-5 text-slate-900" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">
                {tournamentName || 'Tournament Tracker'}
              </h1>
              <p className="text-xs text-slate-400">Theo dõi giải đấu trực tuyến</p>
            </div>
          </Link>
        </div>
        <div className="flex items-center gap-3">
          {userEmail && (
            <span className="text-sm text-slate-400 hidden sm:block">{userEmail}</span>
          )}
          {tournamentName && (
            <Link
              href="/dashboard"
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white transition-all text-sm font-medium"
            >
              <Home className="w-4 h-4" />
              Danh sách
            </Link>
          )}
          {showReset && (
            <button
              onClick={onReset}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white transition-all text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              Tạo Giải Mới
            </button>
          )}
          {isAdmin && (
            <Link
              href="/admin"
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-all text-sm font-medium"
              title="Admin Dashboard"
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
          {onSignOut && (
            <button
              onClick={onSignOut}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 text-slate-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 transition-all text-sm"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
