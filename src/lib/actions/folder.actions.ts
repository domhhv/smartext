'use server';

import { auth } from '@clerk/nextjs/server';
import camelcaseKeys from 'camelcase-keys';
import decamelizeKeys from 'decamelize-keys';
import { revalidatePath } from 'next/cache';

import type { FilesInsert, FilesUpdate } from '@/lib/models/file.model';
import createClerkSupabaseClientSsr from '@/lib/utils/create-clerk-supabase-ssr-client';
import removeStoragePrefix from '@/lib/utils/remove-storage-prefix';

export async function createFolder(body: FilesInsert) {
  const client = await createClerkSupabaseClientSsr();

  const { data, error } = await client
    .from('files')
    .insert(decamelizeKeys({ ...body, type: 'folder' as const }))
    .select();

  if (error) {
    throw error;
  }

  revalidatePath('/');

  return camelcaseKeys(data[0]);
}

export async function removeFolder(folderId: string, subtreeFolderIds: string[]) {
  const client = await createClerkSupabaseClientSsr();

  const { data: documents, error: documentsError } = await client
    .from('files')
    .select('id')
    .eq('type', 'file')
    .in('parent_id', subtreeFolderIds);

  if (documentsError) {
    throw documentsError;
  }

  const { error } = await client.from('files').delete().eq('id', folderId);

  if (error) {
    throw error;
  }

  const { userId } = await auth();

  if (userId) {
    for (const document of documents) {
      await removeStoragePrefix(client, `${userId}/${document.id}`);
    }
  }

  revalidatePath('/');
}

export async function updateFolder(folderId: string, body: FilesUpdate) {
  const client = await createClerkSupabaseClientSsr();

  const { error } = await client.from('files').update(decamelizeKeys(body)).eq('id', folderId).select();

  if (error) {
    throw error;
  }

  revalidatePath('/');
}
