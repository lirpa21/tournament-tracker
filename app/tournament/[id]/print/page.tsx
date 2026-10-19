'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Printer, ArrowLeft, Loader2 } from 'lucide-react';
import { getTournament } from '@/lib/db';
import { TournamentFull, CategoryFull, GroupWithMatches, Match } from '@/types/tournament';

/**
 * Printable, black & white group-stage schedule (no standings, no knockout).
 * Shows a preview first; the user prints with the "In" button.
 */
export default function PrintSchedulePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [tournament, setTournament] = useState<TournamentFull | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    getTournament(id)
      .then((t) => (t ? setTournament(t) : setError('Không tìm thấy giải đấu')))
      .catch(() => setError('Không tải được giải đấu'));
  }, [id]);

  // Browser print header + "Save as PDF" filename use the page title
  useEffect(() => {
    if (tournament) document.title = `Lịch thi đấu - ${tournament.name}`;
  }, [tournament]);

  if (error) {
    return <div className="min-h-screen flex items-center justify-center bg-white text-black">{error}</div>;
  }
  if (!tournament) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-black gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Đang tải lịch thi đấu...
      </div>
    );
  }

  // Group stage only: skip categories without group matches (e.g. knockout-only)
  const groupCategories = tournament.categories.filter((c) => c.groups.some((g) => g.matches.length > 0));
  const multiCategory = groupCategories.length > 1;

  return (
    <div className="print-sheet min-h-screen bg-neutral-200 print:bg-white text-black">
      {/* Toolbar — screen only */}
      <div className="print:hidden sticky top-0 z-10 bg-white border-b border-neutral-300">
        <div className="max-w-[210mm] mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Link
            href={`/tournament/${id}`}
            className="flex items-center gap-1.5 text-sm text-neutral-700 hover:text-black"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại giải đấu
          </Link>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showResults}
                onChange={(e) => setShowResults(e.target.checked)}
                className="w-4 h-4 accent-black"
              />
              In kết quả đã có
            </label>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-black text-white text-sm font-medium hover:bg-neutral-800"
            >
              <Printer className="w-4 h-4" /> In
            </button>
          </div>
        </div>
      </div>

      {/* Paper */}
      <div className="max-w-[210mm] mx-auto my-6 print:my-0 bg-white shadow print:shadow-none px-[12mm] py-[12mm] print:p-0">
        {/* Wrapper table: browsers repeat <thead> on every printed page,
            so the title block appears at the top of each page */}
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <td className="p-0">
                <header className="text-center mb-6 pb-3 border-b-2 border-black">
                  <h1 className="text-2xl font-bold uppercase">{tournament.name}</h1>
                  <p className="text-base font-semibold mt-1">LỊCH THI ĐẤU</p>
                  {(tournament.start_date || tournament.location) && (
                    <p className="text-sm mt-1">
                      {tournament.start_date &&
                        `Ngày: ${new Date(tournament.start_date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`}
                      {tournament.start_date && tournament.location && '   •   '}
                      {tournament.location && `Địa điểm: ${tournament.location}`}
                    </p>
                  )}
                </header>
              </td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="p-0 align-top">
                {groupCategories.length === 0 && (
                  <p className="text-center text-sm italic py-8">Giải đấu này không có vòng bảng.</p>
                )}
                {groupCategories.map((cat, i) => (
                  <CategorySchedule
                    key={cat.id}
                    category={cat}
                    showTitle={multiCategory}
                    pageBreakBefore={i > 0}
                    showResults={showResults}
                  />
                ))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────

function CategorySchedule({
  category,
  showTitle,
  pageBreakBefore,
  showResults,
}: {
  category: CategoryFull;
  showTitle: boolean;
  pageBreakBefore: boolean;
  showResults: boolean;
}) {
  const overallNumbers = computeOverallNumbers(category.groups);

  return (
    <section className={pageBreakBefore ? 'break-before-page pt-2' : ''}>
      {showTitle && (
        <h2 className="text-lg font-bold uppercase mb-3 px-2 py-1 border-2 border-black text-center">
          {category.name}
        </h2>
      )}

      {/* Group stage / league only (knockout is intentionally not printed) */}
      {category.groups.map((g) => (
        <GroupSchedule key={g.id} group={g} overallNumbers={overallNumbers} showResults={showResults} />
      ))}
    </section>
  );
}

/** Split a group's matches by round ("Lượt"), in the same order as the on-screen GroupCard. */
function splitRounds(group: GroupWithMatches) {
  const rounds = new Map<number, Match[]>();
  const noRound: Match[] = [];
  group.matches.forEach((m) => {
    if (m.round_index != null) {
      if (!rounds.has(m.round_index)) rounds.set(m.round_index, []);
      rounds.get(m.round_index)!.push(m);
    } else {
      noRound.push(m);
    }
  });
  const sortedRounds = [...rounds.entries()].sort((a, b) => a[0] - b[0]);
  return { sortedRounds, noRound };
}

/**
 * Overall match number within a category, group by group:
 * Bảng A = 1…n (same as its own numbers), Bảng B continues from n+1, …
 * Within a group the order is the same as the per-group number.
 */
function computeOverallNumbers(groups: GroupWithMatches[]): Map<string, number> {
  const numbers = new Map<string, number>();
  let n = 0;
  for (const g of groups) {
    const { sortedRounds, noRound } = splitRounds(g);
    const ordered = sortedRounds.length > 0 ? sortedRounds.flatMap(([, ms]) => ms) : noRound;
    ordered.forEach((m) => numbers.set(m.id, ++n));
  }
  return numbers;
}

function GroupSchedule({
  group,
  overallNumbers,
  showResults,
}: {
  group: GroupWithMatches;
  overallNumbers: Map<string, number>;
  showResults: boolean;
}) {
  if (group.matches.length === 0) return null;

  const { sortedRounds, noRound } = splitRounds(group);
  const isOddTeams = group.teams.length % 2 !== 0;
  const toRow = (m: Match, groupNo: number): Row => ({ match: m, overallNo: overallNumbers.get(m.id), groupNo });

  // Per-group counter, same as the on-screen GroupCard
  let counter = 0;
  const sections: { title?: string; rows: Row[]; resting?: string[] }[] = [];
  if (sortedRounds.length > 0) {
    for (const [roundIdx, roundMatches] of sortedRounds) {
      const rows = roundMatches.map((m) => toRow(m, ++counter));
      let resting: string[] = [];
      if (isOddTeams) {
        const playing = new Set<string>();
        roundMatches.forEach((m) => {
          if (m.team1) playing.add(m.team1);
          if (m.team2) playing.add(m.team2);
        });
        resting = group.teams.filter((t) => !playing.has(t));
      }
      sections.push({ title: `Lượt ${roundIdx}`, rows, resting });
    }
  } else {
    sections.push({ rows: noRound.map((m, i) => toRow(m, i + 1)) });
  }

  return (
    <div className="mb-5 break-inside-avoid-page">
      <h3 className="text-base font-bold uppercase mb-1">
        {group.name}
        <span className="ml-2 text-sm font-normal normal-case">({group.teams.join(', ')})</span>
      </h3>
      <table className="w-full border-collapse text-sm">
        <TableHead />
        <tbody>
          {sections.map((s, si) => (
            <SectionRows key={si} title={s.title} rows={s.rows} resting={s.resting} showResults={showResults} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───────────────────────────────────────────────────────────

type Row = { match: Match; overallNo?: number; groupNo: number };

const cell = 'border border-black px-2 py-1.5';
const COLS = 5;

function TableHead() {
  return (
    <thead>
      <tr>
        <th className={`${cell} w-[70px] text-center`}>Trận tổng</th>
        <th className={`${cell} w-[70px] text-center`}>Trận bảng</th>
        <th className={`${cell} text-right`}>Đội</th>
        <th className={`${cell} w-[110px] text-center`}>Kết quả</th>
        <th className={`${cell} text-left`}>Đội</th>
      </tr>
    </thead>
  );
}

function SectionRows({
  title,
  rows,
  resting,
  showResults,
}: {
  title?: string;
  rows: Row[];
  resting?: string[];
  showResults: boolean;
}) {
  return (
    <>
      {title && (
        <tr>
          <td colSpan={COLS} className={`${cell} font-semibold bg-neutral-100 print:bg-transparent`}>
            {title}
          </td>
        </tr>
      )}
      {rows.map(({ match, overallNo, groupNo }) => (
        <tr key={match.id} className="break-inside-avoid">
          <td className={`${cell} text-center font-semibold`}>{overallNo ?? ''}</td>
          <td className={`${cell} text-center`}>{groupNo}</td>
          <td className={`${cell} text-right font-medium`}>{teamOrBlank(match.team1)}</td>
          <td className={`${cell} text-center font-semibold whitespace-nowrap`}>
            {(showResults && formatResult(match)) || '-'}
          </td>
          <td className={`${cell} text-left font-medium`}>{teamOrBlank(match.team2)}</td>
        </tr>
      ))}
      {resting && resting.length > 0 && (
        <tr>
          <td colSpan={COLS} className={`${cell} italic`}>Nghỉ: {resting.join(', ')}</td>
        </tr>
      )}
    </>
  );
}

// ───────────────────────────────────────────────────────────

/** Unknown team (not decided yet) → dotted line to write in by hand */
function teamOrBlank(team: string | null) {
  return team || '.......................';
}

/** Result text for a played match; empty for unplayed (space to write by hand) */
function formatResult(m: Match): string {
  if (!m.played) return '';
  const sets = Array.isArray(m.sets) ? m.sets.filter((s) => s[0] > 0 || s[1] > 0) : [];
  if (sets.length === 1) return `${sets[0][0]} - ${sets[0][1]}`;
  if (sets.length > 1) return `${m.score1 ?? 0} - ${m.score2 ?? 0} (${sets.map((s) => `${s[0]}-${s[1]}`).join(', ')})`;
  let text = `${m.score1 ?? 0} - ${m.score2 ?? 0}`;
  if (m.penalty1 != null && m.penalty2 != null) text += ` (pen ${m.penalty1}-${m.penalty2})`;
  return text;
}
