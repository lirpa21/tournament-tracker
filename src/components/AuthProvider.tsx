'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/authFetch';

interface AuthContextType {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({ user: null, loading: true });

/**
 * Notify admin about a brand-new Google account.
 * Email/OTP signups are notified by OTPFlow, so only OAuth (google) users are handled here.
 * A localStorage flag prevents duplicate sends across reloads/tabs on the same device.
 */
function notifyIfNewGoogleUser(user: User) {
  if (user.app_metadata?.provider !== 'google' || !user.created_at) return;
  const isNew = Date.now() - new Date(user.created_at).getTime() < 5 * 60_000; // 5 minutes
  if (!isNew) return;

  const key = `admin-notified-${user.id}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    // localStorage unavailable — still send once for this session
  }

  authFetch('/api/email/admin-notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'new_user' }),
  }).catch(() => {}); // fire-and-forget
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // Listen for changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
      if (event === 'SIGNED_IN' && session?.user) {
        const signedInUser = session.user;
        // Defer: calling Supabase auth methods inside this callback can deadlock
        setTimeout(() => notifyIfNewGoogleUser(signedInUser), 0);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
