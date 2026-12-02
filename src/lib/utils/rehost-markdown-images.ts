import 'server-only';
import * as Sentry from '@sentry/nextjs';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@db-types';

const IMAGES_BUCKET = 'images';
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 15_000;
const MARKDOWN_IMAGE_REGEX = /!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
const SIGNED_URL_PARAMS = ['X-Amz-Signature', 'X-Amz-Expires', 'Expires', 'Signature'];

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
};

function isExpiringUrl(url: string) {
  try {
    const { searchParams } = new URL(url);

    return SIGNED_URL_PARAMS.some((param) => {
      return searchParams.has(param);
    });
  } catch {
    return true;
  }
}

async function rehostImage(client: SupabaseClient<Database>, url: string, pathPrefix: string) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS) });

    if (!response.ok) {
      throw new Error(`Image request failed with status ${response.status}`);
    }

    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
    const extension = IMAGE_EXTENSIONS[contentType];

    if (!extension) {
      throw new Error(`Unsupported image type "${contentType}"`);
    }

    const body = await response.arrayBuffer();

    if (body.byteLength > MAX_IMAGE_SIZE_BYTES) {
      throw new Error('Image is larger than 10 MB');
    }

    const path = `${pathPrefix}/${crypto.randomUUID()}.${extension}`;
    const { error } = await client.storage.from(IMAGES_BUCKET).upload(path, body, { contentType });

    if (error) {
      throw error;
    }

    return client.storage.from(IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
  } catch (error) {
    Sentry.captureException(error, { tags: { context: 'rehost-markdown-image' } });
    console.error('Failed to rehost imported image: ', error);

    return isExpiringUrl(url) ? null : url;
  }
}

export default async function rehostMarkdownImages({ client, markdown, pathPrefix }: RehostMarkdownImagesOptions) {
  const rehostedUrls = new Map<string, string | null>();

  for (const [, , url] of markdown.matchAll(MARKDOWN_IMAGE_REGEX)) {
    if (url && !rehostedUrls.has(url)) {
      rehostedUrls.set(url, await rehostImage(client, url, pathPrefix));
    }
  }

  let skippedImageCount = 0;

  const rehostedMarkdown = markdown.replace(MARKDOWN_IMAGE_REGEX, (_match, altText: string, url: string) => {
    const rehostedUrl = rehostedUrls.get(url);

    if (!rehostedUrl) {
      skippedImageCount += 1;

      return '';
    }

    return `![${altText}](${rehostedUrl})`;
  });

  return { markdown: rehostedMarkdown, skippedImageCount };
}
