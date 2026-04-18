'use client';

import { useState, useRef, useEffect } from 'react';
import { Zap, Plus, Trash2, ChevronDown, ChevronUp } from 'lucide-react';

import { SportType, TournamentFormat } from '@/types/tournament';
import { getKnockoutRoundNames } from '@/lib/tournament-logic';

interface CategoryData {
  name: string;
  format: TournamentFormat;
  sportType: SportType;
  bestOf: number;
  knockoutBestOf: Record<string, number>;
  numGroups: number;
  numTeams: number;
  knockoutTeams: number; // for 5/6/7 groups: how many teams advance to knockout (4, 8, 16)
  hasThirdPlace: boolean;
}

interface SetupFormProps {
  onSubmit: (data: {
    name: string;
    startDate: string;
    location: string;
    categories: {
      name: string;
      format: TournamentFormat;
      sportType: SportType;
      bestOf: number;
      knockoutBestOf: Record<string, number>;
      numGroups: number;
      teamsPerGroup: number;
      hasThirdPlace: boolean;
      teams: string[];
    }[];
  }) => void;
}

export default function SetupForm({ onSubmit }: SetupFormProps) {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [location, setLocation] = useState('');
  const [categories, setCategories] = useState<CategoryData[]>([
    { name: '', format: 'group_knockout', sportType: 'racket', bestOf: 1, knockoutBestOf: {}, numGroups: 4, numTeams: 8, knockoutTeams: 8, hasThirdPlace: false },
  ]);
  const [expandedCat, setExpandedCat] = useState(0);

  const updateCategory = (index: number, updates: Partial<CategoryData>) => {
    setCategories(prev => prev.map((c, i) => i === index ? { ...c, ...updates } : c));
  };

  const addCategory = () => {
    const newIdx = categories.length;
    setCategories(prev => [
      ...prev,
      { name: '', format: prev[0]?.format || 'group_knockout', sportType: prev[0]?.sportType || 'racket', bestOf: prev[0]?.bestOf || 1, knockoutBestOf: {}, numGroups: 4, numTeams: 8, knockoutTeams: 8, hasThirdPlace: false },
    ]);
    setExpandedCat(newIdx);
    newCatRef.current = newIdx;
  };

  const newCatRef = useRef<number | null>(null);
  const catCardRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (newCatRef.current !== null) {
      const idx = newCatRef.current;
      newCatRef.current = null;
      // Wait for render, then scroll & focus
      requestAnimationFrame(() => {
        const el = catCardRefs.current.get(idx);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          // Focus the name input
          const input = el.querySelector<HTMLInputElement>('input[type="text"]');
          if (input) setTimeout(() => input.focus(), 400);
        }
      });
    }
  }, [categories.length]);

  const removeCategory = (index: number) => {
    if (categories.length <= 1) return;
    setCategories(prev => prev.filter((_, i) => i !== index));
    if (expandedCat >= categories.length - 1) {
      setExpandedCat(Math.max(0, categories.length - 2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedCategories = categories.map((cat, catIdx) => ({
      name: cat.name || (categories.length === 1 ? 'Mặc định' : `Hạng mục ${catIdx + 1}`),
      format: cat.format,
      sportType: cat.sportType,
      bestOf: cat.bestOf,
      knockoutBestOf: cat.knockoutBestOf,
      knockoutTeams: [5, 6, 7].includes(cat.numGroups) ? cat.knockoutTeams : undefined,
      numGroups: cat.format === 'knockout_only' ? 0 : cat.numGroups,
      teamsPerGroup: 0,
      hasThirdPlace: cat.format === 'league_only' ? false : cat.hasThirdPlace,
      teams: [] as string[],
    }));

    onSubmit({
      name: name || 'Giải đấu mới',
      startDate,
      location,
      categories: parsedCategories,
    });
  };

  const isSingleCategory = categories.length === 1;

  return (
    <section className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <div className="text-center mb-8">
          <div className="text-6xl mb-4">🏆</div>
          <h2 className="text-2xl font-bold text-white mb-2">Tạo Giải Đấu Mới</h2>
          <p className="text-slate-400">Thiết lập thông tin giải đấu của bạn</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Tournament Name */}
          <div className="bg-slate-800/50 border border-white/5 rounded-2xl p-6 backdrop-blur-sm space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Tên giải đấu</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="VD: Giải Pickleball Mở Rộng 2026"
                className="w-full px-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">📅 Thời gian</label>
              <div className="overflow-hidden rounded-xl">
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all [color-scheme:dark] box-border appearance-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">📍 Địa điểm</label>
              <input
                type="text"
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder="VD: Sân Pickleball Quận 7, TP.HCM"
                className="w-full px-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
              />
            </div>
          </div>
          {/* Categories */}
          {categories.map((cat, catIdx) => {
            const isExpanded = expandedCat === catIdx;

            return (
              <div
                key={catIdx}
                ref={el => { if (el) catCardRefs.current.set(catIdx, el); }}
                className={`bg-slate-800/50 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-sm transition-all ${catIdx === categories.length - 1 && categories.length > 1 ? 'animate-slideUp' : ''}`}
              >
                {/* Category Header */}
                <div
                  className="flex items-center justify-between p-6 cursor-pointer hover:bg-white/[0.02] transition-colors"
                  onClick={() => setExpandedCat(isExpanded ? -1 : catIdx)}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg">
                      {isSingleCategory ? '⚙️' : catIdx === 0 ? '🥇' : catIdx === 1 ? '🥈' : '🥉'}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {isSingleCategory
                          ? 'Cấu hình giải đấu'
                          : cat.name || `Hạng mục ${catIdx + 1}`}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {cat.format === 'knockout_only'
                          ? `Loại trực tiếp • ${cat.numTeams} đội`
                          : cat.format === 'league_only'
                          ? `Vòng bảng • ${cat.numGroups} bảng`
                          : `Bảng + Loại • ${cat.numGroups} bảng`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!isSingleCategory && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); removeCategory(catIdx); }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Category Body */}
                {isExpanded && (
                  <div className="px-6 pb-6 space-y-4 border-t border-white/5 pt-4">
                    {/* Category Name */}
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">Tên hạng mục</label>
                      <input
                        type="text"
                        value={cat.name}
                        onChange={e => updateCategory(catIdx, { name: e.target.value })}
                        placeholder="VD: Đôi Nam, Đôi Nữ, Đôi Nam Nữ, Đơn Nam, Đơn Nữ..."
                        className="w-full px-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                      />
                    </div>

                    {/* Sport Type */}
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">Loại môn</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateCategory(catIdx, { sportType: 'racket' })}
                          className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all border ${
                            cat.sportType === 'racket'
                              ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                              : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                          }`}
                        >
                          🏸 Pickleball, Cầu lông, Bóng bàn, Tennis...
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCategory(catIdx, { sportType: 'football' })}
                          className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all border ${
                            cat.sportType === 'football'
                              ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                              : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                          }`}
                        >
                          ⚽ Bóng đá
                        </button>
                      </div>
                    </div>

                    {/* Format Selector — flat 3 options */}
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">Thể thức thi đấu</label>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => updateCategory(catIdx, { format: 'group_knockout' })}
                          className={`flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl text-xs font-medium transition-all border ${
                            cat.format === 'group_knockout'
                              ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                              : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                          }`}
                        >
                          📊 Bảng + Loại
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCategory(catIdx, { format: 'knockout_only' })}
                          className={`flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl text-xs font-medium transition-all border ${
                            cat.format === 'knockout_only'
                              ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                              : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                          }`}
                        >
                          ⚡ Loại trực tiếp
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCategory(catIdx, { format: 'league_only', hasThirdPlace: false })}
                          className={`flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl text-xs font-medium transition-all border ${
                            cat.format === 'league_only'
                              ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                              : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                          }`}
                        >
                          🏅 Chỉ vòng bảng
                        </button>
                      </div>
                    </div>

                    {/* Best Of — only for racket */}
                    {cat.sportType === 'racket' && (
                      <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">
                          {cat.format === 'knockout_only' ? 'Séc đấu (mặc định)' : cat.format === 'league_only' ? 'Séc đấu' : 'Séc đấu vòng bảng'}
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[1, 3, 5].map(bo => (
                            <button
                              key={bo}
                              type="button"
                              onClick={() => {
                                // Pin knockout rounds that are currently inheriting from bestOf
                                const oldBo = cat.bestOf;
                                if (bo !== oldBo && cat.format !== 'league_only') {
                                  const rounds = cat.format === 'knockout_only'
                                    ? getKnockoutRoundNames(0, 'knockout_only', cat.numTeams)
                                    : [5, 6, 7].includes(cat.numGroups)
                                    ? getKnockoutRoundNames(0, 'knockout_only', cat.knockoutTeams)
                                    : getKnockoutRoundNames(cat.numGroups, 'group_knockout');
                                  const pinned = { ...cat.knockoutBestOf };
                                  for (const r of rounds) {
                                    if (!(r in pinned)) {
                                      // Was inheriting oldBo → pin it
                                      pinned[r] = oldBo;
                                    }
                                  }
                                  updateCategory(catIdx, { bestOf: bo, knockoutBestOf: pinned });
                                } else {
                                  updateCategory(catIdx, { bestOf: bo });
                                }
                              }}
                              className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all border text-center ${
                                cat.bestOf === bo
                                  ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                                  : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                              }`}
                            >
                              BO{bo}
                              <span className="block text-[0.65rem] text-slate-500 mt-0.5">
                                {bo === 1 ? '1 séc' : `Thắng ${Math.ceil(bo / 2)}/${bo} séc`}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Config based on format */}
                    {cat.format !== 'knockout_only' && (
                      <div>
                        <label className="block text-sm font-medium text-slate-300 mb-3">Số bảng đấu</label>

                        {/* Group 1: Auto knockout */}
                        {cat.format === 'group_knockout' && (
                          <p className="text-[14px] text-emerald-400/70 mb-1.5 flex items-center gap-1">⚡ Tự động ghép cặp vòng loại</p>
                        )}
                        <div className="grid grid-cols-4 gap-2">
                          {(cat.format === 'league_only' ? [1, 2, 3, 4, 5, 6, 7, 8] : [2, 3, 4, 8]).map(n => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => updateCategory(catIdx, { numGroups: n })}
                              className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all border text-center ${
                                cat.numGroups === n
                                  ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                                  : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                              }`}
                            >
                              {n} bảng
                            </button>
                          ))}
                        </div>

                        {/* Group 2: Manual knockout (only for group_knockout) */}
                        {cat.format === 'group_knockout' && (
                          <>
                            <p className="text-[14px] text-amber-400/70 mt-3 mb-1.5 flex items-center gap-1">✋ Tự chọn cặp đấu vòng loại</p>
                            <div className="grid grid-cols-3 gap-2">
                              {[5, 6, 7].map(n => (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => updateCategory(catIdx, { numGroups: n, knockoutTeams: 8 })}
                                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all border text-center ${
                                    cat.numGroups === n
                                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                      : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                                  }`}
                                >
                                  {n} bảng
                                </button>
                              ))}
                            </div>
                          </>
                        )}

                        {/* Knockout teams selector — only for 5/6/7 groups */}
                        {cat.format === 'group_knockout' && [5, 6, 7].includes(cat.numGroups) && (
                          <div className="mt-3">
                            <label className="block text-sm font-medium text-slate-300 mb-2">Số đội đi tiếp vòng loại</label>
                            <div className="grid grid-cols-3 gap-2">
                              {[4, 8, 16].map(n => {
                                const maxQualified = cat.numGroups * 2;
                                // 16 only available if enough teams with 3rds
                                const maxWithThirds = cat.numGroups * 3;
                                const disabled = n > maxWithThirds;
                                const roundName = n === 4 ? 'Bán Kết' : n === 8 ? 'Tứ Kết' : 'Vòng 16';
                                return (
                                  <button
                                    key={n}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => updateCategory(catIdx, { knockoutTeams: n })}
                                    className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all border text-center ${
                                      disabled
                                        ? 'bg-slate-900/30 text-slate-600 border-white/5 cursor-not-allowed'
                                        : cat.knockoutTeams === n
                                        ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                                        : 'bg-slate-900/50 text-slate-400 border-white/10 hover:bg-white/5'
                                    }`}
                                  >
                                    <span className="block">{n} đội</span>
                                    <span className="block text-[0.65rem] text-slate-500 mt-0.5">Từ {roundName}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Per-round knockout BO — only for racket + cup formats */}
                    {cat.sportType === 'racket' && cat.format !== 'league_only' && (() => {
                      const knockoutRounds = cat.format === 'knockout_only'
                        ? getKnockoutRoundNames(0, 'knockout_only', cat.numTeams)
                        : [5, 6, 7].includes(cat.numGroups)
                        ? getKnockoutRoundNames(0, 'knockout_only', cat.knockoutTeams)
                        : getKnockoutRoundNames(cat.numGroups, 'group_knockout');
                      if (knockoutRounds.length === 0) return null;
                      return (
                        <div>
                          <label className="block text-sm font-medium text-slate-300 mb-2">Séc đấu vòng loại trực tiếp</label>
                          <div className="space-y-2">
                            {knockoutRounds.map(roundName => {
                              const currentBo = cat.knockoutBestOf[roundName] ?? cat.bestOf;
                              return (
                                <div key={roundName} className="flex items-center gap-3">
                                  <span className="text-xs text-slate-400 w-20 text-right shrink-0">{roundName}</span>
                                  <div className="flex gap-1.5 flex-1">
                                    {[1, 3, 5].map(bo => (
                                      <button
                                        key={bo}
                                        type="button"
                                        onClick={() => {
                                          const updated = { ...cat.knockoutBestOf };
                                          if (bo === cat.bestOf) {
                                            delete updated[roundName];
                                          } else {
                                            updated[roundName] = bo;
                                          }
                                          updateCategory(catIdx, { knockoutBestOf: updated });
                                        }}
                                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all border text-center ${
                                          currentBo === bo
                                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                            : 'bg-slate-900/50 text-slate-500 border-white/10 hover:bg-white/5'
                                        }`}
                                      >
                                        BO{bo}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Third place — Cup only */}
                    {cat.format !== 'league_only' && (
                      <label className="flex items-center gap-3 cursor-pointer">
                        <div className="relative">
                          <input
                            type="checkbox"
                            checked={cat.hasThirdPlace}
                            onChange={e => updateCategory(catIdx, { hasThirdPlace: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-10 h-6 bg-slate-700 rounded-full peer-checked:bg-violet-500 transition-colors" />
                          <div className="absolute left-0.5 top-0.5 w-5 h-5 bg-white rounded-full transition-transform peer-checked:translate-x-4" />
                        </div>
                        <span className="text-sm text-slate-300">Trận tranh hạng 3</span>
                      </label>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Add Category Button */}
          <button
            type="button"
            onClick={addCategory}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-white/10 text-slate-400 hover:border-violet-500/30 hover:text-violet-400 hover:bg-violet-500/5 transition-all"
          >
            <Plus className="w-5 h-5" />
            Thêm hạng mục
          </button>

          {/* Submit */}
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-bold text-base hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20 hover:shadow-violet-500/40"
          >
            <Zap className="w-5 h-5" />
            Bắt đầu giải đấu
          </button>
        </form>
      </div>
    </section>
  );
}
