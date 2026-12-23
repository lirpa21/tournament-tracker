'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import SetupForm from '@/components/SetupForm';
import { createTournament } from '@/lib/db';
import { useAuth } from '@/components/AuthProvider';
import { signOut } from '@/lib/auth';
import { SportType, TournamentFormat } from '@/types/tournament';
import { authFetch } from '@/lib/authFetch';
import { X } from 'lucide-react';

export default function CreatePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [sessionError, setSessionError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/auth/login');
    }
  }, [user, authLoading, router]);

  const handleSubmit = async (data: {
    name: string;
    startDate: string;
    location: string;
    categories: {
      name: string;
      format: TournamentFormat;
      sportType: SportType;
      bestOf: number;
      knockoutBestOf: Record<string, number>;
      numGroups: number;
      teamsPerGroup: number;
      hasThirdPlace: boolean;
      teams: string[];
    }[];
  }) => {
    if (!user || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const id = await createTournament(data.name, data.categories, user.id, data.startDate, data.location);
      // Notify admin of new tournament (fire-and-forget)
      authFetch('/api/email/admin-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'new_tournament',
          email: user.email,
          tournamentName: data.name,
          tournamentId: id,
          categories: data.categories.map(c => c.name),
        }),
      }).catch(() => {});
      // Keep submitting=true until navigation completes so user can't click again during route transition
      router.push(`/tournament/${id}`);
    } catch (e) {
      submittingRef.current = false;
      setSubmitting(false);
      console.error('Error creating tournament:', e);
      const msg = e instanceof Error ? e.message : 'Unknown error';
      if (msg.includes('row-level security') || msg.includes('security policy')) {
        setSessionError(true);
      } else {
        // Show actual error for debugging (not session error)
        alert(`Lỗi tạo giải đấu: ${msg}`);
      }
    }
  };

  const handleReLogin = async () => {
    await signOut();
    router.push('/auth/login');
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/auth/login');
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Đang tải...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Header
        tournamentName={undefined}
        onReset={() => router.push('/dashboard')}
        showReset={true}
        userEmail={user?.email}
        onSignOut={handleSignOut}
      />
      <SetupForm onSubmit={handleSubmit} submitting={submitting} />

      {/* Session expired modal */}
      {sessionError && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setSessionError(false)}
        >
          <div
            className="bg-slate-800 border border-white/10 rounded-2xl w-full max-w-md mx-4 shadow-2xl shadow-black/40 animate-scaleIn"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
              <h3 className="text-white font-semibold">⚠️ Phiên đăng nhập hết hạn</h3>
              <button onClick={() => setSessionError(false)} className="text-slate-400 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-6">
              <p className="text-slate-300 text-center text-[0.95rem]">
                Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.
              </p>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-white/5 justify-end">
              <button
                onClick={() => setSessionError(false)}
                className="px-5 py-2.5 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 transition-all text-sm font-medium"
              >
                Đóng
              </button>
              <button
                onClick={handleReLogin}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-violet-600 text-white font-medium text-sm hover:from-violet-600 hover:to-violet-700 transition-all shadow-lg shadow-violet-500/20"
              >
                Đăng nhập lại
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
