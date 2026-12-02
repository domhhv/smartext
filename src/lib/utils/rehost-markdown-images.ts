import 'server-only';
import * as Sentry from '@sentry/nextjs';
import type { SupabaseClient } from '@supabase/supabase-js';

import mapMarkdownOutsideCode from '@/lib/utils/map-markdown-outside-code';
import type { Database } from '@db-types';

const IMAGES_BUCKET = 'images';
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 15_000;
const MARKDOWN_IMAGE_REGEX = /!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

type RehostMarkdownImagesOptions = {
  client: SupabaseClient<Database>;
  markdown: string;
  pathPrefix: string;
  isTrustedUrl: (url: string) => boolean;
};

async function readBodyWithLimit(response: Response, maxBytes: number) {
  if (Number(response.headers.get('content-length')) > maxBytes) {
    throw new Error('Image is larger than 10 MB');
  }

  const reader = response.body?.getReader();

  if (!reader) {
    throw new Error('Image response has no body');
  }

  const chunks: Uint8Array[] = [];
  let byteLength = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    byteLength += value.byteLength;

    if (byteLength > maxBytes) {
      await reader.cancel();
      throw new Error('Image is larger than 10 MB');
    }

    chunks.push(value);
  }

  return Buffer.concat(chunks, byteLength);
}

async function rehostImage(client: SupabaseClient<Database>, url: string, pathPrefix: string) {
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Image request failed with status ${response.status}`);
    }

    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
    const extension = IMAGE_EXTENSIONS[contentType];

    if (!extension) {
      await response.body?.cancel();
      throw new Error(`Unsupported image type "${contentType}"`);
    }

    const body = await readBodyWithLimit(response, MAX_IMAGE_SIZE_BYTES);
    const path = `${pathPrefix}/${crypto.randomUUID()}.${extension}`;
    const { error } = await client.storage.from(IMAGES_BUCKET).upload(path, body, { contentType });

    if (error) {
      throw error;
    }

    return client.storage.from(IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
  } catch (error) {
    Sentry.captureException(error, { tags: { context: 'rehost-markdown-image' } });
    console.error('Failed to rehost imported image: ', error);

    return null;
  }
}

/**
 * Copies images hosted by the import source into Smartext storage, because the source's file URLs expire.
 * Only URLs the source trusts are downloaded, so imported content cannot make the server request arbitrary hosts.
 * Other images keep their original URL, and images inside code are left alone.
 */
export default async function rehostMarkdownImages({
  client,
  isTrustedUrl,
  markdown,
  pathPrefix,
}: RehostMarkdownImagesOptions) {
  const urlsToRehost = new Set<string>();

  mapMarkdownOutsideCode(
    markdown,
    (text) => {
      for (const [, , url] of text.matchAll(MARKDOWN_IMAGE_REGEX)) {
        if (url && isTrustedUrl(url)) {
          urlsToRehost.add(url);
        }
      }

      return text;
    },
    { skipInlineCode: true }
  );

  const rehostedUrls = new Map<string, string | null>();

  for (const url of urlsToRehost) {
    rehostedUrls.set(url, await rehostImage(client, url, pathPrefix));
  }

  let skippedImageCount = 0;

  const rehostedMarkdown = mapMarkdownOutsideCode(
    markdown,
    (text) => {
      return text.replace(MARKDOWN_IMAGE_REGEX, (match, altText: string, url: string) => {
        if (!rehostedUrls.has(url)) {
          return match;
        }

        const rehostedUrl = rehostedUrls.get(url);

        if (!rehostedUrl) {
          skippedImageCount += 1;

          return '';
        }

        return `![${altText}](${rehostedUrl})`;
      });
    },
    { skipInlineCode: true }
  );

  return { markdown: rehostedMarkdown, skippedImageCount };
}
