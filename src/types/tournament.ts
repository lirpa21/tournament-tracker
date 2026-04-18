export type SportType = 'football' | 'racket';
export type TournamentFormat = 'group_knockout' | 'knockout_only' | 'league_only';

export interface Tournament {
  id: string;
  name: string;
  num_groups: number;
  teams_per_group: number;
  has_third_place: boolean;
  champion: string | null;
  user_id: string | null;
  start_date: string | null;
  location: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  tournament_id: string;
  name: string;
  format: TournamentFormat;
  num_groups: number;
  teams_per_group: number;
  has_third_place: boolean;
  sport_type: SportType;
  best_of: number; // 1, 3, or 5
  knockout_best_of: Record<string, number> | null; // e.g. {"Tứ Kết":1,"Bán Kết":3,"Chung Kết":5}
  knockout_teams: number | null; // for 5/6/7 groups: how many teams advance (4, 8, 16)
  champion: string | null;
  sort_order: number;
  eliminated_third_group?: number | null;  // groupIdx of eliminated 3rd-place team (3-group tie)
}

export interface Group {
  id: string;
  tournament_id: string;
  category_id: string | null;
  name: string;
  teams: string[];
  sort_order: number;
  rank_override?: string[] | null;
}

export interface Match {
  id: string;
  tournament_id: string;
  category_id: string | null;
  group_id: string | null;
  type: 'group' | 'knockout' | 'thirdplace';
  round_index: number | null;
  match_index: number;
  round_name: string | null;
  team1: string | null;
  team2: string | null;
  score1: number | null;
  score2: number | null;
  penalty1: number | null;
  penalty2: number | null;
  sets: number[][] | null; // Racket: [[11,9],[8,11],[11,7]]
  best_of: number | null; // Per-match BO override (NULL = inherit from category)
  played: boolean;
  winner: string | null;
}

export interface Standings {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;  // Football: goals for / Racket: unused
  ga: number;  // Football: goals against / Racket: unused
  gd: number;  // Football: goal diff / Racket: set diff
  pts: number;
  // Racket-specific
  setsWon?: number;
  setsLost?: number;
  pointsWon?: number;
  pointsLost?: number;
  tiedRank?: boolean;
}

export interface GroupWithMatches extends Group {
  matches: Match[];
}

export interface CategoryFull extends Category {
  groups: GroupWithMatches[];
  knockoutMatches: Match[];
  thirdPlaceMatch: Match | null;
}

export interface TournamentFull extends Tournament {
  categories: CategoryFull[];
  // Legacy aliases — for single-category convenience
  groups: GroupWithMatches[];
  knockoutMatches: Match[];
  thirdPlaceMatch: Match | null;
}
