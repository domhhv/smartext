import { extractPageId } from '@notionhq/client';

import type { ImportSource } from '@/lib/models/import-source.model';

const NOTION_HOSTNAME_REGEX = /(^|\.)notion\.(com|site|so)$/;
const NOTION_FILE_HOSTNAME_REGEX = /^prod-files-secure\.s3\.[a-z0-9-]+\.amazonaws\.com$/;

function parseUrl(url: string) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

const NOTION_IMPORT_SOURCE: ImportSource = Object.freeze({
  type: 'notion',
  getLinkedSourceId: (url: string) => {
    const parsedUrl = parseUrl(url);

    return parsedUrl && NOTION_HOSTNAME_REGEX.test(parsedUrl.hostname) ? extractPageId(url) : null;
  },
  getLinkFragment: (sourceId: string) => {
    return sourceId.replaceAll('-', '');
  },
  isTrustedAssetUrl: (url: string) => {
    const parsedUrl = parseUrl(url);

    return parsedUrl?.protocol === 'https:' && NOTION_FILE_HOSTNAME_REGEX.test(parsedUrl.hostname);
  },
});

export default NOTION_IMPORT_SOURCE;
