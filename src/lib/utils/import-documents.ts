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

/**
 * Earlier imports may link to pages that only exist in Smartext now, so their Notion links are pointed at the new documents.
 */
async function relinkEarlierImports(
  client: SupabaseClient<Database>,
  source: ImportSource,
  result: ImportResult,
  resolveUrl: (url: string) => string | null
) {
  const importedNowIds = new Set(
    result.files.map(({ id }) => {
      return id;
    })
  );
  const { data: earlierFiles, error } = await client.from('files').select('id, content').eq('source_type', source.type);

  if (error) {
    throw error;
  }

  for (const { content, id } of earlierFiles) {
    if (importedNowIds.has(id) || typeof content !== 'string') {
      continue;
    }

    const relinkedContent = rewriteEditorStateLinks(content, resolveUrl);

    if (relinkedContent) {
      const { error: updateError } = await client.from('files').update({ content: relinkedContent }).eq('id', id);

      if (updateError) {
        throw updateError;
      }
    }
  }
}

type ImportDocumentsOptions = {
  documents: ImportedDocument[];
  parentId: string | null;
  source: ImportSource;
};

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
  const { data: importedFiles, error: importedFilesError } = await client
    .from('files')
    .select('id, source_id')
    .eq('source_type', source.type);

  if (importedFilesError) {
    throw importedFilesError;
  }

  const existingFileIds = new Map(
    importedFiles.flatMap(({ id, source_id }) => {
      return source_id ? [[source_id, id] as const] : [];
    })
  );
  const fileIds = new Map(existingFileIds);

  for (const { sourceId } of documents) {
    if (!fileIds.has(sourceId)) {
      fileIds.set(sourceId, crypto.randomUUID());
    }
  }

  const result: ImportResult = { files: [], warnings: [] };

  function resolveImportedFileUrl(url: string) {
    const linkedSourceId = source.getLinkedSourceId(url);
    const linkedFileId = linkedSourceId && fileIds.get(linkedSourceId);

    return linkedFileId ? `/?document=${linkedFileId}` : null;
  }

  for (const document of documents) {
    const fileId = fileIds.get(document.sourceId) ?? crypto.randomUUID();
    const linkedMarkdown = rewriteMarkdownLinks(document.markdown, resolveImportedFileUrl);
    const { markdown, skippedImageCount } = await rehostMarkdownImages({
      client,
      markdown: linkedMarkdown,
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

    const { error } = existingFileIds.has(document.sourceId)
      ? await client.from('files').update(fields).eq('id', fileId)
      : await client.from('files').insert({ ...fields, id: fileId, parent_id: parentId });

    if (error) {
      throw error;
    }

    result.files.push({ id: fileId, name: document.title });
    result.warnings.push(...document.warnings);

    if (skippedImageCount > 0) {
      result.warnings.push(`"${document.title}": ${skippedImageCount} image(s) could not be imported`);
    }
  }

  const hasNewFiles = documents.some(({ sourceId }) => {
    return !existingFileIds.has(sourceId);
  });

  if (hasNewFiles) {
    await relinkEarlierImports(client, source, result, resolveImportedFileUrl);
  }

  revalidatePath('/');

  return result;
}
