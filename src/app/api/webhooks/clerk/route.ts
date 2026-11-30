import { verifyWebhook } from '@clerk/nextjs/webhooks';
import * as Sentry from '@sentry/nextjs';
import type { NextRequest } from 'next/server';

import createSupabaseAdminClient from '@/lib/utils/create-supabase-admin-client';
import removeStoragePrefix from '@/lib/utils/remove-storage-prefix';

export async function POST(request: NextRequest) {
  let event;

  try {
    event = await verifyWebhook(request);
  } catch (error) {
    Sentry.captureException(error);
    console.error('Clerk webhook verification failed: ', error);

    return new Response('Verification failed', { status: 400 });
  }

  if (event.type === 'user.deleted' && event.data.id) {
    const userId = event.data.id;
    const client = createSupabaseAdminClient();

    await removeStoragePrefix(client, userId);

    const { error } = await client.from('files').delete().eq('user_id', userId);

    if (error) {
      Sentry.captureException(error);
      console.error('Error removing files of deleted user: ', error);

      return new Response('Failed to remove user files', { status: 500 });
    }
  }

  return new Response('OK', { status: 200 });
}
