import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * OAuth redirect target.
 *
 * The browser Supabase client uses the implicit flow: tokens arrive in the URL
 * hash (#access_token=...), which the server never sees. Browsers keep the hash
 * across this redirect, so the client on /dashboard picks up the session itself
 * (detectSessionInUrl). Session handling and the new-user admin notification
 * therefore live client-side in AuthProvider — this route only redirects.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  // Forward query params (e.g. ?error=...) so the client can still see them
  return NextResponse.redirect(`${url.origin}/dashboard${url.search}`);
}
