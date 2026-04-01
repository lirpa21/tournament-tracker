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
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link href="/" className="flex items-center gap-2 sm:gap-3 hover:opacity-80 transition-opacity min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center shadow-lg shadow-amber-500/20 flex-shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-slate-900" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-bold text-white leading-tight truncate">
                {tournamentName || 'Tournament Tracker'}
              </h1>
              <p className="text-xs text-slate-400 hidden sm:block">Theo dõi giải đấu trực tuyến</p>
            </div>
          </Link>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
          {userEmail && (
            <span className="text-sm text-slate-400 hidden lg:block">{userEmail}</span>
          )}
          {tournamentName && (
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white transition-all text-sm font-medium"
            >
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">Danh sách</span>
            </Link>
          )}
          {showReset && (
            <button
              onClick={onReset}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white transition-all text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Tạo Giải Mới</span>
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
