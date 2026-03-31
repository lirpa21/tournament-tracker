'use client';

import { useMemo } from 'react';

interface KnockoutLivePreviewProps {
  teams: string[];
}

export default function KnockoutLivePreview({ teams }: KnockoutLivePreviewProps) {
  // Build bracket rounds from teams
  const rounds = useMemo(() => {
    if (teams.length === 0) return [];

    // First round: pair teams 1v2, 3v4, etc.
    const firstRound: { team1: string | null; team2: string | null }[] = [];
    // Calculate total slots needed (next power of 2)
    const totalSlots = teams.length <= 1 ? 2 : Math.pow(2, Math.ceil(Math.log2(teams.length)));
    const numFirstRoundMatches = totalSlots / 2;

    for (let i = 0; i < numFirstRoundMatches; i++) {
      const t1 = teams[i * 2] || null;
      const t2 = teams[i * 2 + 1] || null;
      firstRound.push({ team1: t1, team2: t2 });
    }

    // Only show matches that have at least 1 team
    const visibleFirstRound = firstRound.filter(m => m.team1 || m.team2);
    if (visibleFirstRound.length === 0) return [];

    const allRounds: { name: string; matches: { team1: string | null; team2: string | null; visible: boolean }[] }[] = [];

    // Determine round names
    const getRoundName = (matchCount: number) => {
      if (matchCount === 1) return 'Chung kết';
      if (matchCount === 2) return 'Bán kết';
      if (matchCount === 4) return 'Tứ kết';
      return `Vòng 1/${matchCount * 2}`;
    };

    // First round
    allRounds.push({
      name: getRoundName(numFirstRoundMatches),
      matches: firstRound.map(m => ({
        team1: m.team1,
        team2: m.team2,
        visible: !!(m.team1 || m.team2),
      })),
    });

    // Build subsequent rounds
    let prevMatches = firstRound;
    while (prevMatches.length > 1) {
      const nextMatches: { team1: string | null; team2: string | null; visible: boolean }[] = [];
      for (let i = 0; i < prevMatches.length; i += 2) {
        const pair1 = prevMatches[i];
        const pair2 = prevMatches[i + 1];

        // A next-round slot is visible when BOTH source pairs have at least 2 teams each
        const pair1Complete = !!(pair1?.team1 && pair1?.team2);
        const pair2Complete = !!(pair2?.team1 && pair2?.team2);
        const isVisible = pair1Complete && pair2Complete;

        nextMatches.push({
          team1: null, // TBD
          team2: null,
          visible: isVisible,
        });
      }
      allRounds.push({
        name: getRoundName(nextMatches.length),
        matches: nextMatches,
      });
      prevMatches = nextMatches.map(m => ({ team1: m.team1, team2: m.team2 }));
    }

    return allRounds;
  }, [teams]);

  if (teams.length === 0) return null;

  // Calculate animation delay for each team slot based on their index
  const getTeamDelay = (roundIdx: number, matchIdx: number, isTeam2: boolean) => {
    if (roundIdx > 0) return roundIdx * 300 + 200; // Later rounds animate after first round
    const teamGlobalIdx = matchIdx * 2 + (isTeam2 ? 1 : 0);
    return teamGlobalIdx * 80; // Stagger first round teams
  };

  return (
    <div className="mt-6 pt-6 border-t border-white/5">
      <div className="flex items-center gap-2 mb-4">
        <span className="text-lg">🏆</span>
        <h4 className="text-sm font-semibold text-white">Sơ đồ thi đấu</h4>
        <span className="text-xs text-slate-500 ml-2">{teams.length} đội</span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="relative flex gap-0 min-w-max items-start">
          {rounds.map((round, rIdx) => {
            const hasVisibleMatch = round.matches.some(m => m.visible);
            if (!hasVisibleMatch) return null;

            return (
              <div key={rIdx} className="flex-shrink-0 px-3 flex flex-col" style={{ zIndex: 2 }}>
                {/* Round label */}
                <div
                  className="text-center text-xs font-medium text-violet-400 mb-3 h-4 transition-opacity duration-300"
                  style={{
                    opacity: hasVisibleMatch ? 1 : 0,
                    animation: `fadeSlideIn 0.4s ease-out ${rIdx * 300}ms both`,
                  }}
                >
                  {round.matches.length === 1 ? `🏆 ${round.name}` : round.name}
                </div>

                {/* Matches */}
                <div
                  className="flex flex-col justify-around flex-1"
                  style={{ gap: `${8 + (Math.pow(2, rIdx) - 1) * 48}px` }}
                >
                  {round.matches.map((match, mIdx) => {
                    if (!match.visible) {
                      // Invisible placeholder to maintain spacing
                      return <div key={mIdx} className="w-36 h-[52px] opacity-0" />;
                    }

                    const delay1 = getTeamDelay(rIdx, mIdx, false);
                    const delay2 = getTeamDelay(rIdx, mIdx, true);

                    return (
                      <div
                        key={mIdx}
                        className="w-36 rounded-lg overflow-hidden border border-white/5 bg-slate-900/60"
                        style={{
                          animation: `fadeSlideIn 0.4s ease-out ${Math.min(delay1, delay2)}ms both`,
                        }}
                      >
                        {/* Team 1 */}
                        {rIdx === 0 && match.team1 ? (
                          <div
                            className="px-3 py-1.5 text-xs text-slate-200 border-b border-white/5 truncate font-medium"
                            style={{
                              animation: `fadeSlideIn 0.3s ease-out ${delay1}ms both`,
                            }}
                          >
                            {match.team1}
                          </div>
                        ) : (
                          <div className="px-3 py-1.5 text-xs text-slate-600 border-b border-white/5 truncate italic">
                            {rIdx === 0 ? '...' : 'TBD'}
                          </div>
                        )}

                        {/* Team 2 */}
                        {rIdx === 0 && match.team2 ? (
                          <div
                            className="px-3 py-1.5 text-xs text-slate-200 truncate font-medium"
                            style={{
                              animation: `fadeSlideIn 0.3s ease-out ${delay2}ms both`,
                            }}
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

          {/* SVG Connectors */}
          <ConnectorLines rounds={rounds} />
        </div>
      </div>
    </div>
  );
}

// Connector lines between rounds
function ConnectorLines({ rounds }: { rounds: { name: string; matches: { team1: string | null; team2: string | null; visible: boolean }[] }[] }) {
  // We draw simple SVG connectors
  // This uses CSS-based approach since we can't easily measure DOM in SSR
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }}>
      {rounds.map((round, rIdx) => {
        if (rIdx === 0) return null;

        return round.matches.map((match, mIdx) => {
          if (!match.visible) return null;

          const prevRound = rounds[rIdx - 1];
          const src1 = prevRound?.matches[mIdx * 2];
          const src2 = prevRound?.matches[mIdx * 2 + 1];
          if (!src1?.visible || !src2?.visible) return null;

          // Calculate vertical positions based on match heights and gaps
          const matchHeight = 52; // h-[52px]
          const baseGap = 8;

          // For round rIdx-1
          const prevGap = baseGap + (Math.pow(2, rIdx - 1) - 1) * 48;
          const prevBlockHeight = matchHeight + prevGap;

          // For round rIdx
          const currGap = baseGap + (Math.pow(2, rIdx) - 1) * 48;
          const currBlockHeight = matchHeight + currGap;

          // Y centers of source matches (relative to their round column)
          const labelHeight = 28; // mb-3 + h-4
          const y1 = labelHeight + (mIdx * 2) * prevBlockHeight + matchHeight / 2;
          const y2 = labelHeight + (mIdx * 2 + 1) * prevBlockHeight + matchHeight / 2;
          const yDest = labelHeight + mIdx * currBlockHeight + matchHeight / 2;

          // X positions
          const colWidth = 168; // w-36 + px-3*2 = 144 + 24
          const x1 = (rIdx) * colWidth - 12; // right edge of prev round
          const x2 = (rIdx) * colWidth + 12; // left edge of curr round
          const xMid = (x1 + x2) / 2;

          const animDelay = rIdx * 300 + 100;

          return (
            <g
              key={`${rIdx}-${mIdx}`}
              className="transition-opacity duration-300"
              style={{
                animation: `fadeSlideIn 0.4s ease-out ${animDelay}ms both`,
              }}
            >
              {/* Horizontal from src1 */}
              <line x1={x1} y1={y1} x2={xMid} y2={y1} stroke="rgba(139,92,246,0.3)" strokeWidth="1.5" />
              {/* Horizontal from src2 */}
              <line x1={x1} y1={y2} x2={xMid} y2={y2} stroke="rgba(139,92,246,0.3)" strokeWidth="1.5" />
              {/* Vertical bar */}
              <line x1={xMid} y1={y1} x2={xMid} y2={y2} stroke="rgba(139,92,246,0.3)" strokeWidth="1.5" />
              {/* Horizontal to dest */}
              <line x1={xMid} y1={yDest} x2={x2} y2={yDest} stroke="rgba(139,92,246,0.3)" strokeWidth="1.5" />
            </g>
          );
        });
      })}
    </svg>
  );
}
