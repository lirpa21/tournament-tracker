'use client';

import { useRef, useState, useEffect } from 'react';
import { Match, SportType, Standings } from '@/types/tournament';
import { calcStandingsBySport } from '@/lib/tournament-logic';

interface StandingsTableProps {
  teams: string[];
  matches: Match[];
  sportType?: SportType;
  bestOf?: number;
}

export default function StandingsTable({ teams, matches, sportType = 'football', bestOf = 3 }: StandingsTableProps) {
  const prevStandingsRef = useRef<Map<string, { values: string[]; index: number }>>(new Map());
  const [animTick, setAnimTick] = useState(0);
  const changesRef = useRef<Map<string, { cellChanges: (null | 'up' | 'down')[]; posChange: number }>>(new Map());

  const isRacket = sportType === 'racket';
  const isBO1 = isRacket && bestOf === 1;
  const standings = calcStandingsBySport(teams, matches, sportType);

  const getVals = (s: Standings): string[] => {
    const gdStr = `${s.gd > 0 ? '+' : ''}${s.gd}`;
    if (isRacket) {
      const ptsDiff = (s.pointsWon || 0) - (s.pointsLost || 0);
      const ptsDiffStr = `${ptsDiff > 0 ? '+' : ''}${ptsDiff}`;
      if (isBO1) {
        // BO1: skip ST, SB, HS (redundant with T, B). Đ also redundant (Win=1, Loss=0 → Đ = T)
        return [String(s.played), String(s.won), String(s.lost), String(s.pointsWon || 0), String(s.pointsLost || 0), ptsDiffStr];
      }
      return [String(s.played), String(s.won), String(s.lost), String(s.setsWon || 0), String(s.setsLost || 0), gdStr, String(s.pointsWon || 0), String(s.pointsLost || 0), ptsDiffStr];
    }
    return [String(s.played), String(s.won), String(s.drawn), String(s.lost), String(s.gf), String(s.ga), gdStr, String(s.pts)];
  };

  // Build current values for comparison
  const currentValues = new Map<string, { values: string[]; index: number }>();
  standings.forEach((s, idx) => {
    currentValues.set(s.team, { values: getVals(s), index: idx });
  });

  // Create fingerprint for change detection
  const fingerprint = standings.map(s => `${s.team}:${s.pts}:${s.gd}:${s.gf}:${s.played}:${s.setsWon || 0}`).join('|');

  // Detect changes and trigger animations via useEffect
  useEffect(() => {
    const prev = prevStandingsRef.current;
    const newChanges = new Map<string, { cellChanges: (null | 'up' | 'down')[]; posChange: number }>();
    let hasChanges = false;

    currentValues.forEach((curr, team) => {
      const old = prev.get(team);
      if (!old) return;

      const cellChanges: (null | 'up' | 'down')[] = curr.values.map((val, ci) => {
        if (old.values[ci] === val) return null;
        const oldNum = parseFloat(old.values[ci].replace('+', ''));
        const newNum = parseFloat(val.replace('+', ''));
        return newNum >= oldNum ? 'up' : 'down';
      });

      const posChange = old.index - curr.index;

      if (cellChanges.some(c => c !== null) || posChange !== 0) {
        newChanges.set(team, { cellChanges, posChange });
        hasChanges = true;
      }
    });

    if (hasChanges) {
      changesRef.current = newChanges;
      setAnimTick(t => t + 1);
    } else {
      changesRef.current = new Map();
    }

    prevStandingsRef.current = new Map(currentValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint]);

  const changes = changesRef.current;
  const statHeaders = isRacket
    ? (isBO1 ? ['TR', 'T', 'B', 'ĐT', 'ĐB', 'HSĐ'] : ['TR', 'T', 'B', 'ST', 'SB', 'HS', 'ĐT', 'ĐB', 'HSĐ'])
    : ['TR', 'T', 'H', 'B', 'BT', 'BB', 'HS', 'Đ'];

  const cellPx = isRacket ? 'px-1.5' : 'px-3';
  const headerPx = isRacket ? 'px-1.5' : 'px-3';

  return (
    <div className="overflow-x-auto">
    <table className="w-full border-collapse min-w-0 table-fixed">
      <thead>
        <tr>
          <th className="px-2 py-2 text-[0.65rem] font-bold text-slate-500 uppercase tracking-wider border-b border-white/5 bg-slate-900/30 text-center w-10">STT</th>
          <th className="px-2 py-2 text-[0.65rem] font-bold text-slate-500 uppercase tracking-wider border-b border-white/5 bg-slate-900/30 text-left">ĐỘI</th>
          {statHeaders.map(h => {
            const isWide = h === 'HS' || h === 'HSĐ' || h === 'Đ';
            return (
              <th
                key={h}
                className={`${headerPx} py-2 text-[0.65rem] font-bold text-slate-500 uppercase tracking-wider border-b border-white/5 bg-slate-900/30 text-center ${isWide ? 'w-[2.5rem]' : 'w-[1.75rem]'}`}
              >
                {h}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {standings.map((s, idx) => {
          const change = changes.get(s.team);
          const vals = getVals(s);

          // Compute display rank: tied teams with same pts share the same rank number
          let displayRank = idx + 1;
          if (s.tiedRank && idx > 0 && standings[idx - 1].tiedRank && standings[idx - 1].pts === s.pts) {
            // Walk back to find the first team in this tied group (same pts)
            let k = idx;
            while (k > 0 && standings[k - 1].tiedRank && standings[k - 1].pts === s.pts) k--;
            displayRank = k + 1;
          }

          return (
            <tr
              key={s.team}
              className="group hover:bg-white/[0.03] transition-colors border-b border-white/[0.03] last:border-b-0"
              style={
                change?.posChange
                  ? { animation: `slideRow 0.5s cubic-bezier(0.22, 1, 0.36, 1)` }
                  : undefined
              }
            >
              {/* Rank cell */}
              <td className="px-2 py-2.5 text-center">
                <span
                  className={`w-[22px] h-[22px] inline-flex items-center justify-center rounded-md text-[0.75rem] font-bold mx-auto ${
                    s.tiedRank
                      ? 'bg-gradient-to-br from-orange-500/30 to-red-500/10 text-orange-400 ring-1 ring-inset ring-orange-500/30'
                      : displayRank === 1
                      ? 'bg-gradient-to-br from-amber-500/30 to-amber-500/10 text-amber-400'
                      : displayRank === 2
                      ? 'bg-gradient-to-br from-slate-400/30 to-slate-400/10 text-slate-300'
                      : 'bg-white/5 text-slate-500'
                  } ${!s.tiedRank && displayRank <= 2 ? 'ring-1 ring-inset ring-white/10' : ''}`}
                >
                  {displayRank}
                </span>
              </td>

              {/* Team name cell */}
              <td className="px-3 py-2.5 text-left">
                <span className="inline-flex items-center gap-2">
                  <span className="text-[0.85rem] text-white font-medium">{s.team}</span>
                  {s.tiedRank && (
                    <span className="text-[0.65rem] text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded-md border border-orange-500/20" title="Cùng thứ hạng — BTC bốc thăm">
                      🎲
                    </span>
                  )}
                </span>
              </td>

              {/* Stat cells */}
              {vals.map((val, ci) => {
                const cellChange = change?.cellChanges?.[ci];
                const isPrimary = isRacket ? (ci === 1 || ci === vals.length - 1) : ci === vals.length - 1; // Racket: T + Đ columns, Football: Đ column
                const delay = cellChange ? ci * 0.08 : 0;

                return (
                  <td
                    key={ci}
                    className={`${cellPx} py-2 text-center text-[0.8rem] border-b border-white/[0.03] ${
                      isPrimary ? 'font-bold text-amber-400' : 'text-slate-300'
                    }`}
                    style={cellChange ? {
                      perspective: '200px',
                      overflow: 'hidden',
                      animation: `cellGlow 1.2s ease-out`,
                    } : { perspective: '200px', overflow: 'hidden' }}
                  >
                    {cellChange ? (
                      <span
                        key={`anim-${animTick}-${ci}`}
                        className={`inline-block ${cellChange === 'up' ? 'animate-flipUp' : 'animate-flipDown'}`}
                        style={{ animationDelay: `${delay}s`, animationFillMode: 'both' }}
                      >
                        {val}
                      </span>
                    ) : (
                      val
                    )}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}
