'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import SetupForm from '@/components/SetupForm';
import { createTournament } from '@/lib/db';
import { useAuth } from '@/components/AuthProvider';
import { signOut } from '@/lib/auth';
import { SportType, TournamentFormat } from '@/types/tournament';

export default function CreatePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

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
      numGroups: number;
      teamsPerGroup: number;
      hasThirdPlace: boolean;
      teams: string[];
    }[];
  }) => {
    if (!user) return;
    try {
      const id = await createTournament(data.name, data.categories, user.id, data.startDate, data.location);
      router.push(`/tournament/${id}`);
    } catch (e) {
      console.error('Error creating tournament:', e);
      const msg = e instanceof Error ? e.message : 'Unknown error';
      alert(`Lỗi khi tạo giải đấu: ${msg}`);
    }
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
      <SetupForm onSubmit={handleSubmit} />
    </>
  );
}
