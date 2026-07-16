'use client';

import { RefObject } from 'react';
import GroupCard from '@/components/GroupCard';
import MobileGroupTabs from '@/components/MobileGroupTabs';
import ExportMenu from '@/components/ExportMenu';
import { CategoryFull, Match } from '@/types/tournament';

interface GroupStageTabProps {
  category: CategoryFull;
  tournamentName: string;
  canEdit: boolean;
  mobileGroupIdx: number;
  onMobileGroupSelect: (idx: number) => void;
  onMatchClick: (match: Match) => void;
  onTieResolved: () => void;
  contentRef: RefObject<HTMLDivElement | null>;
}

export default function GroupStageTab({
  category,
  tournamentName,
  canEdit,
  mobileGroupIdx,
  onMobileGroupSelect,
  onMatchClick,
  onTieResolved,
  contentRef,
}: GroupStageTabProps) {
  return (
    <>
      {category.format !== 'group_knockout' && (
        <div className="flex justify-end mb-4">
          <ExportMenu
            targetRef={contentRef}
            filename={`${tournamentName}-${category.name}-bảng-xếp-hạng`}
          />
        </div>
      )}

      <MobileGroupTabs
        groups={category.groups}
        activeIndex={mobileGroupIdx}
        onSelect={onMobileGroupSelect}
      />

      {/* Desktop: show all groups in masonry layout */}
      {(() => {
        const groups = category.groups;
        const numCols = groups.length >= 5 ? 3 :
          groups.length === 4 ? 2 :
          groups.length === 3 ? 3 :
          groups.length === 2 ? 2 : 1;
        const colsClass = numCols === 3 ? 'cols-3' : numCols === 2 ? 'cols-2' : '';
        // Reorder for CSS columns: columns flow top→bottom, so we
        // interleave by column to maintain horizontal reading order
        const rows = Math.ceil(groups.length / numCols);
        const reordered: typeof groups = [];
        for (let col = 0; col < numCols; col++) {
          for (let row = 0; row < rows; row++) {
            const idx = row * numCols + col;
            if (idx < groups.length) reordered.push(groups[idx]);
          }
        }
        return (
          <div ref={contentRef}
            className={`hidden lg:block group-grid ${colsClass}`}
          >
            {reordered.map(group => (
              <GroupCard
                key={group.id}
                group={group}
                sportType={category.sport_type}
                bestOf={category.best_of}
                onMatchClick={onMatchClick}
                isOwner={canEdit}
                onTieResolved={onTieResolved}
              />
            ))}
          </div>
        );
      })()}

      {/* Mobile: show only selected group */}
      <div className="lg:hidden" ref={category.groups.length <= 1 ? contentRef : undefined}>
        {category.groups.length <= 1 ? (
          category.groups.map(group => (
            <GroupCard
              key={group.id}
              group={group}
              sportType={category.sport_type}
              bestOf={category.best_of}
              onMatchClick={onMatchClick}
              isOwner={canEdit}
              onTieResolved={onTieResolved}
            />
          ))
        ) : (
          category.groups[mobileGroupIdx] && (
            <GroupCard
              key={category.groups[mobileGroupIdx].id}
              group={category.groups[mobileGroupIdx]}
              sportType={category.sport_type}
              bestOf={category.best_of}
              onMatchClick={onMatchClick}
              isOwner={canEdit}
              onTieResolved={onTieResolved}
            />
          )
        )}
      </div>
    </>
  );
}
