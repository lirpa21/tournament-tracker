'use client';

import { useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { saveEliminatedThird } from '@/lib/db';

interface ThirdPlaceCandidate {
  team: string;
  groupIdx: number;
  groupName: string;
  stats: {
    pts: number;
    gd: number;
    gf: number;
    pointsWon?: number;
    pointsLost?: number;
  };
}

interface ThirdPlaceTieResolverProps {
  categoryId: string;
  candidates: ThirdPlaceCandidate[];
  eliminatedGroupIdx: number | null;
  isOwner: boolean;
  sportType: 'football' | 'racket';
  onResolved: () => void;
}

export default function ThirdPlaceTieResolver({
  categoryId,
  candidates,
  eliminatedGroupIdx,
  isOwner,
  sportType,
  onResolved,
}: ThirdPlaceTieResolverProps) {
  const [selectedGroup, setSelectedGroup] = useState<number | null>(eliminatedGroupIdx);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(eliminatedGroupIdx !== null && eliminatedGroupIdx !== undefined);

  const handleSave = async () => {
    if (selectedGroup === null) return;
    setSaving(true);
    try {
      await saveEliminatedThird(categoryId, selectedGroup);
      setSaved(true);
      onResolved();
    } catch (err) {
      console.error('Failed to save eliminated third:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = () => {
    setSaved(false);
  };

  if (!isOwner) {
    return (
      <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
        <span className="text-sm text-amber-300">
          {saved
            ? '✓ BTC đã xác định đội hạng 3 bị loại'
            : '⏳ Đang chờ BTC bốc thăm xác định đội hạng 3 bị loại'}
        </span>
      </div>
    );
  }

  return (
    <div className="max-w-lg p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-5 h-5 text-amber-400" />
        <span className="text-sm font-semibold text-amber-300">
          3 đội hạng 3 cùng thành tích — Cần bốc thăm
        </span>
      </div>

      <p className="text-xs text-slate-400 mb-4">
        Tất cả 3 đội hạng 3 có cùng thành tích. Chọn <strong className="text-white">đội bị loại</strong> (chỉ 2 trong 3 đội được vào vòng trong).
      </p>

      {/* Stats comparison table */}
      <div className="overflow-x-auto mb-4">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-slate-500 border-b border-white/5">
              <th className="text-left py-2 px-2">Bảng</th>
              <th className="text-left py-2 px-2">Đội</th>
              {sportType === 'football' ? (
                <>
                  <th className="text-center py-2 px-2">Đ</th>
                  <th className="text-center py-2 px-2">HS</th>
                  <th className="text-center py-2 px-2">BT</th>
                </>
              ) : (
                <>
                  <th className="text-center py-2 px-2">Đ</th>
                  <th className="text-center py-2 px-2">HSĐ</th>
                  <th className="text-center py-2 px-2">ĐT</th>
                </>
              )}
              <th className="text-center py-2 px-2">Loại</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => {
              const isEliminated = selectedGroup === c.groupIdx;
              return (
                <tr
                  key={c.groupIdx}
                  className={`border-b border-white/5 transition-all ${
                    isEliminated ? 'bg-red-500/10' : ''
                  }`}
                >
                  <td className="py-2 px-2 text-slate-400">{c.groupName}</td>
                  <td className="py-2 px-2 text-white font-medium">{c.team}</td>
                  {sportType === 'football' ? (
                    <>
                      <td className="text-center py-2 px-2 text-amber-400 font-bold">{c.stats.pts}</td>
                      <td className="text-center py-2 px-2 text-slate-300">{c.stats.gd > 0 ? `+${c.stats.gd}` : c.stats.gd}</td>
                      <td className="text-center py-2 px-2 text-slate-300">{c.stats.gf}</td>
                    </>
                  ) : (
                    <>
                      <td className="text-center py-2 px-2 text-amber-400 font-bold">{c.stats.pts}</td>
                      <td className="text-center py-2 px-2 text-slate-300">{c.stats.gd > 0 ? `+${c.stats.gd}` : c.stats.gd}</td>
                      <td className="text-center py-2 px-2 text-slate-300">{c.stats.pointsWon || 0}</td>
                    </>
                  )}
                  <td className="py-2 px-2">
                    <div className="flex justify-center">
                    {!saved ? (
                      <button
                        onClick={() => setSelectedGroup(c.groupIdx)}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                          isEliminated
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : 'bg-slate-800/50 text-slate-600 border border-white/10 hover:bg-white/5 hover:text-slate-400'
                        }`}
                      >
                        {isEliminated ? <X className="w-4 h-4" /> : ''}
                      </button>
                    ) : (
                      isEliminated ? (
                        <span className="text-red-400 font-medium">✗ Loại</span>
                      ) : (
                        <span className="text-emerald-400 font-medium">✓</span>
                      )
                    )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Action */}
      {saved ? (
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
            <Check className="w-4 h-4" /> Đã xác nhận đội bị loại
          </div>
          <button
            onClick={handleEdit}
            className="px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-white/10 border border-white/10 transition-all"
          >
            ✏️ Sửa
          </button>
        </div>
      ) : (
        <button
          onClick={handleSave}
          disabled={saving || selectedGroup === null}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-violet-600 text-white hover:bg-violet-500 shadow-lg shadow-violet-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? 'Đang lưu...' : (
            <><Check className="w-4 h-4" /> Xác nhận loại đội đã chọn</>
          )}
        </button>
      )}
    </div>
  );
}
