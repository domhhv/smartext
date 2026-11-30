import { randomBytes } from 'crypto';

import { auth } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest } from 'next/server';

import NOTION from '@/lib/constants/notion';
import getNotionOAuthCredentials from '@/lib/utils/get-notion-oauth-credentials';
import getNotionRedirectUri from '@/lib/utils/get-notion-redirect-uri';

export async function GET(request: NextRequest) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const { clientId } = getNotionOAuthCredentials();
  const redirectUri = getNotionRedirectUri(request.nextUrl.origin);
  const state = randomBytes(32).toString('hex');

  const authorizeUrl = new URL(NOTION.AUTHORIZE_URL);
  authorizeUrl.search = new URLSearchParams({
    client_id: clientId,
    owner: 'user',
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
  }).toString();

  const response = NextResponse.redirect(authorizeUrl);

  response.cookies.set(NOTION.OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    maxAge: NOTION.OAUTH_STATE_MAX_AGE_SECONDS,
    path: NOTION.OAUTH_STATE_COOKIE_PATH,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });

  return response;
}
