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

    if (data?.session) {
      // Set Supabase auth cookies so the browser client picks up the session
      const response = NextResponse.redirect(`${origin}/dashboard`);
      
      // Store tokens in cookies that the client-side Supabase can read
      response.cookies.set('sb-access-token', data.session.access_token, {
        path: '/',
        httpOnly: false, // Client JS needs to read this
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: data.session.expires_in,
      });
      response.cookies.set('sb-refresh-token', data.session.refresh_token, {
        path: '/',
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });

      // Check if this is a NEW user (created within the last 60 seconds)
      if (data.user?.created_at) {
        const createdAt = new Date(data.user.created_at).getTime();
        const now = Date.now();
        const isNewUser = (now - createdAt) < 60_000;

        if (isNewUser && data.user.email) {
          // Send admin notification (fire-and-forget)
          fetch(`${origin}/api/email/admin-notify`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-secret': process.env.INTERNAL_API_SECRET || '',
            },
            body: JSON.stringify({
              type: 'new_user',
              email: data.user.email,
            }),
          }).catch(() => {});
        }
      }

      return response;
    }
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
