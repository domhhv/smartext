'use server';

import { auth } from '@clerk/nextjs/server';
import camelcaseKeys from 'camelcase-keys';
import decamelizeKeys from 'decamelize-keys';
import { revalidatePath } from 'next/cache';

import type { FilesInsert, FilesUpdate } from '@/lib/models/file.model';
import createClerkSupabaseClientSsr from '@/lib/utils/create-clerk-supabase-ssr-client';
import removeStoragePrefix from '@/lib/utils/remove-storage-prefix';

export async function createDocument(body: FilesInsert) {
  const client = await createClerkSupabaseClientSsr();

  const { data, error } = await client.from('files').insert(decamelizeKeys(body)).select();

  if (error) {
    throw error;
  }

  revalidatePath('/');

  return camelcaseKeys(data[0]);
}

export async function removeDocument(documentId: string) {
  const client = await createClerkSupabaseClientSsr();

  const { error } = await client.from('files').delete().eq('id', documentId);

  if (error) {
    throw error;
  }

  const { userId } = await auth();

  if (userId) {
    await removeStoragePrefix(client, `${userId}/${documentId}`);
  }

  revalidatePath('/');
}

export async function updateDocument(documentId: string, body: FilesUpdate) {
  const client = await createClerkSupabaseClientSsr();

  const { error } = await client.from('files').update(decamelizeKeys(body)).eq('id', documentId).select();

  if (error) {
    throw error;
  }

  revalidatePath('/');
}
