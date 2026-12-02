import { auth, clerkClient } from '@clerk/nextjs/server';
import * as Sentry from '@sentry/nextjs';
import { NextResponse, type NextRequest } from 'next/server';

import NOTION from '@/lib/constants/notion';
import type { NotionConnection, NotionConnectionStatus } from '@/lib/models/notion-connection.model';
import createNotionOAuthClient from '@/lib/utils/create-notion-oauth-client';
import { encryptKey } from '@/lib/utils/encryption';
import getNotionOAuthCredentials from '@/lib/utils/get-notion-oauth-credentials';
import getNotionRedirectUri from '@/lib/utils/get-notion-redirect-uri';

function redirectToIntegrations(request: NextRequest, status: NotionConnectionStatus) {
  const url = new URL(NOTION.INTEGRATIONS_PAGE_PATH, request.url);
  url.searchParams.set('notion', status);

  const response = NextResponse.redirect(url);

  response.cookies.delete({ name: NOTION.OAUTH_STATE_COOKIE, path: NOTION.OAUTH_STATE_COOKIE_PATH });

  return response;
}

export async function GET(request: NextRequest) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const expectedState = request.cookies.get(NOTION.OAUTH_STATE_COOKIE)?.value;

  if (searchParams.get('error')) {
    return redirectToIntegrations(request, 'denied');
  }

  if (!code || !state || !expectedState || state !== expectedState) {
    return redirectToIntegrations(request, 'error');
  }

  try {
    const { clientId, clientSecret } = getNotionOAuthCredentials();

    const token = await createNotionOAuthClient().oauth.token({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: getNotionRedirectUri(request.nextUrl.origin),
    });

    const connection: NotionConnection = {
      accessToken: encryptKey(token.access_token),
      botId: token.bot_id,
      connectedAt: new Date().toISOString(),
      refreshToken: token.refresh_token ? encryptKey(token.refresh_token) : null,
      workspaceIcon: token.workspace_icon,
      workspaceId: token.workspace_id,
      workspaceName: token.workspace_name,
    };

    const client = await clerkClient();

    await client.users.updateUserMetadata(userId, {
      privateMetadata: { notion: connection },
    });
  } catch (error) {
    Sentry.captureException(error);
    console.error('Notion OAuth token exchange failed: ', error);

    return redirectToIntegrations(request, 'error');
  }

  return redirectToIntegrations(request, 'connected');
}
