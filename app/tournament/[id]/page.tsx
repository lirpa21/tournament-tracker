'use client';

import { LayoutGrid, Trophy, Users } from 'lucide-react';
import Header from '@/components/Header';
import TournamentHeader from '@/components/TournamentHeader';
import GroupStageTab from '@/components/GroupStageTab';
import KnockoutTab from '@/components/KnockoutTab';
import TeamSetup from '@/components/TeamSetup';
import MatchModal from '@/components/MatchModal';
import ChampionModal from '@/components/ChampionModal';
import TournamentSettingsModal from '@/components/TournamentSettingsModal';
import ExportMenu from '@/components/ExportMenu';
import { resetKnockoutMatch } from '@/lib/db';
import { useTournamentPage } from '@/hooks/useTournamentPage';

export default function TournamentPage() {
  const ctx = useTournamentPage();

  if (ctx.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Đang tải giải đấu...</p>
        </div>
      </div>
    );
  }

  if (!ctx.tournament || !ctx.activeCategory) return null;

  const { tournament, activeCategory, activeTab, setActiveTab } = ctx;

  return (
    <>
      <Header
        onReset={() => {}}
        showReset={false}
        userEmail={ctx.user?.email}
        onSignOut={ctx.user ? ctx.handleSignOut : undefined}
        isAdmin={ctx.isAdminUser}
      />

      <main className="max-w-[1500px] mx-auto px-6 py-6">
        <TournamentHeader
          tournament={tournament}
          isOwner={ctx.isOwner}
          isCollaborator={ctx.isCollaborator}
          shareStatus={ctx.shareStatus}
          onShare={ctx.handleShare}
          onSettingsOpen={() => ctx.setSettingsOpen(true)}
        />

        {/* Category Selector — only show if multiple categories */}
        {ctx.hasMultipleCategories && (
          <div className="flex gap-2 mb-1 overflow-x-auto pb-2">
            {tournament.categories.map((cat, idx) => (
              <button
                key={cat.id}
                onClick={() => { ctx.setActiveCategoryIdx(idx); setActiveTab('groups'); ctx.setMobileGroupIdx(0); }}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  ctx.activeCategoryIdx === idx
                    ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30 shadow-lg shadow-violet-500/10'
                    : 'bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-white/5 hover:text-slate-300'
                }`}
              >
                {cat.champion && <span>🏆</span>}
                {cat.name}
                {cat.champion && (
                  <span className="text-xs text-amber-400 font-normal ml-1">• {cat.champion}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Check if teams need to be set up */}
        {(() => {
          const needsSetup = activeCategory.format === 'knockout_only'
            ? activeCategory.knockoutMatches.length === 0
            : activeCategory.groups.every(g => g.matches.length === 0);

          if (needsSetup) {
            return (
              <TeamSetup
                category={activeCategory}
                tournamentId={ctx.tournamentId}
                isOwner={ctx.isOwner}
                onStarted={ctx.loadTournament}
              />
            );
          }

          return (
            <>
              {/* Tab Navigation — group_knockout format only */}
              {activeCategory.format === 'group_knockout' && (
                <nav className="flex items-center gap-1 mb-6 border-b border-white/5 pb-px">
                  <button
                    onClick={() => setActiveTab('groups')}
                    className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                      activeTab === 'groups'
                        ? 'border-violet-500 text-violet-400'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    Vòng Bảng
                  </button>
                  <button
                    onClick={() => setActiveTab('knockout')}
                    className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                      activeTab === 'knockout'
                        ? 'border-violet-500 text-violet-400'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Trophy className="w-4 h-4" />
                    Vòng Loại Trực Tiếp
                  </button>
                  {ctx.canEdit && (
                    <button
                      onClick={() => setActiveTab('setup')}
                      className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${
                        activeTab === 'setup'
                          ? 'border-violet-500 text-violet-400'
                          : 'border-transparent text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      Thiết lập
                    </button>
                  )}
                  {/* Export button — right aligned */}
                  {activeTab !== 'setup' && (
                    <div className="flex-1 flex justify-end border-b-2 border-transparent -mb-px py-1">
                      <ExportMenu
                        targetRef={ctx.contentRef}
                        filename={`${tournament.name}-${activeCategory.name}-${activeTab === 'groups' ? 'vòng-bảng' : 'knockout'}`}
                      />
                    </div>
                  )}
                </nav>
              )}

              {/* Groups Tab */}
              {(activeTab === 'groups' || activeCategory.format === 'league_only') && activeCategory.format !== 'knockout_only' && (
                <GroupStageTab
                  category={activeCategory}
                  tournamentName={tournament.name}
                  canEdit={ctx.canEdit}
                  mobileGroupIdx={ctx.mobileGroupIdx}
                  onMobileGroupSelect={ctx.setMobileGroupIdx}
                  onMatchClick={ctx.handleMatchClick}
                  onTieResolved={ctx.loadTournament}
                  contentRef={ctx.contentRef}
                />
              )}

              {/* Knockout Tab */}
              {(activeTab === 'knockout' || activeCategory.format === 'knockout_only') && activeCategory.format !== 'league_only' && (
                <div ref={ctx.contentRef}>
                  <KnockoutTab
                    category={activeCategory}
                    tournamentId={ctx.tournamentId}
                    hasKnockout={ctx.hasKnockout}
                    previewBracket={ctx.previewBracket}
                    progress={ctx.progress}
                    isOwner={ctx.isOwner}
                    canEdit={ctx.canEdit}
                    onMatchClick={ctx.handleMatchClick}
                    onReload={ctx.loadTournament}
                  />
                </div>
              )}

              {/* Setup Tab */}
              {activeTab === 'setup' && (
                <div className="space-y-6">
                  <TeamSetup
                    category={activeCategory}
                    tournamentId={ctx.tournamentId}
                    isOwner={ctx.isOwner}
                    onStarted={ctx.loadTournament}
                  />
                </div>
              )}
            </>
          );
        })()}
      </main>

      {/* Settings Modal */}
      <TournamentSettingsModal
        isOpen={ctx.settingsOpen}
        onClose={() => ctx.setSettingsOpen(false)}
        tournamentId={ctx.tournamentId}
        isOwner={ctx.isOwner}
        currentName={tournament.name}
        currentDate={tournament.start_date}
        currentLocation={tournament.location}
        onSaved={ctx.loadTournament}
      />

      {/* Match Modal — for owners & collaborators */}
      {ctx.canEdit && (
        <MatchModal
          key={ctx.selectedMatch?.id}
          isOpen={ctx.matchModalOpen}
          match={ctx.selectedMatch}
          showPenalty={ctx.selectedMatch?.type !== 'group'}
          sportType={activeCategory?.sport_type}
          bestOf={ctx.selectedMatch?.best_of ?? activeCategory?.best_of}
          onSave={ctx.handleSaveMatch}
          onClose={() => {
            ctx.setMatchModalOpen(false);
            ctx.setSelectedMatch(null);
          }}
          onResetKnockout={ctx.selectedMatch?.played && (ctx.selectedMatch?.type === 'knockout' || ctx.selectedMatch?.type === 'thirdplace') ? async () => {
            if (!ctx.selectedMatch || !activeCategory) return;
            try {
              await resetKnockoutMatch(ctx.selectedMatch.id, activeCategory.id, ctx.tournamentId);
              ctx.setMatchModalOpen(false);
              ctx.setSelectedMatch(null);
              await ctx.loadTournament();
            } catch (e) {
              console.error('Error resetting knockout match:', e);
              alert('Lỗi khi huỷ kết quả trận đấu');
            }
          } : undefined}
        />
      )}

      <ChampionModal
        isOpen={ctx.championOpen}
        champion={activeCategory.champion || ''}
        onClose={() => ctx.setChampionOpen(false)}
      />

      {/* Lock notification modal */}
      {ctx.lockMessage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => ctx.setLockMessage(null)}
        >
          <div
            className="bg-slate-800 border border-white/10 rounded-2xl w-full max-w-md mx-4 shadow-2xl shadow-black/40 animate-scaleIn"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
              <h3 className="text-white font-semibold">🔒 Bảng đấu đã khóa</h3>
            </div>
            <div className="px-6 py-6">
              <p className="text-slate-300 text-[0.95rem] whitespace-pre-line">{ctx.lockMessage}</p>
            </div>
            <div className="flex px-6 py-4 border-t border-white/5 justify-end">
              <button
                onClick={() => ctx.setLockMessage(null)}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-medium text-sm hover:from-violet-600 hover:to-fuchsia-600 transition-all"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
