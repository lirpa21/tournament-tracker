'use client';

import { useRef, useState, useEffect } from 'react';

interface MobileGroupTabsProps {
  groups: { id: string; name: string }[];
  activeIndex: number;
  onSelect: (idx: number) => void;
}

export default function MobileGroupTabs({ groups, activeIndex, onSelect }: MobileGroupTabsProps) {
  if (groups.length <= 1) return null;

  const sentinelRef = useRef<HTMLDivElement>(null);
  const [isFixed, setIsFixed] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsFixed(!entry.isIntersecting),
      { threshold: 0, rootMargin: '-56px 0px 0px 0px' } // 56px = header height (h-14)
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  const tabContent = (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
      {groups.map((group, idx) => {
        const label = group.name.replace('Bảng ', '');
        const isActive = activeIndex === idx;
        return (
          <button
            key={group.id}
            onClick={() => onSelect(idx)}
            className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              isActive
                ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40 shadow-lg shadow-violet-500/10'
                : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-slate-300'
            }`}
          >
            Bảng {label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="lg:hidden">
      {/* Sentinel: detects when tabs scroll out of view */}
      <div ref={sentinelRef} className="h-0" />

      {/* Normal flow tabs */}
      {!isFixed && (
        <div className="mb-4 -mt-2 py-3">
          {tabContent}
        </div>
      )}

      {/* Fixed tabs when scrolled past */}
      {isFixed && (
        <>
          {/* Spacer to prevent content jump */}
          <div style={{ height: '52px' }} />
          <div
            style={{
              position: 'fixed',
              top: '3.5rem',
              left: 0,
              right: 0,
              zIndex: 40,
              background: '#0a0e1a',
              borderBottom: '1px solid rgba(255,255,255,0.05)',
            }}
            className="px-6 py-2"
          >
            {tabContent}
          </div>
        </>
      )}
    </div>
  );
}
