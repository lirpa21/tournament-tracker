'use client';

import { useMemo, useRef, useCallback, useEffect } from 'react';

interface KnockoutLivePreviewProps {
  teams: string[];
}

export default function KnockoutLivePreview({ teams }: KnockoutLivePreviewProps) {
  const bracketRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Build bracket rounds from teams
  const rounds = useMemo(() => {
    if (teams.length === 0) return [];

    const totalSlots = teams.length <= 1 ? 2 : Math.pow(2, Math.ceil(Math.log2(teams.length)));
    const numFirstRoundMatches = totalSlots / 2;

    const firstRound: { team1: string | null; team2: string | null }[] = [];
    for (let i = 0; i < numFirstRoundMatches; i++) {
      firstRound.push({ team1: teams[i * 2] || null, team2: teams[i * 2 + 1] || null });
    }

    const getRoundName = (n: number) => {
      if (n === 1) return 'Chung kết';
      if (n === 2) return 'Bán kết';
      if (n === 4) return 'Tứ kết';
      return `Vòng 1/${n * 2}`;
    };

    type RoundMatch = { team1: string | null; team2: string | null; visible: boolean };
    const allRounds: { name: string; matches: RoundMatch[] }[] = [];

    allRounds.push({
      name: getRoundName(numFirstRoundMatches),
      matches: firstRound.map(m => ({ ...m, visible: !!(m.team1 || m.team2) })),
    });

    // Build subsequent rounds (Bán kết, Chung kết, etc.)
    type PrevMatch = { team1: string | null; team2: string | null; visible?: boolean };
    let prev: PrevMatch[] = firstRound.map((m, i) => ({ ...m, visible: allRounds[0].matches[i].visible }));
    while (prev.length > 1) {
      const next: RoundMatch[] = [];
      for (let i = 0; i < prev.length; i += 2) {
        const p1 = prev[i];
        const p2 = prev[i + 1];
        // For first round: check actual teams; for later rounds: check if both source matches are visible
        const p1Ready = p1?.visible !== undefined ? p1.visible : !!(p1?.team1 && p1?.team2);
        const p2Ready = p2?.visible !== undefined ? p2.visible : !!(p2?.team1 && p2?.team2);
        next.push({ team1: null, team2: null, visible: !!(p1Ready && p2Ready) });
      }
      allRounds.push({ name: getRoundName(next.length), matches: next });
      prev = next;
    }

    return allRounds;
  }, [teams]);

  // Draw connector lines using DOM measurement (same approach as BracketPreview)
  const drawLines = useCallback(() => {
    if (!bracketRef.current || !svgRef.current) return;
    const container = bracketRef.current;
    const svg = svgRef.current;

    // Phase 1: Reset transforms on later-round matches
    container.querySelectorAll<HTMLElement>('[data-r], [data-label]').forEach(el => {
      el.style.transform = '';
    });

    // Force reflow so measurements are accurate
    void container.offsetHeight;

    // Phase 2: Reposition later-round matches to center on source pairs
    for (let rIdx = 1; rIdx < rounds.length; rIdx++) {
      for (let mIdx = 0; mIdx < rounds[rIdx].matches.length; mIdx++) {
        if (!rounds[rIdx].matches[mIdx].visible) continue;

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

      // Reposition label
      const label = container.querySelector(`[data-label="${rIdx}"]`) as HTMLElement;
      const firstMatch = container.querySelector(`[data-r="${rIdx}"][data-m="0"]`);
      if (label && firstMatch) {
        const matchRect = firstMatch.getBoundingClientRect();
        const labelRect = label.getBoundingClientRect();
        const targetBottom = matchRect.top - 16;
        const currentBottom = labelRect.bottom;
        const labelOffset = targetBottom - currentBottom;
        if (Math.abs(labelOffset) > 0.5) {
          label.style.transform = `translateY(${labelOffset}px)`;
        }
      }

      // Force reflow before processing next round
      void container.offsetHeight;
    }

    // Phase 3: Draw SVG lines
    const cRect = container.getBoundingClientRect();
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const createLine = (x1: number, y1: number, x2: number, y2: number) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute('stroke', 'rgba(139,92,246,0.3)');
      line.setAttribute('stroke-width', '2');
      svg.appendChild(line);
    };

    for (let rIdx = 0; rIdx < rounds.length - 1; rIdx++) {
      const nextRound = rounds[rIdx + 1];
      for (let pIdx = 0; pIdx < nextRound.matches.length; pIdx++) {
        if (!nextRound.matches[pIdx].visible) continue;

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

        createLine(xStart, y1, xMid, y1);
        createLine(xStart, y2, xMid, y2);
        createLine(xMid, y1, xMid, y2);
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

  if (teams.length === 0) return null;

  const getTeamDelay = (roundIdx: number, matchIdx: number, isTeam2: boolean) => {
    if (roundIdx > 0) return roundIdx * 300 + 200;
    return (matchIdx * 2 + (isTeam2 ? 1 : 0)) * 80;
  };

  return (
    <div className="mt-6 pt-6 border-t border-white/5">
      <div className="flex items-center gap-2 mb-4">
        <span className="text-lg">🏆</span>
        <h4 className="text-sm font-semibold text-white">Sơ đồ thi đấu</h4>
        <span className="text-xs text-slate-500 ml-2">{teams.length} đội</span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div ref={bracketRef} className="relative flex gap-0 min-w-max items-center">
          <svg ref={svgRef} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }} />

          {rounds.map((round, rIdx) => {
            const hasVisible = round.matches.some(m => m.visible);
            if (!hasVisible) return null;

            return (
              <div key={rIdx} className="flex-shrink-0 px-5 flex flex-col" style={{ zIndex: 2 }}>
                <div
                  data-label={rIdx}
                  className="text-center text-xs font-medium text-violet-400 mb-4 h-4 animate-fadeIn"
                  style={{ animationDelay: `${rIdx * 300}ms`, animationFillMode: 'both' }}
                >
                  {round.matches.length === 1 ? `🏆 ${round.name}` : round.name}
                </div>

                <div
                  className="flex flex-col justify-around flex-1"
                  style={{ gap: `${8 + (Math.pow(2, rIdx) - 1) * 56}px` }}
                >
                  {round.matches.map((match, mIdx) => {
                    if (!match.visible) {
                      return <div key={mIdx} className="w-40 h-[52px] opacity-0" />;
                    }

                    const delay1 = getTeamDelay(rIdx, mIdx, false);
                    const delay2 = getTeamDelay(rIdx, mIdx, true);

                    return (
                      <div
                        key={mIdx}
                        data-r={rIdx}
                        data-m={mIdx}
                        className="bg-slate-900/60 border border-white/5 rounded-lg overflow-hidden w-40 animate-fadeIn"
                        style={{ animationDelay: `${Math.min(delay1, delay2)}ms`, animationFillMode: 'both' }}
                      >
                        {rIdx === 0 && match.team1 ? (
                          <div
                            className="px-3 py-1.5 text-xs text-slate-200 border-b border-white/5 truncate font-medium"
                            style={{ animation: `fadeSlideIn 0.3s ease-out ${delay1}ms both` }}
                          >
                            {match.team1}
                          </div>
                        ) : (
                          <div className="px-3 py-1.5 text-xs text-slate-600 border-b border-white/5 truncate italic">
                            {rIdx === 0 ? '...' : 'TBD'}
                          </div>
                        )}

                        {rIdx === 0 && match.team2 ? (
                          <div
                            className="px-3 py-1.5 text-xs text-slate-200 truncate font-medium"
                            style={{ animation: `fadeSlideIn 0.3s ease-out ${delay2}ms both` }}
                          >
                            {match.team2}
                          </div>
                        ) : (
                          <div className="px-3 py-1.5 text-xs text-slate-600 truncate italic">
                            {rIdx === 0 ? '...' : 'TBD'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
