'use client';

import Link from 'next/link';
import { Share2, Check, Settings, Printer } from 'lucide-react';
import { TournamentFull } from '@/types/tournament';

interface TournamentHeaderProps {
  tournament: TournamentFull;
  isOwner: boolean;
  isCollaborator: boolean;
  shareStatus: 'idle' | 'copied';
  onShare: () => void;
  onSettingsOpen: () => void;
}

export default function TournamentHeader({
  tournament,
  isOwner,
  isCollaborator,
  shareStatus,
  onShare,
  onSettingsOpen,
}: TournamentHeaderProps) {
  const shareBtn = (
    <button
      onClick={onShare}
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
  );

  const printBtn = (
    <Link
      href={`/tournament/${tournament.id}/print`}
      target="_blank"
      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all bg-slate-800/50 text-slate-400 border border-white/10 hover:bg-white/5 hover:text-white"
      title="In lịch thi đấu (đen trắng)"
    >
      <Printer className="w-4 h-4" />
      In lịch
    </Link>
  );

  const settingsBtn = isOwner && (
    <button
      onClick={onSettingsOpen}
      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all bg-slate-800/50 text-slate-400 border border-white/10 hover:bg-white/5 hover:text-white"
    >
      <Settings className="w-4 h-4" />
      Cài đặt
    </button>
  );

  const roleBadge = !isOwner && (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
      isCollaborator
        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
        : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
    }`}>
      {isCollaborator ? '🤝 Cộng tác viên' : '👁️ Chế độ xem'}
    </span>
  );

  return (
    <div className="flex flex-col gap-3 mb-4">
      {/* Row: title (+ badge & buttons on desktop) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-bold text-white">{tournament.name}</h2>
          {/* Badge — hidden on mobile, shown inline on desktop */}
          <span className="hidden md:inline-flex">{roleBadge}</span>
        </div>
        {/* Buttons — hidden on mobile, shown on desktop */}
        <div className="hidden md:flex items-center gap-2">
          {shareBtn}
          {printBtn}
          {settingsBtn}
        </div>
      </div>
      {/* Mobile-only row: badge left ← spacer → buttons right */}
      <div className="flex md:hidden items-center justify-between">
        <div>{roleBadge}</div>
        <div className="flex items-center gap-2">
          {shareBtn}
          {printBtn}
          {settingsBtn}
        </div>
      </div>

      {/* Tournament Info: Date & Location */}
      {(tournament.start_date || tournament.location) && (
        <div className="flex flex-wrap items-center gap-4 text-sm text-slate-400">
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
    </div>
  );
}
