'use client';

import { useState, useEffect } from 'react';
import { X, Save, Loader2 } from 'lucide-react';
import CollaboratorManager from './CollaboratorManager';
import { updateTournamentInfo } from '@/lib/db';

interface TournamentSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tournamentId: string;
  isOwner: boolean;
  currentName: string;
  currentDate: string | null;
  currentLocation: string | null;
  onSaved: () => void;
}

export default function TournamentSettingsModal({
  isOpen,
  onClose,
  tournamentId,
  isOwner,
  currentName,
  currentDate,
  currentLocation,
  onSaved,
}: TournamentSettingsModalProps) {
  const [name, setName] = useState(currentName);
  const [startDate, setStartDate] = useState(currentDate || '');
  const [location, setLocation] = useState(currentLocation || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Sync when props change
  useEffect(() => {
    setName(currentName);
    setStartDate(currentDate || '');
    setLocation(currentLocation || '');
  }, [currentName, currentDate, currentLocation]);

  if (!isOpen) return null;

  const hasChanges =
    name !== currentName ||
    startDate !== (currentDate || '') ||
    location !== (currentLocation || '');

  const handleSave = async () => {
    if (!hasChanges || !name.trim()) return;
    setSaving(true);
    try {
      await updateTournamentInfo(tournamentId, {
        name: name.trim(),
        start_date: startDate || null,
        location: location.trim() || null,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onSaved();
    } catch (err) {
      console.error('Failed to save:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-slate-900 border border-white/10 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/95 backdrop-blur-sm rounded-t-2xl">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            ⚙️ Cài đặt giải đấu
          </h3>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Tournament Info Section */}
          <div>
            <h4 className="text-sm font-semibold text-slate-300 mb-4 uppercase tracking-wider">
              Thông tin giải đấu
            </h4>
            <div className="space-y-4">
              {/* Name */}
              <div>
                <label className="text-sm text-slate-400 mb-1.5 block">Tên giải đấu</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                  placeholder="VD: Giải Pickleball Mở Rộng 2026"
                />
              </div>

              {/* Date */}
              <div>
                <label className="text-sm text-slate-400 mb-1.5 block">📅 Thời gian</label>
                <div className="overflow-hidden rounded-xl">
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all [color-scheme:dark] box-border appearance-none"
                  />
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="text-sm text-slate-400 mb-1.5 block">📍 Địa điểm</label>
                <input
                  type="text"
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                  placeholder="VD: Sân Pickleball Quận 7, TP.HCM"
                />
              </div>

              {/* Save button */}
              <button
                onClick={handleSave}
                disabled={!hasChanges || saving || !name.trim()}
                className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  saved
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : hasChanges && name.trim()
                      ? 'bg-violet-600 text-white hover:bg-violet-500 shadow-lg shadow-violet-500/20'
                      : 'bg-slate-800/50 text-slate-500 border border-white/5 cursor-not-allowed'
                }`}
              >
                {saving ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Đang lưu...</>
                ) : saved ? (
                  <>✓ Đã lưu</>
                ) : (
                  <><Save className="w-4 h-4" /> Lưu thay đổi</>
                )}
              </button>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-white/5" />

          {/* Collaborator Section */}
          <div>
            <h4 className="text-sm font-semibold text-slate-300 mb-4 uppercase tracking-wider">
              Cộng tác viên
            </h4>
            <CollaboratorManager
              tournamentId={tournamentId}
              isOwner={isOwner}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
