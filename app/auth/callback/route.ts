import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const origin = new URL(request.url).origin;

  if (code) {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { data } = await supabase.auth.exchangeCodeForSession(code);

    // Check if this is a NEW user (created within the last 60 seconds)
    if (data?.user?.created_at) {
      const createdAt = new Date(data.user.created_at).getTime();
      const now = Date.now();
      const isNewUser = (now - createdAt) < 60_000; // 60 seconds

      if (isNewUser && data.user.email) {
        // Send admin notification (fire-and-forget)
        fetch(`${origin}/api/email/admin-notify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'new_user',
            email: data.user.email,
          }),
        }).catch(() => {});
      }
    }
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
