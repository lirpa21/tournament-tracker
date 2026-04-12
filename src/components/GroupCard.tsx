'use client';

import { GroupWithMatches, Match, SportType } from '@/types/tournament';
import { parseSets, calcStandingsBySport } from '@/lib/tournament-logic';
import StandingsTable from './StandingsTable';
import TieResolver from './TieResolver';

interface GroupCardProps {
  group: GroupWithMatches;
  sportType?: SportType;
  bestOf?: number;
  onMatchClick: (match: Match) => void;
  isOwner?: boolean;
  onTieResolved?: () => void;
}

export default function GroupCard({ group, sportType = 'football', bestOf = 3, onMatchClick, isOwner = false, onTieResolved }: GroupCardProps) {
  const totalMatches = group.matches.length;
  const playedMatches = group.matches.filter(m => m.played).length;
  const isComplete = playedMatches === totalMatches;
  const isRacket = sportType === 'racket';

  const getMatchScore = (match: Match): string => {
    if (!match.played) return 'vs';
    if (isRacket) {
      const setsData = parseSets(match.sets);
      if (setsData) {
        // best_of=1: show set points directly (e.g. 21-15)
        if (bestOf === 1 && setsData.length >= 1) {
          return `${setsData[0][0]} - ${setsData[0][1]}`;
        }
        let s1 = 0, s2 = 0;
        setsData.forEach((set: number[]) => {
          if (set[0] > set[1]) s1++;
          else if (set[1] > set[0]) s2++;
        });
        return `${s1} - ${s2}`;
      }
    }
    return `${match.score1} - ${match.score2}`;
  };

  const getMatchSets = (match: Match): number[][] | null => {
    if (!match.played || !isRacket) return null;
    // best_of=1: set points already shown as main score, no need to repeat
    if (bestOf === 1) return null;
    const setsData = parseSets(match.sets);
    if (!setsData || setsData.length === 0) return null;
    return setsData.filter((s: number[]) => s[0] > 0 || s[1] > 0);
  };

  return (
    <div className="max-w-[500px] w-full bg-slate-800/40 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-sm hover:border-white/10 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 flex items-center justify-center text-xs font-bold text-violet-300">
            {group.name.replace('Bảng ', '')}
          </span>
          <h3 className="text-white font-semibold">{group.name}</h3>
        </div>
        <span className={`px-3 py-1 text-xs font-semibold rounded-full ${
          isComplete
            ? 'bg-emerald-500/15 text-emerald-400'
            : 'bg-amber-500/15 text-amber-400'
        }`}>
          {isComplete ? '✓ Hoàn thành' : `${playedMatches}/${totalMatches} trận`}
        </span>
      </div>

      {/* Standings Table */}
      <StandingsTable teams={group.teams} matches={group.matches} sportType={sportType} bestOf={bestOf} isComplete={isComplete} />

      {/* Tie Resolver — show when group is complete and has ties in top 2 */}
      {(() => {
        if (!isComplete) return null;
        const standings = calcStandingsBySport(group.teams, group.matches, sportType);
        // Find tied teams in qualifying positions (top 2)
        const tiedTeams = standings.filter(s => s.tiedRank).map(s => s.team);
        if (tiedTeams.length < 2) return null;
        return (
          <div className="px-5 pb-2">
            <TieResolver
              groupId={group.id}
              groupName={group.name}
              tiedTeams={tiedTeams}
              existingOverride={group.rank_override}
              onResolved={onTieResolved || (() => {})}
              isOwner={isOwner}
            />
          </div>
        );
      })()}

      {/* Match List */}
      <div className="px-5 py-4 border-t-2 border-violet-500/40">
        <h4 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-3">Lịch thi đấu</h4>
        <div className="space-y-4">
          {(() => {
            // Group matches by round
            const rounds = new Map<number, typeof group.matches>();
            const noRound: typeof group.matches = [];
            group.matches.forEach(m => {
              if (m.round_index != null) {
                if (!rounds.has(m.round_index)) rounds.set(m.round_index, []);
                rounds.get(m.round_index)!.push(m);
              } else {
                noRound.push(m);
              }
            });

            const sortedRounds = [...rounds.entries()].sort((a, b) => a[0] - b[0]);
            const hasRounds = sortedRounds.length > 0;

            // Group letter from group name (e.g. "A", "B")
            const groupLetter = group.name?.replace(/^Bảng\s*/i, '').trim() || '?';

            const renderMatch = (match: Match, label?: string) => {
              const isWinner1 = match.played && match.winner === match.team1;
              const isWinner2 = match.played && match.winner === match.team2;
              const isDraw = match.played && !isWinner1 && !isWinner2;
              const matchSets = getMatchSets(match);

              // For BO1 racket, show point scores from the single set instead of 1-0
              const setsData = isRacket && bestOf === 1 && match.played ? parseSets(match.sets) : null;
              const displayScore1 = setsData && setsData.length >= 1 ? setsData[0][0] : match.score1;
              const displayScore2 = setsData && setsData.length >= 1 ? setsData[0][1] : match.score2;

              return (
                <div key={match.id} className="flex items-center gap-2">
                  {/* Label */}
                  {label && (
                    <div className="flex-shrink-0 w-16">
                      <span className="text-sm text-slate-400 font-mono whitespace-nowrap">
                        {label}
                      </span>
                    </div>
                  )}
                  {/* Match card */}
                  <div
                    className="flex-1 flex flex-col rounded-xl bg-slate-900/30 border border-white/15 hover:bg-slate-900/50 hover:border-white/25 cursor-pointer transition-all group overflow-hidden"
                    onClick={() => onMatchClick(match)}
                  >
                    {/* Team 1 row */}
                    <div className={`flex items-center justify-between px-3 py-2 border-b border-white/5 gap-2 ${isWinner1 ? 'bg-amber-500/5' : ''}`}>
                      <span className={`text-sm ${isWinner1 ? 'text-amber-400 font-semibold' : isDraw ? 'text-white' : match.played ? 'text-slate-500' : 'text-white'}`}>
                        {match.team1}
                      </span>
                      <span className={`text-sm font-bold min-w-[1.25rem] text-right flex-shrink-0 ${
                        match.played
                          ? (isWinner1 ? 'text-amber-400' : 'text-slate-400')
                          : 'text-slate-500'
                      }`}>
                        {match.played ? displayScore1 : '-'}
                      </span>
                    </div>
                    {/* Team 2 row */}
                    <div className={`flex items-center justify-between px-3 py-2 gap-2 ${isWinner2 ? 'bg-amber-500/5' : ''}`}>
                      <span className={`text-sm ${isWinner2 ? 'text-amber-400 font-semibold' : isDraw ? 'text-white' : match.played ? 'text-slate-500' : 'text-white'}`}>
                        {match.team2}
                      </span>
                      <span className={`text-sm font-bold min-w-[1.25rem] text-right flex-shrink-0 ${
                        match.played
                          ? (isWinner2 ? 'text-amber-400' : 'text-slate-400')
                          : 'text-slate-500'
                      }`}>
                        {match.played ? displayScore2 : '-'}
                      </span>
                    </div>
                    {/* Set details (racket) */}
                    {matchSets && matchSets.length > 0 && (
                      <div className="px-3 py-1.5 border-t border-white/5 flex items-center justify-center gap-2">
                        {matchSets.map((s: number[], i: number) => (
                          <span key={i} className="text-xs">
                            <span className={s[0] > s[1] ? 'text-amber-400 font-medium' : 'text-slate-500'}>{s[0]}</span>
                            <span className="text-slate-600">-</span>
                            <span className={s[1] > s[0] ? 'text-amber-400 font-medium' : 'text-slate-500'}>{s[1]}</span>
                            {i < matchSets.length - 1 && <span className="text-slate-700 ml-1">,</span>}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            if (hasRounds) {
              let matchCounter = 0;
              const isOddTeams = group.teams.length % 2 !== 0;
              return sortedRounds.map(([roundIdx, roundMatches]) => {
                // Find resting team(s) for odd-team groups
                let restingTeams: string[] = [];
                if (isOddTeams) {
                  const playingTeams = new Set<string>();
                  roundMatches.forEach(m => {
                    if (m.team1) playingTeams.add(m.team1);
                    if (m.team2) playingTeams.add(m.team2);
                  });
                  restingTeams = group.teams.filter(t => !playingTeams.has(t));
                }

                return (
                  <div key={roundIdx}>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs font-semibold text-violet-400 uppercase tracking-wider">
                        Lượt {roundIdx}
                      </span>
                      <div className="flex-1 h-px bg-white/5" />
                    </div>
                    <div className="space-y-2">
                      {roundMatches.map((m, mIdx) => {
                        matchCounter++;
                        const label = `Trận ${matchCounter}`;
                        return renderMatch(m, label);
                      })}
                    </div>
                    {/* Resting team */}
                    {restingTeams.length > 0 && (
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex-shrink-0 w-16" />
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-slate-500">🛋️ Nghỉ:</span>
                          <span className="text-xs text-slate-400 font-medium">{restingTeams.join(', ')}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              });
            }

            // Fallback: no round info (legacy data)
            return noRound.map((m, i) => renderMatch(m, `Trận ${i + 1}`));
          })()}
        </div>
      </div>
    </div>
  );
}
