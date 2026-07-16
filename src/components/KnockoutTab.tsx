'use client';

import { calcStandingsBySport } from '@/lib/tournament-logic';
import { resetThirdPlaceDecision, checkAndGenerateKnockout } from '@/lib/db';
import KnockoutBracket from '@/components/KnockoutBracket';
import ThirdPlaceTieResolver from '@/components/ThirdPlaceTieResolver';
import ManualKnockoutSetup from '@/components/ManualKnockoutSetup';
import { CategoryFull, Match } from '@/types/tournament';
import { PreviewBracket } from '@/hooks/useTournamentPage';

interface KnockoutTabProps {
  category: CategoryFull;
  tournamentId: string;
  hasKnockout: boolean;
  previewBracket: PreviewBracket | null;
  progress: { played: number; total: number; percent: number };
  isOwner: boolean;
  canEdit: boolean;
  onMatchClick: (match: Match) => void;
  onReload: () => void;
}

export default function KnockoutTab({
  category,
  tournamentId,
  hasKnockout,
  previewBracket,
  progress,
  isOwner,
  canEdit,
  onMatchClick,
  onReload,
}: KnockoutTabProps) {
  if (hasKnockout) {
    // Enrich real knockout matches with group origin labels
    let enrichedMatches = category.knockoutMatches;

    if (category.format === 'group_knockout' && category.groups.length > 0) {
      const teamOrigin = new Map<string, string>();
      category.groups.forEach(group => {
        const label = group.name.replace('Bảng ', '');
        const allPlayed = group.matches.length > 0 && group.matches.every(m => m.played);
        if (allPlayed && group.teams.length >= 2) {
          const standings = calcStandingsBySport(group.teams, group.matches, category.sport_type);
          const top2Tied = standings[0]?.tiedRank || standings[1]?.tiedRank;
          const rankNames = ['Nhất', 'Nhì', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám'];

          if (top2Tied && group.rank_override?.length) {
            group.rank_override.forEach((team, i) => {
              teamOrigin.set(team, `${rankNames[i] || `#${i + 1}`} bảng ${label}`);
            });
            standings.forEach((s, i) => {
              if (!group.rank_override!.includes(s.team) && !teamOrigin.has(s.team)) {
                teamOrigin.set(s.team, `${rankNames[i] || `#${i + 1}`} bảng ${label}`);
              }
            });
          } else {
            standings.forEach((s, i) => {
              teamOrigin.set(s.team, `${rankNames[i] || `#${i + 1}`} bảng ${label}`);
            });
          }
        }
      });

      if (teamOrigin.size > 0) {
        enrichedMatches = category.knockoutMatches.map(m => {
          if (m.round_index !== 0) return m;
          const t1Label = m.team1 ? teamOrigin.get(m.team1) : null;
          const t2Label = m.team2 ? teamOrigin.get(m.team2) : null;
          if (!t1Label && !t2Label) return m;
          return {
            ...m,
            team1: t1Label ? `${m.team1}§${t1Label}` : m.team1,
            team2: t2Label ? `${m.team2}§${t2Label}` : m.team2,
          };
        });
      }
    }

    return (
      <div>
        <KnockoutBracket
          matches={enrichedMatches}
          thirdPlaceMatch={category.thirdPlaceMatch}
          onMatchClick={(m) => {
            // Strip § labels before opening modal
            const clean = {
              ...m,
              team1: m.team1?.split('§')[0] || m.team1,
              team2: m.team2?.split('§')[0] || m.team2,
            };
            onMatchClick(clean);
          }}
          hasThirdPlace={category.has_third_place}
          bestOf={category.best_of}
        />
        {/* Reset 3rd-place decision button */}
        {isOwner && category.groups.length === 3
          && category.eliminated_third_group !== null
          && category.eliminated_third_group !== undefined
          && !category.knockoutMatches.some(m => m.played)
          && (
          <div className="mt-4">
            <button
              onClick={async () => {
                if (!confirm('Xoá vòng loại trực tiếp và chọn lại đội hạng 3?')) return;
                await resetThirdPlaceDecision(category.id, tournamentId);
                await onReload();
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 transition-all"
            >
              🔄 Chọn lại đội hạng 3
            </button>
          </div>
        )}
        {/* For 5/6/7 groups: show ManualKnockoutSetup below bracket */}
        {[5, 6, 7].includes(category.groups.length) && canEdit && (
          <ManualKnockoutSetup
            category={category}
            tournamentId={tournamentId}
            onGenerated={onReload}
            canEdit={canEdit}
          />
        )}
      </div>
    );
  }

  // No real knockout yet
  if (category.format === 'knockout_only') return null;

  // 5/6/7 groups: manual setup
  if ([5, 6, 7].includes(category.groups.length)) {
    if (canEdit) {
      return (
        <ManualKnockoutSetup
          category={category}
          tournamentId={tournamentId}
          onGenerated={onReload}
          canEdit={canEdit}
        />
      );
    }
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 bg-gradient-to-br from-amber-400/20 to-orange-500/20 rounded-2xl flex items-center justify-center mb-4">
          <span className="text-3xl">⏳</span>
        </div>
        <h3 className="text-white font-semibold text-lg mb-2">Đang chờ thiết lập vòng loại</h3>
        <p className="text-sm text-slate-400 max-w-md mb-4">
          Chủ giải đang thiết lập các cặp đấu vòng loại trực tiếp. Sơ đồ sẽ hiển thị khi có cặp đấu được xác nhận.
        </p>
        <div className="flex flex-wrap gap-2 justify-center">
          {category.groups.map(g => {
            const done = g.matches.filter(m => m.type === 'group').length > 0 
              && g.matches.filter(m => m.type === 'group').every(m => m.played);
            return (
              <span key={g.id} className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                done ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-700/50 text-slate-500'
              }`}>
                {done ? '✅' : '⏳'} {g.name}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  // Preview bracket
  if (previewBracket) {
    return (
      <div>
        {progress.percent < 100 && (
          <div className="flex items-center gap-3 mb-6 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <span className="text-amber-400 text-lg">⏳</span>
            <div className="flex-1">
              <p className="text-sm text-amber-300 font-medium">Đang thi đấu vòng bảng</p>
              <p className="text-xs text-slate-400 mt-0.5">{progress.played}/{progress.total} trận ({progress.percent}%) — Sơ đồ sẽ tự động cập nhật khi vòng bảng hoàn thành</p>
            </div>
            <div className="w-24 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}
        {/* 3rd-place tie resolver */}
        {previewBracket.thirdPlaceTie && (
          <div className="mb-6">
            <ThirdPlaceTieResolver
              categoryId={category.id}
              candidates={previewBracket.thirdPlaceTie.candidates}
              eliminatedGroupIdx={category.eliminated_third_group ?? null}
              isOwner={isOwner}
              sportType={category.sport_type}
              onResolved={async () => {
                await checkAndGenerateKnockout(tournamentId, category.id);
                await onReload();
              }}
            />
          </div>
        )}
        {previewBracket.matches.length > 0 && (
          <KnockoutBracket
            matches={previewBracket.matches}
            thirdPlaceMatch={previewBracket.thirdPlaceMatch}
            onMatchClick={() => {}}
            hasThirdPlace={category.has_third_place}
            bestOf={category.best_of}
          />
        )}
      </div>
    );
  }

  return null;
}
