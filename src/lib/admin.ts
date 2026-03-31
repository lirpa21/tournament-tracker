import { supabase } from './supabase';

// Types
export interface AdminStats {
  total_users: number;
  total_tournaments: number;
  active_tournaments: number;
  completed_tournaments: number;
  total_matches: number;
  played_matches: number;
  recent_signups_7d: number;
  recent_tournaments_7d: number;
}

export interface AdminUser {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  tournament_count: number;
  is_admin: boolean;
}

export interface AdminTournament {
  id: string;
  name: string;
  num_groups: number;
  teams_per_group: number;
  champion: string | null;
  created_at: string;
  user_id: string;
  owner_email: string;
  match_count: number;
  played_count: number;
}

/**
 * Check if user is admin
 */
export async function checkIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_admin', { check_user_id: userId });
  if (error) return false;
  return data === true;
}

/**
 * Get admin dashboard stats
 */
export async function getAdminStats(): Promise<AdminStats> {
  const { data, error } = await supabase.rpc('admin_get_stats');
  if (error) throw new Error(error.message);
  return data as AdminStats;
}

/**
 * Get users list
 */
export async function getAdminUsers(
  search: string = '',
  page: number = 1,
  pageSize: number = 20
): Promise<{ users: AdminUser[]; total: number }> {
  const { data, error } = await supabase.rpc('admin_get_users', {
    search_query: search,
    page_num: page,
    page_size: pageSize,
  });
  if (error) throw new Error(error.message);
  return data as { users: AdminUser[]; total: number };
}

/**
 * Get all tournaments
 */
export async function getAdminTournaments(
  search: string = '',
  page: number = 1,
  pageSize: number = 20
): Promise<{ tournaments: AdminTournament[]; total: number }> {
  const { data, error } = await supabase.rpc('admin_get_tournaments', {
    search_query: search,
    page_num: page,
    page_size: pageSize,
  });
  if (error) throw new Error(error.message);
  return data as { tournaments: AdminTournament[]; total: number };
}

/**
 * Admin delete tournament
 */
export async function adminDeleteTournament(tournamentId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_tournament', { tournament_id: tournamentId });
  if (error) throw new Error(error.message);
}

/**
 * Ban or unban a user
 */
export async function adminBanUser(userId: string, ban: boolean = true): Promise<void> {
  const { error } = await supabase.rpc('admin_ban_user', {
    target_user_id: userId,
    ban,
  });
  if (error) throw new Error(error.message);
}

/**
 * Delete a user and all their data
 */
export async function adminDeleteUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_user', { target_user_id: userId });
  if (error) throw new Error(error.message);
}

/**
 * Promote user to admin
 */
export async function adminPromoteUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_promote_user', { target_user_id: userId });
  if (error) throw new Error(error.message);
}

/**
 * Demote user from admin
 */
export async function adminDemoteUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_demote_user', { target_user_id: userId });
  if (error) throw new Error(error.message);
}
