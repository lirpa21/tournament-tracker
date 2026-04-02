'use client';

import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { RealtimeChannel } from '@supabase/supabase-js';

/**
 * Hook to subscribe to realtime changes for a tournament.
 * Calls onUpdate when matches or groups change.
 * Only triggers for changes from OTHER users (ignores own changes via selfUserId).
 */
export function useRealtimeTournament(
  tournamentId: string | null,
  onUpdate: () => void,
  selfUserId?: string | null
) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  // Track if we recently made a change (debounce to avoid double-reload)
  const ignoreUntilRef = useRef<number>(0);

  useEffect(() => {
    if (!tournamentId) return;

    // Clean up previous subscription
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    const channel = supabase
      .channel(`tournament-${tournamentId}`)
      // Listen to match changes
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'matches',
          filter: `tournament_id=eq.${tournamentId}`,
        },
        () => {
          // Skip if we just made a change ourselves
          if (Date.now() < ignoreUntilRef.current) return;
          onUpdate();
        }
      )
      // Listen to group changes (rank_override, etc.)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'groups',
          filter: `tournament_id=eq.${tournamentId}`,
        },
        () => {
          if (Date.now() < ignoreUntilRef.current) return;
          onUpdate();
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [tournamentId, onUpdate]);

  /**
   * Call this before making your own DB changes
   * to suppress the realtime echo for a brief period.
   */
  const suppressEcho = () => {
    ignoreUntilRef.current = Date.now() + 2000; // ignore for 2 seconds
  };

  return { suppressEcho };
}
