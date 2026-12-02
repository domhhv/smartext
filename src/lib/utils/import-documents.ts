import 'server-only';
import { auth } from '@clerk/nextjs/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';

import type { ImportResult, ImportSource, ImportedDocument } from '@/lib/models/import-source.model';
import convertMarkdownToEditorState from '@/lib/utils/convert-markdown-to-editor-state';
import createClerkSupabaseSsrClient from '@/lib/utils/create-clerk-supabase-ssr-client';
import rehostMarkdownImages from '@/lib/utils/rehost-markdown-images';
import rewriteEditorStateLinks from '@/lib/utils/rewrite-editor-state-links';
import rewriteMarkdownLinks from '@/lib/utils/rewrite-markdown-links';
import type { Database } from '@db-types';

const QUERY_CHUNK_SIZE = 50;

type ImportClient = SupabaseClient<Database>;

type ImportDocumentsOptions = {
  documents: ImportedDocument[];
  parentId: string | null;
  source: ImportSource;
};

function chunk<T>(items: T[]) {
  const chunks: T[][] = [];

  for (let i = 0; i < items.length; i += QUERY_CHUNK_SIZE) {
    chunks.push(items.slice(i, i + QUERY_CHUNK_SIZE));
  }

  return chunks;
}

function getLinkedSourceIds(documents: ImportedDocument[], source: ImportSource) {
  const linkedSourceIds = new Set<string>();

  for (const { markdown } of documents) {
    rewriteMarkdownLinks(markdown, (url) => {
      const linkedSourceId = source.getLinkedSourceId(url);

      if (linkedSourceId) {
        linkedSourceIds.add(linkedSourceId);
      }

      return null;
    });
  }

  return linkedSourceIds;
}

async function getExistingFileIds(client: ImportClient, source: ImportSource, sourceIds: Iterable<string>) {
  const existingFileIds = new Map<string, string>();

  for (const sourceIdsChunk of chunk([...sourceIds])) {
    const { data, error } = await client
      .from('files')
      .select('id, source_id')
      .eq('source_type', source.type)
      .in('source_id', sourceIdsChunk);

    if (error) {
      throw error;
    }

    for (const { id, source_id } of data) {
      if (source_id) {
        existingFileIds.set(source_id, id);
      }
    }
  }

  return existingFileIds;
}

/**
 * Earlier imports may link to pages that only exist in Smartext now, so their links are pointed at the new documents.
 * Candidates are found through the source content they were imported from, and an update only applies if the
 * document has not been saved since it was read, so a concurrent save is never overwritten.
 */
async function relinkEarlierImports(
  client: ImportClient,
  source: ImportSource,
  createdSourceIds: string[],
  savedFileIds: Set<string>,
  resolveUrl: (url: string) => string | null
) {
  for (const sourceIdsChunk of chunk(createdSourceIds)) {
    const linkFilters = sourceIdsChunk.map((sourceId) => {
      return `source_synced_content.ilike.*${source.getLinkFragment(sourceId)}*`;
    });
    const { data, error } = await client
      .from('files')
      .select('id, content, updated_at')
      .eq('source_type', source.type)
      .or(linkFilters.join(','));

    if (error) {
      throw error;
    }

    for (const { content, id, updated_at } of data) {
      if (savedFileIds.has(id) || typeof content !== 'string') {
        continue;
      }

      const relinkedContent = rewriteEditorStateLinks(content, resolveUrl);

      if (!relinkedContent) {
        continue;
      }

      const update = client.from('files').update({ content: relinkedContent }).eq('id', id);
      const { error: updateError } = await (updated_at
        ? update.eq('updated_at', updated_at)
        : update.is('updated_at', null));

      if (updateError) {
        throw updateError;
      }
    }
  }
}

export default async function importDocuments({
  documents,
  parentId,
  source,
}: ImportDocumentsOptions): Promise<ImportResult> {
  const { userId } = await auth();

  if (!userId) {
    throw new Error('User not authenticated');
  }

  const client = await createClerkSupabaseSsrClient();
  const documentSourceIds = documents.map(({ sourceId }) => {
    return sourceId;
  });
  const existingFileIds = await getExistingFileIds(
    client,
    source,
    new Set([...documentSourceIds, ...getLinkedSourceIds(documents, source)])
  );
  const fileIds = new Map(existingFileIds);

  for (const sourceId of documentSourceIds) {
    if (!fileIds.has(sourceId)) {
      fileIds.set(sourceId, crypto.randomUUID());
    }
  }

  function resolveImportedFileUrl(url: string) {
    const linkedSourceId = source.getLinkedSourceId(url);
    const linkedFileId = linkedSourceId && fileIds.get(linkedSourceId);

    return linkedFileId ? `/?document=${linkedFileId}` : null;
  }

  const result: ImportResult = { files: [], warnings: [] };
  const createdSourceIds: string[] = [];
  const savedFileIds = new Set<string>();
  let keptFileCount = 0;

  for (const document of documents) {
    const fileId = fileIds.get(document.sourceId) ?? crypto.randomUUID();
    const isExisting = existingFileIds.has(document.sourceId);

    if (isExisting && !document.replaceExisting) {
      keptFileCount += 1;
      continue;
    }

    const { markdown, skippedImageCount } = await rehostMarkdownImages({
      client,
      isTrustedUrl: source.isTrustedAssetUrl,
      markdown: rewriteMarkdownLinks(document.markdown, resolveImportedFileUrl),
      pathPrefix: `${userId}/${fileId}`,
    });

    const fields = {
      content: convertMarkdownToEditorState(markdown),
      name: document.title,
      source_id: document.sourceId,
      source_synced_content: document.markdown,
      source_type: source.type,
      source_updated_at: document.sourceUpdatedAt,
    };

    const { data, error } = isExisting
      ? await client.from('files').update(fields).eq('id', fileId).select('updated_at').single()
      : await client
          .from('files')
          .insert({ ...fields, id: fileId, parent_id: parentId })
          .select('updated_at')
          .single();

    if (error) {
      throw error;
    }

    if (!isExisting) {
      createdSourceIds.push(document.sourceId);
    }

    savedFileIds.add(fileId);
    result.files.push({ id: fileId, name: document.title, replaced: isExisting, updatedAt: data.updated_at });
    result.warnings.push(...document.warnings);

    if (skippedImageCount > 0) {
      result.warnings.push(`"${document.title}": ${skippedImageCount} image(s) could not be imported`);
    }
  }

  if (keptFileCount > 0) {
    result.warnings.push(
      `${keptFileCount} subpage(s) were imported before and kept as they are. Select them to update them from the source.`
    );
  }

  if (createdSourceIds.length > 0) {
    await relinkEarlierImports(client, source, createdSourceIds, savedFileIds, resolveImportedFileUrl);
  }

  revalidatePath('/');

  return result;
}
