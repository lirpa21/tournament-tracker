'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Users, Zap } from 'lucide-react';
import { CategoryFull } from '@/types/tournament';
import { startTournament, toggleThirdPlace, renameTeams, resetCategoryTeams } from '@/lib/db';
import KnockoutLivePreview from './KnockoutLivePreview';

interface TeamSetupProps {
  category: CategoryFull;
  tournamentId: string;
  isOwner: boolean;
  onStarted: () => void;
}

export default function TeamSetup({ category, tournamentId, isOwner, onStarted }: TeamSetupProps) {
  // For group_knockout/league: one textarea per group
  // For knockout_only: single textarea
  const isKnockout = category.format === 'knockout_only';
  const groups = category.groups;

  const [groupTexts, setGroupTexts] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (isKnockout) {
      initial['knockout'] = '';
    } else {
      groups.forEach(g => {
        // Pre-fill with existing team names if available
        initial[g.id] = g.teams && g.teams.length > 0 ? g.teams.join('\n') : '';
      });
    }
    return initial;
  });

  // Detect edit mode: tournament already has matches
  const isEditMode = !isKnockout
    ? groups.some(g => g.matches.length > 0)
    : category.knockoutMatches?.length > 0;

  // Store original team names for rename detection
  const [originalTeams] = useState<Record<string, string[]>>(() => {
    const orig: Record<string, string[]> = {};
    if (!isKnockout) {
      groups.forEach(g => {
        orig[g.id] = g.teams && g.teams.length > 0 ? [...g.teams] : [];
      });
    }
    return orig;
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const parseTeams = (text: string) =>
    text.trim().split('\n').map(t => t.trim()).filter(t => t.length > 0);

  // Check for duplicate team names across all groups
  const findDuplicates = (): string | null => {
    const allTeams: string[] = [];
    if (isKnockout) {
      allTeams.push(...parseTeams(groupTexts['knockout'] || ''));
    } else {
      for (const g of groups) {
        allTeams.push(...parseTeams(groupTexts[g.id] || ''));
      }
    }
    const seen = new Set<string>();
    for (const t of allTeams) {
      const lower = t.toLowerCase();
      if (seen.has(lower)) return t;
      seen.add(lower);
    }
    return null;
  };

  const handleStart = async () => {
    if (!isOwner) return;
    setError('');

    // Validate
    if (isKnockout) {
      const teams = parseTeams(groupTexts['knockout'] || '');
      if (teams.length < 2) {
        setError('Cần ít nhất 2 đội để bắt đầu');
        return;
      }
      // Check power of 2
      if ((teams.length & (teams.length - 1)) !== 0) {
        setError(`Số đội phải là lũy thừa 2 (4, 8, 16, 32...). Hiện tại: ${teams.length} đội`);
        return;
      }
    } else {
      for (const g of groups) {
        const teams = parseTeams(groupTexts[g.id] || '');
        if (teams.length < 2) {
          setError(`${g.name}: cần ít nhất 2 đội`);
          return;
        }
      }
    }

    // Check duplicates
    const dup = findDuplicates();
    if (dup) {
      setError(`Tên đội "${dup}" bị trùng. Vui lòng đặt tên khác nhau cho tất cả các đội.`);
      return;
    }

    // Check balanced groups
    if (!isKnockout && groups.length > 1) {
      const counts = groups.map(g => parseTeams(groupTexts[g.id] || '').length);
      const max = Math.max(...counts);
      const min = Math.min(...counts);
      if (max - min > 1) {
        setError(`Số đội giữa các bảng chênh lệch quá lớn (${min} - ${max}). Các bảng chỉ được chênh nhau tối đa 1 đội.`);
        return;
      }
    }

    setLoading(true);
    try {
      const groupedTeams = isKnockout
        ? [{ groupId: '', teams: parseTeams(groupTexts['knockout'] || '') }]
        : groups.map(g => ({ groupId: g.id, teams: parseTeams(groupTexts[g.id] || '') }));

      await startTournament(category.id, tournamentId, groupedTeams);
      onStarted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // Compute renames
  const computeRenames = () => {
    const renames: { oldName: string; newName: string }[] = [];
    for (const g of groups) {
      const oldTeams = originalTeams[g.id] || [];
      const newTeams = parseTeams(groupTexts[g.id] || '');
      for (let i = 0; i < Math.min(oldTeams.length, newTeams.length); i++) {
        if (oldTeams[i] !== newTeams[i]) {
          renames.push({ oldName: oldTeams[i], newName: newTeams[i] });
        }
      }
    }
    return renames;
  };

  // Detect if team count changed in any group
  const hasCountChanged = isEditMode && groups.some(g => {
    const oldCount = (originalTeams[g.id] || []).length;
    const newCount = parseTeams(groupTexts[g.id] || '').length;
    return oldCount !== newCount;
  });

  const hasChanges = isEditMode && (computeRenames().length > 0 || hasCountChanged);

  // Smart save: rename if only names changed, confirm reset if count changed
  const handleSave = async () => {
    if (!isOwner) return;
    setError('');
    setSuccessMsg('');

    // Check duplicates
    const dup = findDuplicates();
    if (dup) {
      setError(`Tên đội "${dup}" bị trùng. Vui lòng đặt tên khác nhau cho tất cả các đội.`);
      return;
    }

    // Check balanced groups
    if (!isKnockout && groups.length > 1) {
      const counts = groups.map(g => parseTeams(groupTexts[g.id] || '').length);
      const max = Math.max(...counts);
      const min = Math.min(...counts);
      if (max - min > 1) {
        setError(`Số đội giữa các bảng chênh lệch quá lớn (${min} - ${max}). Các bảng chỉ được chênh nhau tối đa 1 đội.`);
        return;
      }
    }

    if (hasCountChanged) {
      // Show reset confirmation
      setShowResetConfirm(true);
      return;
    }

    // Only name changes — direct save
    const renames = computeRenames();
    if (renames.length === 0) return;

    setLoading(true);
    try {
      await renameTeams(category.id, tournamentId, renames);
      setSuccessMsg(`Đã đổi tên ${renames.length} đội thành công!`);
      onStarted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    setShowResetConfirm(false);
    setLoading(true);
    try {
      await resetCategoryTeams(category.id, tournamentId);
      // After reset, re-start with new teams
      const groupedTeams = groups.map(g => ({ groupId: g.id, teams: parseTeams(groupTexts[g.id] || '') }));
      await startTournament(category.id, tournamentId, groupedTeams);
      setSuccessMsg('Giải đấu đã được khởi tạo lại!');
      onStarted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // Total teams count
  const totalTeams = Object.values(groupTexts).reduce((sum, text) => sum + parseTeams(text).length, 0);

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="text-5xl mb-4">📋</div>
        <h3 className="text-xl font-bold text-white mb-2">Chưa có đội thi đấu</h3>
        <p className="text-slate-400">Chờ ban tổ chức thêm đội vào giải</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-slate-800/50 border border-white/5 rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-violet-500/15 flex items-center justify-center">
            <Users className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Thêm danh sách đội</h3>
            <p className="text-xs text-slate-500">Nhập tên đội vào từng bảng, mỗi đội một dòng</p>
          </div>
        </div>

        <div className="space-y-4">
          {isKnockout ? (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Danh sách đội (số đội phải là lũy thừa của 2: 4, 8, 16, 32, 64...)
              </label>
              <textarea
                value={groupTexts['knockout'] || ''}
                onChange={e => setGroupTexts(prev => ({ ...prev, knockout: e.target.value }))}
                rows={10}
                placeholder={`Đội 1\nĐội 2\nĐội 3\n...`}
                className="w-full px-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all resize-none font-mono text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">{parseTeams(groupTexts['knockout'] || '').length} đội</p>
              {(() => {
                const dup = findDuplicates();
                return dup ? (
                  <p className="text-xs text-red-400 mt-1">⚠️ Tên đội &quot;{dup}&quot; bị trùng</p>
                ) : null;
              })()}

              {/* Live Bracket Preview */}
              <KnockoutLivePreview teams={parseTeams(groupTexts['knockout'] || '')} />
            </div>
          ) : (
            <div className={`grid gap-4 grid-cols-1 ${groups.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
              {groups.map(group => {
                const teams = parseTeams(groupTexts[group.id] || '');
                return (
                  <div key={group.id} className="bg-slate-900/30 border border-white/5 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-semibold text-white">{group.name}</label>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        teams.length >= 2
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-slate-700/50 text-slate-500'
                      }`}>
                        {teams.length} đội
                      </span>
                    </div>
                    <textarea
                      value={groupTexts[group.id] || ''}
                      onChange={e => setGroupTexts(prev => ({ ...prev, [group.id]: e.target.value }))}
                      rows={6}
                      placeholder={`Đội 1\nĐội 2\nĐội 3\n...`}
                      className="w-full px-3 py-2 bg-slate-900/50 border border-white/10 rounded-lg text-white placeholder-slate-600 focus:border-violet-500 outline-none transition-all resize-none font-mono text-sm"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {showResetConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="bg-slate-800 border border-white/10 rounded-2xl p-6 max-w-md mx-4 shadow-2xl">
              <p className="text-amber-300 text-base font-semibold mb-2">⚠️ Số lượng đội đã thay đổi</p>
              <p className="text-slate-400 text-sm mb-5">Tất cả kết quả trận đấu sẽ bị xoá và giải đấu được khởi tạo lại với danh sách đội mới.</p>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium bg-slate-700/50 text-slate-300 hover:bg-slate-700 transition-all"
                >
                  Huỷ
                </button>
                <button
                  onClick={handleConfirmReset}
                  disabled={loading}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 transition-all disabled:opacity-50"
                >
                  {loading ? 'Đang xử lý...' : '🔄 Reset và khởi tạo lại'}
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mt-4 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
            {successMsg}
          </div>
        )}

        <div className="flex items-center justify-between mt-6 pt-4 border-t border-white/5">
          <span className="text-sm text-slate-400">
            Tổng: <span className="text-white font-semibold">{totalTeams}</span> đội
          </span>
          {isEditMode ? (
              <button
                onClick={handleSave}
                disabled={loading || !hasChanges}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-medium text-sm hover:from-amber-600 hover:to-orange-600 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
              >
                💾 {loading ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={loading || totalTeams < 2}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-medium text-sm hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Zap className="w-4 h-4" />
              {loading ? 'Đang tạo...' : 'Bắt đầu giải'}
            </button>
          )}
        </div>

        {/* Knockout Bracket Preview — only for group_knockout with 2/3/4/8 groups (5/6/7 use ManualKnockoutSetup) */}
        {category.format === 'group_knockout' && groups.length >= 2 && ![5, 6, 7].includes(groups.length) && (() => {
          const letters = groups.map(g => g.name.replace('Bảng ', ''));
          const numGroups = groups.length;

          // Build QF matchups based on standard seeding
          const qfMatchups: { team1: string; team2: string }[] = [];
          if (numGroups === 2) {
            qfMatchups.push({ team1: `Nhất bảng ${letters[0]}`, team2: `Nhì bảng ${letters[1]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[1]}`, team2: `Nhì bảng ${letters[0]}` });
          } else if (numGroups === 3) {
            // 3 groups: top 2 + best 2 third-place = 8 teams → Quarter-finals
            // Use descriptive labels instead of group letters for a universal preview
            // "Bảng 2 đội" = strongest group (only 1st + 2nd qualify)
            // "Bảng 3 đội" = groups where 1st + 2nd + 3rd all qualify
            qfMatchups.push({ team1: 'Nhất bảng 2 đội', team2: 'Ba bảng 3 đội(2)' });
            qfMatchups.push({ team1: 'Nhất bảng 3 đội(1)', team2: 'Nhì bảng 3 đội(2)' });
            qfMatchups.push({ team1: 'Nhất bảng 3 đội(2)', team2: 'Nhì bảng 3 đội(1)' });
            qfMatchups.push({ team1: 'Nhì bảng 2 đội', team2: 'Ba bảng 3 đội(1)' });
          } else if (numGroups === 4) {
            qfMatchups.push({ team1: `Nhất bảng ${letters[0]}`, team2: `Nhì bảng ${letters[1]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[2]}`, team2: `Nhì bảng ${letters[3]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[1]}`, team2: `Nhì bảng ${letters[0]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[3]}`, team2: `Nhì bảng ${letters[2]}` });
          } else {
            // 8 groups
            qfMatchups.push({ team1: `Nhất bảng ${letters[0]}`, team2: `Nhì bảng ${letters[1]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[2]}`, team2: `Nhì bảng ${letters[3]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[4]}`, team2: `Nhì bảng ${letters[5]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[6]}`, team2: `Nhì bảng ${letters[7]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[1]}`, team2: `Nhì bảng ${letters[0]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[3]}`, team2: `Nhì bảng ${letters[2]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[5]}`, team2: `Nhì bảng ${letters[4]}` });
            qfMatchups.push({ team1: `Nhất bảng ${letters[7]}`, team2: `Nhì bảng ${letters[6]}` });
          }

          // Build rounds
          type BracketMatch = { team1: string; team2: string };
          const rounds: { name: string; matches: BracketMatch[] }[] = [];

          // First round
          const firstRoundName = numGroups === 2 ? 'Bán kết' : (numGroups === 3 || numGroups === 4) ? 'Tứ kết' : 'Vòng 1/8';
          rounds.push({ name: firstRoundName, matches: qfMatchups });

          // Generate subsequent rounds
          let prevMatches = qfMatchups;
          let prevRoundName = firstRoundName;
          while (prevMatches.length > 1) {
            const nextMatches: BracketMatch[] = [];
            for (let i = 0; i < prevMatches.length; i += 2) {
              nextMatches.push({ team1: `Thắng ${prevRoundName} ${i + 1}`, team2: `Thắng ${prevRoundName} ${i + 2}` });
            }
            const roundName = nextMatches.length === 1 ? 'Chung kết'
              : nextMatches.length === 2 ? 'Bán kết'
              : nextMatches.length === 4 ? 'Tứ kết'
              : `Vòng 1/${nextMatches.length * 2}`;
            rounds.push({ name: roundName, matches: nextMatches });
            prevRoundName = roundName;
            prevMatches = nextMatches;
          }

          return (
            <BracketPreview
              rounds={rounds}
              hasThirdPlace={category.has_third_place}
              isOwner={isOwner}
              numGroups={numGroups}
              onToggleThirdPlace={async (val) => {
                await toggleThirdPlace(category.id, val);
                onStarted(); // reload
              }}
            />
          );
        })()}
      </div>
    </div>
  );
}

// --- Bracket Preview with SVG connectors ---
type BracketMatch = { team1: string; team2: string };
type BracketRound = { name: string; matches: BracketMatch[] };

function BracketPreview({ rounds, hasThirdPlace, isOwner, numGroups, onToggleThirdPlace }: {
  rounds: BracketRound[];
  hasThirdPlace: boolean;
  isOwner: boolean;
  numGroups: number;
  onToggleThirdPlace: (val: boolean) => Promise<void>;
}) {
  const bracketRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const drawLines = useCallback(() => {
    if (!bracketRef.current || !svgRef.current) return;
    const container = bracketRef.current;
    const svg = svgRef.current;

    // Phase 1: Reset all transforms
    container.querySelectorAll<HTMLElement>('[data-r], [data-label]').forEach(el => {
      el.style.transform = '';
    });

    // Phase 2: Reposition later-round matches to center on source pairs
    for (let rIdx = 1; rIdx < rounds.length; rIdx++) {
      for (let mIdx = 0; mIdx < rounds[rIdx].matches.length; mIdx++) {
        const src1 = container.querySelector(`[data-r="${rIdx - 1}"][data-m="${mIdx * 2}"]`);
        const src2 = container.querySelector(`[data-r="${rIdx - 1}"][data-m="${mIdx * 2 + 1}"]`);
        const dest = container.querySelector(`[data-r="${rIdx}"][data-m="${mIdx}"]`) as HTMLElement;
        if (!src1 || !src2 || !dest) continue;

        const s1 = src1.getBoundingClientRect();
        const s2 = src2.getBoundingClientRect();
        const d = dest.getBoundingClientRect();

        const targetY = (s1.top + s1.height / 2 + s2.top + s2.height / 2) / 2;
        const currentY = d.top + d.height / 2;
        const offset = targetY - currentY;

        if (Math.abs(offset) > 0.5) {
          dest.style.transform = `translateY(${offset}px)`;
        }
      }

      // Reposition label to sit above first match with consistent spacing
      const label = container.querySelector(`[data-label="${rIdx}"]`) as HTMLElement;
      const firstMatch = container.querySelector(`[data-r="${rIdx}"][data-m="0"]`);
      if (label && firstMatch) {
        const matchRect = firstMatch.getBoundingClientRect();
        const labelRect = label.getBoundingClientRect();
        // Target: label bottom should be 16px above the first match top
        const targetLabelBottom = matchRect.top - 16;
        const currentLabelBottom = labelRect.bottom;
        const labelOffset = targetLabelBottom - currentLabelBottom;
        if (Math.abs(labelOffset) > 0.5) {
          label.style.transform = `translateY(${labelOffset}px)`;
        }
      }
    }

    // Phase 3: Re-measure and draw SVG lines
    const cRect = container.getBoundingClientRect();
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const createLine = (x1: number, y1: number, x2: number, y2: number) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute('stroke', 'rgba(255,255,255,0.1)');
      line.setAttribute('stroke-width', '2');
      svg.appendChild(line);
    };

    for (let rIdx = 0; rIdx < rounds.length - 1; rIdx++) {
      const nextRound = rounds[rIdx + 1];

      for (let pIdx = 0; pIdx < nextRound.matches.length; pIdx++) {
        const m1El = container.querySelector(`[data-r="${rIdx}"][data-m="${pIdx * 2}"]`);
        const m2El = container.querySelector(`[data-r="${rIdx}"][data-m="${pIdx * 2 + 1}"]`);
        const nEl = container.querySelector(`[data-r="${rIdx + 1}"][data-m="${pIdx}"]`);

        if (!m1El || !m2El || !nEl) continue;

        const m1 = m1El.getBoundingClientRect();
        const m2 = m2El.getBoundingClientRect();
        const n = nEl.getBoundingClientRect();

        const y1 = m1.top + m1.height / 2 - cRect.top;
        const y2 = m2.top + m2.height / 2 - cRect.top;
        const yN = n.top + n.height / 2 - cRect.top;

        const xStart = m1.right - cRect.left;
        const xEnd = n.left - cRect.left;
        const xMid = (xStart + xEnd) / 2;

        // Horizontal arms from sources
        createLine(xStart, y1, xMid, y1);
        createLine(xStart, y2, xMid, y2);
        // Vertical bar
        createLine(xMid, y1, xMid, y2);
        // Output to next match (now aligned because of Phase 2)
        createLine(xMid, yN, xEnd, yN);
      }
    }
  }, [rounds]);

  useEffect(() => {
    const timer = requestAnimationFrame(drawLines);
    const handleResize = () => requestAnimationFrame(drawLines);
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [drawLines]);

  return (
    <div className="mt-6 pt-6 border-t border-white/5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-lg">🏆</span>
          <h4 className="text-sm font-semibold text-white">Sơ đồ vòng loại trực tiếp</h4>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => onToggleThirdPlace(!hasThirdPlace)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              hasThirdPlace
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-slate-800/50 text-slate-500 border-white/10 hover:bg-white/5'
            }`}
          >
            🥉 Tranh hạng 3
            <div className={`w-8 h-4 rounded-full transition-all relative ${
              hasThirdPlace ? 'bg-amber-500' : 'bg-slate-700'
            }`}>
              <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                hasThirdPlace ? 'left-[18px]' : 'left-0.5'
              }`} />
            </div>
          </button>
        )}
      </div>
      <div className="overflow-x-auto pb-2">
        <div ref={bracketRef} className="relative flex gap-0 min-w-max items-center">
          {/* SVG overlay for connector lines */}
          <svg ref={svgRef} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }} />

          {rounds.map((round, rIdx) => (
            <div key={rIdx} className="flex-shrink-0 px-5 flex flex-col" style={{ zIndex: 2 }}>
              <div data-label={rIdx} className="text-center text-xs font-medium text-violet-400 mb-4 h-4">{round.matches.length === 1 && rounds.length > 1 ? `🏆 ${round.name}` : round.name}</div>
              <div className="flex flex-col justify-around flex-1" style={{ gap: `${8 + (Math.pow(2, rIdx) - 1) * 56}px` }}>
                {round.matches.map((match, mIdx) => (
                  <div
                    key={mIdx}
                    data-r={rIdx}
                    data-m={mIdx}
                    className="bg-slate-900/60 border border-white/5 rounded-lg overflow-hidden w-48"
                  >
                    <div className="px-3 py-1.5 text-xs text-slate-300 border-b border-white/5 truncate">
                      {match.team1}
                    </div>
                    <div className="px-3 py-1.5 text-xs text-slate-300 truncate">
                      {match.team2}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Third place match — to the right of final */}
          {hasThirdPlace && (
            <div className="flex-shrink-0 flex flex-col items-center justify-center pl-6" style={{ zIndex: 2 }}>
              <div className="text-center text-xs font-medium text-amber-500 mb-4 h-4">🥉 Tranh Hạng 3</div>
              <div className="bg-slate-900/60 border border-white/5 rounded-lg overflow-hidden w-40">
                <div className="px-3 py-1.5 text-xs text-slate-500 border-b border-white/5">Thua Bán Kết 1</div>
                <div className="px-3 py-1.5 text-xs text-slate-500">Thua Bán Kết 2</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Legend for 3-group bracket */}
      {numGroups === 3 && (
        <div className="mt-4 px-4 py-3 rounded-xl bg-slate-900/40 border border-white/5">
          <p className="text-xs font-medium text-slate-400 mb-2">📌 Chú thích:</p>
          <ul className="text-xs text-slate-500 space-y-1">
            <li>• <span className="text-slate-300">Bảng 2 đội</span> — Bảng chỉ có 2 đội (Nhất + Nhì) vào vòng trong</li>
            <li>• <span className="text-slate-300">Bảng 3 đội(1)</span> — Bảng có 3 đội vào vòng trong thứ nhất (Nhất + Nhì + Ba)</li>
            <li>• <span className="text-slate-300">Bảng 3 đội(2)</span> — Bảng có 3 đội vào vòng trong thứ hai (Nhất + Nhì + Ba)</li>
          </ul>
          <p className="text-xs text-slate-600 mt-2 italic">Vị trí bảng sẽ được xác định tự động dựa trên kết quả vòng bảng</p>
        </div>
      )}
    </div>
  );
}

