'use client';

import { useRef, useEffect, useCallback } from 'react';
import { Match } from '@/types/tournament';

interface KnockoutBracketProps {
  matches: Match[];
  thirdPlaceMatch: Match | null;
  onMatchClick: (match: Match) => void;
  hasThirdPlace: boolean;
  bestOf?: number;
}

interface RoundData {
  name: string;
  roundIndex: number;
  matches: Match[];
}

export default function KnockoutBracket({ matches, thirdPlaceMatch, onMatchClick, hasThirdPlace, bestOf = 3 }: KnockoutBracketProps) {
  const bracketRef = useRef<HTMLDivElement>(null);

  // Group matches by round
  const rounds: RoundData[] = [];
  const roundMap = new Map<number, Match[]>();

  matches.forEach(m => {
    const ri = m.round_index ?? 0;
    if (!roundMap.has(ri)) roundMap.set(ri, []);
    roundMap.get(ri)!.push(m);
  });

  roundMap.forEach((rMatches, ri) => {
    const sorted = rMatches.sort((a, b) => a.match_index - b.match_index);
    rounds.push({ name: sorted[0]?.round_name || '', roundIndex: ri, matches: sorted });
  });

  rounds.sort((a, b) => a.roundIndex - b.roundIndex);

  // Draw SVG connectors
  const drawConnectors = useCallback(() => {
    if (!bracketRef.current) return;
    const bracket = bracketRef.current;
    const svgs = bracket.querySelectorAll<SVGSVGElement>('.connector-svg');

    svgs.forEach(svg => {
      const pairEl = svg.parentElement;
      if (!pairEl) return;

      const roundIdx = parseInt(pairEl.dataset.round || '0');
      const pairIdx = parseInt(pairEl.dataset.pair || '0');

      const currentRound = bracket.querySelector(`[data-round-col="${roundIdx}"]`);
      const nextRound = bracket.querySelector(`[data-round-col="${roundIdx + 1}"]`);
      if (!currentRound || !nextRound) return;

      const currentWrappers = currentRound.querySelectorAll('.bracket-match-wrapper');
      const nextWrappers = nextRound.querySelectorAll('.bracket-match-wrapper');

      const m1Wrapper = currentWrappers[pairIdx * 2];
      const m2Wrapper = currentWrappers[pairIdx * 2 + 1];
      const nWrapper = nextWrappers[pairIdx];

      if (!m1Wrapper || !m2Wrapper || !nWrapper) return;

      const m1 = m1Wrapper.querySelector('.bracket-match-el');
      const m2 = m2Wrapper.querySelector('.bracket-match-el');
      const nm = nWrapper.querySelector('.bracket-match-el');

      if (!m1 || !m2 || !nm) return;

      const pairRect = pairEl.getBoundingClientRect();
      const m1Rect = m1.getBoundingClientRect();
      const m2Rect = m2.getBoundingClientRect();
      const nmRect = nm.getBoundingClientRect();

      const y1 = m1Rect.top + m1Rect.height / 2 - pairRect.top;
      const y2 = m2Rect.top + m2Rect.height / 2 - pairRect.top;
      const yTarget = nmRect.top + nmRect.height / 2 - pairRect.top;
      const w = pairRect.width;
      const midX = w / 2;

      const lines = svg.querySelectorAll('line');
      if (lines.length >= 4) {
        setLinePos(lines[0], 0, y1, midX, y1);
        setLinePos(lines[1], midX, y1, midX, y2);
        setLinePos(lines[2], 0, y2, midX, y2);
        setLinePos(lines[3], midX, yTarget, w, yTarget);
      }
    });

    // Reposition round labels to maintain consistent spacing above first match
    bracket.querySelectorAll<HTMLElement>('[data-round-label]').forEach(label => {
      label.style.transform = '';
      const rIdx = label.dataset.roundLabel;
      const roundCol = bracket.querySelector(`[data-round-col="${rIdx}"]`);
      if (!roundCol) return;
      const firstMatch = roundCol.querySelector('.bracket-match-el');
      if (!firstMatch) return;
      const matchRect = firstMatch.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      const targetBottom = matchRect.top - 16; // 16px gap
      const offset = targetBottom - labelRect.bottom;
      if (Math.abs(offset) > 0.5) {
        label.style.transform = `translateY(${offset}px)`;
      }
    });
  }, []);

  useEffect(() => {
    const timer = requestAnimationFrame(drawConnectors);
    const handleResize = () => requestAnimationFrame(drawConnectors);
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [drawConnectors, matches]);

  if (matches.length === 0) return null;

  return (
    <div ref={bracketRef} className="flex gap-0 overflow-x-auto pb-4 min-h-[400px]">
      {rounds.map((round, rIdx) => (
        <div key={rIdx} className="contents">
          {/* Round column */}
          <div className="flex-shrink-0" data-round-col={rIdx}>
            <div data-round-label={rIdx} className="text-center text-sm font-bold text-amber-500 uppercase tracking-wider mb-4 px-4">
              {round.matches.length === 1 && rounds.length > 1 ? `🏆 ${round.name}` : round.name}
            </div>
            <div className="flex flex-col justify-around h-[calc(100%-2rem)] gap-4 px-2">
              {round.matches.map((match) => {
                // Parse § labels for first-round matches (preview bracket)
                const parseLabel = (name: string | null) => {
                  if (!name) return { display: null, label: null };
                  if (name.includes('§')) {
                    const [teamName, origin] = name.split('§');
                    // Hide label if it contains 'undefined' (non-existent group slots)
                    const validLabel = origin && !origin.includes('undefined') ? origin : null;
                    const validDisplay = teamName && !teamName.includes('undefined') ? teamName : null;
                    return { display: validDisplay, label: validLabel };
                  }
                  // Hide plain team names that are just placeholders with 'undefined'
                  if (name.includes('undefined')) return { display: null, label: null };
                  return { display: name, label: null };
                };

                const t1Info = parseLabel(match.team1);
                const t2Info = parseLabel(match.team2);
                const hasLabels = t1Info.label || t2Info.label;

                // Create cleaned match for BracketMatch (strip § encoding)
                const cleanMatch = (hasLabels || match.team1?.includes('§') || match.team2?.includes('§') || match.team1?.includes('undefined') || match.team2?.includes('undefined')) ? {
                  ...match,
                  team1: t1Info.display,
                  team2: t2Info.display,
                } : match;

                return (
                  <div key={match.id} className="bracket-match-wrapper flex items-center">
                    {/* Group origin labels — left of first round */}
                    {hasLabels && rIdx === 0 && (
                      <div className="flex flex-col mr-3 flex-shrink-0" style={{ width: '9rem' }}>
                        <div className="flex items-center border-b border-transparent" style={{ height: '2.25rem' }}>
                          <span className="text-sm text-slate-400 truncate text-right w-full">
                            {t1Info.label || ''}
                          </span>
                        </div>
                        <div className="flex items-center" style={{ height: '2.25rem' }}>
                          <span className="text-sm text-slate-400 truncate text-right w-full">
                            {t2Info.label || ''}
                          </span>
                        </div>
                      </div>
                    )}
                    <BracketMatch
                      match={cleanMatch}
                      isFinal={round.matches.length === 1}
                      categoryBestOf={bestOf}
                      onClick={() => {
                        if (cleanMatch.team1 && cleanMatch.team2) onMatchClick(match);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Connector column */}
          {rIdx < rounds.length - 1 && (
            <div className="flex flex-col justify-around flex-shrink-0 w-12">
              {Array.from({ length: rounds[rIdx + 1]?.matches.length || 0 }, (_, pIdx) => (
                <div
                  key={pIdx}
                  className="relative flex-1"
                  data-round={rIdx}
                  data-pair={pIdx}
                >
                  <svg className="connector-svg absolute inset-0 w-full h-full overflow-visible">
                    <line className="stroke-white/10 stroke-[2] transition-all duration-300" />
                    <line className="stroke-white/10 stroke-[2] transition-all duration-300" />
                    <line className="stroke-white/10 stroke-[2] transition-all duration-300" />
                    <line className="stroke-white/10 stroke-[2] transition-all duration-300" />
                  </svg>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Third place match — separate column to the right of final */}
      {hasThirdPlace && thirdPlaceMatch && (
        <div className="flex-shrink-0 flex flex-col items-center justify-center pl-6">
          <div className="text-center text-sm font-bold text-amber-500 uppercase tracking-wider mb-4">
            🥉 Tranh Hạng 3
          </div>
          {/* Row wrapper (same as bracket-match-wrapper): BracketMatch uses flex-1,
              which would stretch it vertically inside this flex-col column */}
          <div className="flex items-center">
            <BracketMatch
              match={thirdPlaceMatch}
              isFinal={false}
              categoryBestOf={bestOf}
              onClick={() => {
                if (thirdPlaceMatch.team1 && thirdPlaceMatch.team2) onMatchClick(thirdPlaceMatch);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function BracketMatch({ match, isFinal, categoryBestOf = 3, onClick }: { match: Match; isFinal: boolean; categoryBestOf?: number; onClick: () => void }) {
  const bestOf = match.best_of ?? categoryBestOf;
  const hasTeams = match.team1 && match.team2;
  const isWaitingForTeams = !match.team1 && !match.team2 && !match.played;
  const isFirstRound = match.round_index === 0;
  let t1Class = '';
  let t2Class = '';

  if (match.played && match.winner) {
    if (match.winner === match.team1) {
      t1Class = 'bg-amber-500/10 border-amber-500/20';
      t2Class = 'opacity-50';
    } else if (match.winner === match.team2) {
      t2Class = 'bg-amber-500/10 border-amber-500/20';
      t1Class = 'opacity-50';
    }
  }

  // Parse sets for display
  const sets: number[][] | null = match.sets as number[][] | null;
  const isBO1 = bestOf === 1;
  const hasSets = sets && sets.length > 0 && match.played && !isBO1;
  const activeSets = hasSets ? sets.filter((s: number[]) => s[0] > 0 || s[1] > 0) : [];

  // For BO1: show point scores from the single set
  const displayScore1 = isBO1 && match.played && sets && sets.length >= 1 ? sets[0][0] : match.score1;
  const displayScore2 = isBO1 && match.played && sets && sets.length >= 1 ? sets[0][1] : match.score2;

  return (
    <div
      className={`bracket-match-el flex-1 rounded-xl border border-white/10 overflow-hidden ${
        hasTeams ? 'cursor-pointer hover:border-violet-500/30' : ''
      } ${isFinal ? 'ring-1 ring-amber-500/20' : ''} transition-all`}
      style={{ minWidth: '16rem' }}
      onClick={onClick}
    >
      <div className={`flex items-center justify-between px-3 py-2 border-b border-white/5 gap-2 ${t1Class}`}>
        <span className={`text-base flex-shrink-0 truncate ${match.team1 ? 'text-white' : 'text-slate-600 italic'}`}>
          {match.team1 || (isFirstRound && isWaitingForTeams ? (
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 border-2 border-slate-600 border-t-amber-400 rounded-full animate-spin" />
              <span className="text-slate-500 text-sm">Đang chờ...</span>
            </span>
          ) : 'TBD')}
        </span>
        <div className="flex items-center gap-0">
          {hasSets && activeSets.map((s, i) => (
            <span key={i} className={`text-xs w-7 text-center font-medium ${
              s[0] > s[1] ? 'text-amber-400' : 'text-slate-500'
            }`}>
              {s[0]}
            </span>
          ))}
          {hasSets && <span className="text-slate-600 mx-1">│</span>}
          <span className={`text-base font-bold min-w-[1.25rem] text-right ${
            match.played
              ? (match.winner === match.team1 ? 'text-amber-400' : 'text-slate-400')
              : 'text-slate-400'
          }`}>
            {match.played ? displayScore1 : '-'}
          </span>
        </div>
      </div>
      <div className={`flex items-center justify-between px-3 py-2 gap-2 ${t2Class}`}>
        <span className={`text-base flex-shrink-0 truncate ${match.team2 ? 'text-white' : 'text-slate-600 italic'}`}>
          {match.team2 || (isFirstRound && isWaitingForTeams ? (
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 border-2 border-slate-600 border-t-amber-400 rounded-full animate-spin" />
              <span className="text-slate-500 text-sm">Đang chờ...</span>
            </span>
          ) : 'TBD')}
        </span>
        <div className="flex items-center gap-0">
          {hasSets && activeSets.map((s, i) => (
            <span key={i} className={`text-xs w-7 text-center font-medium ${
              s[1] > s[0] ? 'text-amber-400' : 'text-slate-500'
            }`}>
              {s[1]}
            </span>
          ))}
          {hasSets && <span className="text-slate-600 mx-1">│</span>}
          <span className={`text-base font-bold min-w-[1.25rem] text-right ${
            match.played
              ? (match.winner === match.team2 ? 'text-amber-400' : 'text-slate-400')
              : 'text-slate-400'
          }`}>
            {match.played ? displayScore2 : '-'}
          </span>
        </div>
      </div>
      {match.penalty1 !== null && (
        <div className="text-center text-xs text-violet-400 py-1 bg-violet-500/5 border-t border-white/5">
          Pen: {match.penalty1} - {match.penalty2}
        </div>
      )}
    </div>
  );
}

function setLinePos(line: SVGLineElement, x1: number, y1: number, x2: number, y2: number) {
  line.setAttribute('x1', String(x1));
  line.setAttribute('y1', String(y1));
  line.setAttribute('x2', String(x2));
  line.setAttribute('y2', String(y2));
}
