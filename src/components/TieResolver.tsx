'use client';

import { useState } from 'react';
import { ArrowUp, ArrowDown, Check, AlertTriangle } from 'lucide-react';
import { saveRankOverride } from '@/lib/db';

interface TieResolverProps {
  groupId: string;
  groupName: string;
  tiedTeams: string[];
  existingOverride?: string[] | null;
  onResolved: () => void;
  isOwner: boolean;
}

export default function TieResolver({
  groupId,
  groupName,
  tiedTeams,
  existingOverride,
  onResolved,
  isOwner,
}: TieResolverProps) {
  // Validate override matches current tied teams (safety against stale data)
  const isOverrideValid = existingOverride?.length === tiedTeams.length &&
    [...existingOverride].sort().every((t, i) => [...tiedTeams].sort()[i] === t);

  const [order, setOrder] = useState<string[]>(isOverrideValid && existingOverride ? existingOverride : tiedTeams);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(!!isOverrideValid);

  const moveUp = (idx: number) => {
    if (idx === 0) return;
    const newOrder = [...order];
    [newOrder[idx - 1], newOrder[idx]] = [newOrder[idx], newOrder[idx - 1]];
    setOrder(newOrder);
    setSaved(false);
  };

  const moveDown = (idx: number) => {
    if (idx >= order.length - 1) return;
    const newOrder = [...order];
    [newOrder[idx], newOrder[idx + 1]] = [newOrder[idx + 1], newOrder[idx]];
    setOrder(newOrder);
    setSaved(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveRankOverride(groupId, order);
      setSaved(true);
      onResolved();
    } catch (err) {
      console.error('Failed to save rank override:', err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOwner) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 mt-3">
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
        <span className="text-xs text-amber-300">
          {saved ? '✓ BTC đã xếp thứ hạng' : 'Đang chờ BTC xếp thứ hạng cho các đội hòa'}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-4 h-4 text-amber-400" />
        <span className="text-sm font-medium text-amber-300">
          {groupName}: Cùng thứ hạng — Xếp thủ công
        </span>
      </div>

      {/* Team list with arrows */}
      <div className="space-y-1.5">
        {order.map((team, idx) => (
          <div
            key={team}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-all ${
              saved
                ? 'bg-emerald-500/10 border border-emerald-500/20'
                : 'bg-slate-800/80 border border-white/10'
            }`}
          >
            {/* Rank badge */}
            <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold flex-shrink-0 ${
              idx === 0
                ? 'bg-amber-500/20 text-amber-400'
                : idx === 1
                ? 'bg-slate-400/20 text-slate-300'
                : 'bg-white/5 text-slate-500'
            }`}>
              {idx + 1}
            </span>

            {/* Team name */}
            <span className="flex-1 text-sm text-white font-medium truncate">{team}</span>

            {/* Arrow buttons */}
            {!saved && (
              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => moveUp(idx)}
                  disabled={idx === 0}
                  className={`p-1 rounded transition-all ${
                    idx === 0
                      ? 'text-slate-600 cursor-not-allowed'
                      : 'text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  onClick={() => moveDown(idx)}
                  disabled={idx >= order.length - 1}
                  className={`p-1 rounded transition-all ${
                    idx >= order.length - 1
                      ? 'text-slate-600 cursor-not-allowed'
                      : 'text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Action buttons */}
      {saved ? (
        <div className="flex items-center gap-2 mt-3">
          <div className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
            <Check className="w-4 h-4" /> Đã xác nhận thứ hạng
          </div>
          <button
            onClick={() => setSaved(false)}
            className="px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-white/10 border border-white/10 transition-all"
          >
            ✏️ Sửa
          </button>
        </div>
      ) : (
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full mt-3 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-violet-600 text-white hover:bg-violet-500 shadow-lg shadow-violet-500/20 transition-all"
        >
          {saving ? (
            <>Đang lưu...</>
          ) : (
            <><Check className="w-4 h-4" /> Xác nhận thứ hạng</>
          )}
        </button>
      )}
    </div>
  );
}
