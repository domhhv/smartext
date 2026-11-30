'use server';

import { auth, clerkClient } from '@clerk/nextjs/server';
import * as Sentry from '@sentry/nextjs';
import { revalidatePath } from 'next/cache';

import createNotionOAuthClient from '@/lib/utils/create-notion-oauth-client';
import { decryptKey } from '@/lib/utils/encryption';
import getNotionConnection from '@/lib/utils/get-notion-connection';
import getNotionOAuthCredentials from '@/lib/utils/get-notion-oauth-credentials';

export async function disconnectNotion() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error('User not authenticated');
  }

  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const connection = getNotionConnection(user.privateMetadata);

  if (connection) {
    try {
      const { clientId, clientSecret } = getNotionOAuthCredentials();

      await createNotionOAuthClient().oauth.revoke({
        client_id: clientId,
        client_secret: clientSecret,
        token: decryptKey(connection.accessToken),
      });
    } catch (error) {
      Sentry.captureException(error);
      console.error('Notion token revocation failed: ', error);
    }
  }

  await client.users.updateUserMetadata(userId, {
    privateMetadata: { notion: null },
  });

  revalidatePath('/account');
}
