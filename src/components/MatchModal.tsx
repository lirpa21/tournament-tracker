'use client';

import { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Match, SportType } from '@/types/tournament';
import { parseSets } from '@/lib/tournament-logic';

interface MatchModalProps {
  isOpen: boolean;
  match: Match | null;
  showPenalty: boolean;
  sportType?: SportType;
  bestOf?: number;
  onSave: (score1: number, score2: number, penalty1: number | null, penalty2: number | null, sets: number[][] | null, winner: string | null) => void;
  onClose: () => void;
  onResetKnockout?: () => void;
}

export default function MatchModal({ isOpen, match, showPenalty, sportType = 'football', bestOf = 3, onSave, onClose, onResetKnockout }: MatchModalProps) {
  // Initial state derived from props — parent uses key={match?.id} to remount on match change
  const [score1, setScore1] = useState(() => match?.played ? match.score1 ?? 0 : 0);
  const [score2, setScore2] = useState(() => match?.played ? match.score2 ?? 0 : 0);
  const [penaltyEnabled, setPenaltyEnabled] = useState(() => match?.penalty1 !== null && match?.penalty1 !== undefined);
  const [pen1, setPen1] = useState(() => match?.penalty1 ?? 0);
  const [pen2, setPen2] = useState(() => match?.penalty2 ?? 0);
  // Racket: set scores
  const [sets, setSets] = useState<number[][]>(() => {
    if (!match) return Array.from({ length: bestOf }, () => [0, 0]);
    const existing = parseSets(match.sets);
    if (existing && existing.length > 0) {
      const padded = existing.map((s: number[]) => [...s]);
      while (padded.length < bestOf) padded.push([0, 0]);
      return padded;
    }
    return Array.from({ length: bestOf }, () => [0, 0]);
  });
  const [touchedInputs, setTouchedInputs] = useState<Set<string>>(() => {
    if (!match) return new Set<string>();
    const existing = parseSets(match.sets);
    if (existing && existing.length > 0) {
      const touched = new Set<string>();
      existing.forEach((s: number[], i: number) => {
        if (s[0] > 0 || s[1] > 0) { touched.add(`${i}-0`); touched.add(`${i}-1`); }
      });
      return touched;
    }
    return new Set<string>();
  });
  const score1Ref = useRef<HTMLInputElement>(null);
  const set1Ref = useRef<HTMLInputElement>(null);

  const isRacket = sportType === 'racket';
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Auto-focus on mount
  useEffect(() => {
    if (isOpen && match) {
      const ref = isRacket ? set1Ref : score1Ref;
      setTimeout(() => {
        ref.current?.focus();
        ref.current?.select();
      }, 100);
    }
  }, [isOpen, match, isRacket]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !match) return null;

  const updateSet = (setIdx: number, playerIdx: number, value: number) => {
    setSets(prev => {
      const updated = prev.map(s => [...s]);
      updated[setIdx][playerIdx] = Math.max(0, value);
      return updated;
    });
    setTouchedInputs(prev => new Set(prev).add(`${setIdx}-${playerIdx}`));
  };

  // Calculate set wins up to a certain index
  const getSetsWonUpTo = (upTo: number): [number, number] => {
    let s1 = 0, s2 = 0;
    for (let i = 0; i <= upTo && i < sets.length; i++) {
      if (sets[i][0] > sets[i][1]) s1++;
      else if (sets[i][1] > sets[i][0]) s2++;
    }
    return [s1, s2];
  };

  const getSetsWon = (): [number, number] => getSetsWonUpTo(sets.length - 1);

  // How many sets does a team need to win?
  const setsToWin = Math.ceil(bestOf / 2);

  // Determine how many sets should be visible (auto-stop when decided)
  const getVisibleSets = (): number => {
    let s1 = 0, s2 = 0;
    for (let i = 0; i < sets.length; i++) {
      if (sets[i][0] > sets[i][1]) s1++;
      else if (sets[i][1] > sets[i][0]) s2++;
      if (s1 >= setsToWin || s2 >= setsToWin) return i + 1;
    }
    return sets.length;
  };

  const visibleSets = getVisibleSets();
  const [totalWon1, totalWon2] = getSetsWon();
  const isMatchDecided = (() => {
    if (!(totalWon1 >= setsToWin || totalWon2 >= setsToWin)) return false;
    // Only count as decided if both sides of each decided set have been touched by user
    for (let i = 0; i < sets.length; i++) {
      if (sets[i][0] !== sets[i][1]) {
        if (!touchedInputs.has(`${i}-0`) || !touchedInputs.has(`${i}-1`)) {
          return false;
        }
      }
    }
    return true;
  })();

  const handleSave = () => {
    if (isRacket) {
      const [setsWon1, setsWon2] = getSetsWon();
      const activeSets = sets.filter(s => s[0] > 0 || s[1] > 0);
      // Only declare winner when a team reaches setsToWin (e.g. 2 for BO3, 3 for BO5)
      let winner: string | null = null;
      if (setsWon1 >= setsToWin) winner = match.team1;
      else if (setsWon2 >= setsToWin) winner = match.team2;
      onSave(setsWon1, setsWon2, null, null, activeSets.length > 0 ? activeSets : null, winner);
    } else {
      const isTied = score1 === score2;
      const isNonZeroTie = isTied && score1 > 0;
      const usePenalty = isNonZeroTie || penaltyEnabled;
      const winner = score1 > score2 ? match.team1
        : score2 > score1 ? match.team2
        : usePenalty ? (pen1 > pen2 ? match.team1 : pen2 > pen1 ? match.team2 : null)
        : null;
      onSave(
        score1,
        score2,
        usePenalty ? pen1 : null,
        usePenalty ? pen2 : null,
        null,
        winner
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-slate-800 border border-white/10 rounded-2xl w-full max-w-lg mx-4 shadow-2xl shadow-black/40 animate-scaleIn"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
          <h3 className="text-white font-semibold">Kết quả trận đấu</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-6">
          {isRacket ? (
            /* === RACKET/TENNIS: Set-based scoring === */
            <div>
              {/* Team names — 3-col: [spacer+team1 right] [vs center] [team2+spacer left] */}
              <div className="flex items-center gap-3 mb-4">
                <span className="flex-1 text-right text-sm font-semibold text-white">{match.team1}</span>
                <span className="shrink-0 w-8 text-center text-xs text-slate-500">vs</span>
                <span className="flex-1 text-left text-sm font-semibold text-white">{match.team2}</span>
              </div>

              {/* Set scores — same 3-col layout so "-" aligns with "vs" */}
              <div className="space-y-2">
                {sets.slice(0, visibleSets).map((set, si) => {
                  const [w1Before, w2Before] = si > 0 ? getSetsWonUpTo(si - 1) : [0, 0];
                  const isSetDisabled = w1Before >= setsToWin || w2Before >= setsToWin;

                  return (
                    <div key={si} className={`flex items-center gap-3 ${isSetDisabled ? 'opacity-40' : ''}`}>
                      <div className="flex-1 flex items-center justify-end gap-2">
                        <span className="text-xs text-slate-500">Séc {si + 1}</span>
                        <input
                          ref={si === 0 ? set1Ref : undefined}
                          type="number"
                          min={0}
                          value={set[0] === 0 && set[1] === 0 ? '' : set[0]}
                          disabled={isSetDisabled}
                          onChange={e => updateSet(si, 0, parseInt(e.target.value) || 0)}
                          className="w-16 h-10 text-center text-sm font-bold bg-slate-900/50 border border-white/10 rounded-lg text-white focus:border-violet-500 outline-none transition-all disabled:opacity-50"
                        />
                      </div>
                      <span className="shrink-0 w-8 text-center text-slate-500 font-bold">-</span>
                      <div className="flex-1 flex items-center justify-start gap-2">
                        <input
                          type="number"
                          min={0}
                          value={set[1] === 0 && set[0] === 0 ? '' : set[1]}
                          disabled={isSetDisabled}
                          onChange={e => updateSet(si, 1, parseInt(e.target.value) || 0)}
                          className="w-16 h-10 text-center text-sm font-bold bg-slate-900/50 border border-white/10 rounded-lg text-white focus:border-violet-500 outline-none transition-all disabled:opacity-50"
                        />
                        <span className="text-xs w-5">
                          {set[0] > set[1] ? '🟢' : set[1] > set[0] ? '🔴' : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>



              {isMatchDecided && (
                <div className="mt-3 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-center">
                  <span className="text-xs text-emerald-400 font-medium">
                    ✓ {totalWon1 > totalWon2 ? match.team1 : match.team2} thắng {Math.max(totalWon1, totalWon2)}-{Math.min(totalWon1, totalWon2)}
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* === FOOTBALL: Single score === */
            <>
              <div className="flex items-center justify-center gap-6">
                {/* Team 1 */}
                <div className="flex flex-col items-center gap-3">
                  <span className="text-sm font-semibold text-white">{match.team1}</span>
                  <input
                    ref={score1Ref}
                    type="number"
                    min={0}
                    value={score1}
                    onChange={e => setScore1(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-20 h-16 text-center text-2xl font-bold bg-slate-900/50 border border-white/10 rounded-xl text-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                  />
                </div>

                {/* VS */}
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 flex items-center justify-center">
                  <span className="text-xs font-black text-violet-300 tracking-wide">VS</span>
                </div>

                {/* Team 2 */}
                <div className="flex flex-col items-center gap-3">
                  <span className="text-sm font-semibold text-white">{match.team2}</span>
                  <input
                    type="number"
                    min={0}
                    value={score2}
                    onChange={e => setScore2(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-20 h-16 text-center text-2xl font-bold bg-slate-900/50 border border-white/10 rounded-xl text-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Penalty section */}
              {showPenalty && (() => {
                const isTied = score1 === score2;
                const isNonZeroTie = isTied && score1 > 0;
                // Auto-enable penalty for non-zero ties
                const showPen = isNonZeroTie || penaltyEnabled;

                return (
                  <div className="mt-6 pt-4 border-t border-white/5">
                    {isNonZeroTie ? (
                      <p className="text-sm text-amber-400 mb-4">⚠️ Hòa {score1}-{score2} — Cần đá luân lưu</p>
                    ) : isTied && score1 === 0 ? (
                      <label className="flex items-center gap-3 cursor-pointer mb-4">
                        <input
                          type="checkbox"
                          checked={penaltyEnabled}
                          onChange={e => setPenaltyEnabled(e.target.checked)}
                          className="w-4 h-4 rounded border-white/20 bg-slate-900/50 text-violet-500 focus:ring-violet-500/20"
                        />
                        <span className="text-sm text-slate-300">Penalty shootout</span>
                      </label>
                    ) : null}
                    {showPen && (
                      <div className="flex items-center justify-center gap-4">
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-xs text-slate-400">{match.team1}</span>
                          <input
                            type="number"
                            min={0}
                            value={pen1}
                            onChange={e => setPen1(Math.max(0, parseInt(e.target.value) || 0))}
                            className="w-16 h-12 text-center text-lg font-bold bg-slate-900/50 border border-white/10 rounded-lg text-white focus:border-violet-500 outline-none transition-all"
                          />
                        </div>
                        <span className="text-slate-500 font-bold">-</span>
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-xs text-slate-400">{match.team2}</span>
                          <input
                            type="number"
                            min={0}
                            value={pen2}
                            onChange={e => setPen2(Math.max(0, parseInt(e.target.value) || 0))}
                            className="w-16 h-12 text-center text-lg font-bold bg-slate-900/50 border border-white/10 rounded-lg text-white focus:border-violet-500 outline-none transition-all"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-6 py-4 border-t border-white/5">
          {/* Left side: BO badge (racket) + reset button */}
          <div className="flex items-center gap-2 flex-1">
            {isRacket && (
              <>
                <span className="px-2 py-0.5 rounded text-[0.65rem] font-medium bg-slate-700/50 text-slate-400">
                  BO{bestOf}
                </span>
                <span className={`px-3 py-1 rounded-lg text-sm font-bold border ${
                  isMatchDecided
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-violet-500/10 text-violet-300 border-violet-500/20'
                }`}>
                  {totalWon1} - {totalWon2}
                </span>
              </>
            )}
            {onResetKnockout && match?.played && (match?.type === 'knockout' || match?.type === 'thirdplace') && (
              <button
                onClick={() => setShowResetConfirm(true)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-all ml-auto"
              >
                🔄 Huỷ kết quả
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 transition-all text-sm font-medium"
          >
            Hủy
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-medium text-sm hover:from-violet-600 hover:to-fuchsia-600 transition-all shadow-lg shadow-violet-500/20"
          >
            Lưu kết quả
          </button>
        </div>

        {/* Reset confirm overlay */}
        {showResetConfirm && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm rounded-2xl flex items-center justify-center z-10">
            <div className="bg-slate-800 border border-white/10 rounded-2xl p-6 max-w-sm mx-4 text-center">
              <div className="text-3xl mb-3">⚠️</div>
              <h4 className="text-white font-semibold mb-2">Huỷ kết quả trận đấu?</h4>
              <p className="text-sm text-slate-400 mb-5">
                Các trận vòng sau liên quan cũng sẽ bị huỷ kết quả.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="px-5 py-2.5 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 transition-all text-sm font-medium"
                >
                  Không
                </button>
                <button
                  onClick={() => {
                    setShowResetConfirm(false);
                    onResetKnockout?.();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-red-500/80 hover:bg-red-500 text-white font-medium text-sm transition-all"
                >
                  Huỷ kết quả
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
