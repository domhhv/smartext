'use server';

import { auth, clerkClient } from '@clerk/nextjs/server';
import { isFullPage, APIErrorCode, APIResponseError } from '@notionhq/client';
import * as Sentry from '@sentry/nextjs';
import { revalidatePath } from 'next/cache';
import type { z } from 'zod';

import NOTION_IMPORT_SOURCE from '@/lib/constants/notion-import-source';
import {
  importNotionPagesSchema,
  searchNotionPagesSchema,
  type NotionImportResult,
  type NotionPageSearchResult,
} from '@/lib/models/notion-connection.model';
import createClerkSupabaseSsrClient from '@/lib/utils/create-clerk-supabase-ssr-client';
import createNotionClient from '@/lib/utils/create-notion-client';
import createNotionOAuthClient from '@/lib/utils/create-notion-oauth-client';
import { decryptKey } from '@/lib/utils/encryption';
import fetchNotionDocuments from '@/lib/utils/fetch-notion-documents';
import getNotionConnection from '@/lib/utils/get-notion-connection';
import getNotionOAuthCredentials from '@/lib/utils/get-notion-oauth-credentials';
import getNotionPageTitle from '@/lib/utils/get-notion-page-title';
import importDocuments from '@/lib/utils/import-documents';

const SEARCH_PAGE_SIZE = 50;

function isUnauthorizedError(error: unknown) {
  return APIResponseError.isAPIResponseError(error) && error.code === APIErrorCode.Unauthorized;
}

async function getAuthenticatedUserId() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error('User not authenticated');
  }

  return userId;
}

async function getUserNotionClient() {
  const client = await clerkClient();
  const user = await client.users.getUser(await getAuthenticatedUserId());
  const connection = getNotionConnection(user.privateMetadata);

  return connection && createNotionClient(decryptKey(connection.accessToken));
}

export async function disconnectNotion() {
  const userId = await getAuthenticatedUserId();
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
      if (!isUnauthorizedError(error)) {
        Sentry.captureException(error);
        console.error('Notion token revocation failed: ', error);

        throw error;
      }
    }
  }

  await client.users.updateUserMetadata(userId, {
    privateMetadata: { notion: null },
  });

  revalidatePath('/account');
}

export async function searchNotionPages(
  params: z.input<typeof searchNotionPagesSchema>
): Promise<NotionPageSearchResult> {
  const { cursor, query } = searchNotionPagesSchema.parse(params);
  const notion = await getUserNotionClient();

  if (!notion) {
    return { status: 'not_connected' };
  }

  try {
    const response = await notion.search({
      filter: { property: 'object', value: 'page' },
      page_size: SEARCH_PAGE_SIZE,
      query: query || undefined,
      sort: query ? undefined : { direction: 'descending', timestamp: 'last_edited_time' },
      start_cursor: cursor,
    });

    const pages = response.results.filter(isFullPage).filter((page) => {
      return !page.in_trash;
    });

    const supabase = await createClerkSupabaseSsrClient();
    const { data: importedFiles, error } = await supabase
      .from('files')
      .select('id, source_id')
      .eq('source_type', NOTION_IMPORT_SOURCE.type)
      .in(
        'source_id',
        pages.map(({ id }) => {
          return id;
        })
      );

    if (error) {
      throw error;
    }

    const importedFileIds = new Map(
      importedFiles.map(({ id, source_id }) => {
        return [source_id, id];
      })
    );

    return {
      nextCursor: response.next_cursor,
      status: 'connected',
      pages: pages.map((page) => {
        return {
          icon: page.icon?.type === 'emoji' ? page.icon.emoji : null,
          id: page.id,
          importedFileId: importedFileIds.get(page.id) ?? null,
          lastEditedTime: page.last_edited_time,
          title: getNotionPageTitle(page),
        };
      }),
    };
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return { status: 'not_connected' };
    }

    throw error;
  }
}

export async function importNotionPages(params: z.input<typeof importNotionPagesSchema>): Promise<NotionImportResult> {
  const { pageIds, parentId } = importNotionPagesSchema.parse(params);
  const notion = await getUserNotionClient();

  if (!notion) {
    return { status: 'not_connected' };
  }

  try {
    const { documents, warnings } = await fetchNotionDocuments(notion, pageIds);
    const result = await importDocuments({ documents, parentId, source: NOTION_IMPORT_SOURCE });

    return { ...result, status: 'imported', warnings: [...warnings, ...result.warnings] };
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return { status: 'not_connected' };
    }

    Sentry.captureException(error);
    console.error('Notion import failed: ', error);

    throw error;
  }
}
