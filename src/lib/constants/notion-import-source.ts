import { extractPageId } from '@notionhq/client';

import type { ImportSource } from '@/lib/models/import-source.model';

const NOTION_HOSTNAME_REGEX = /(^|\.)notion\.(com|site|so)$/;

const NOTION_IMPORT_SOURCE: ImportSource = Object.freeze({
  type: 'notion',
  getLinkedSourceId: (url: string) => {
    try {
      return NOTION_HOSTNAME_REGEX.test(new URL(url).hostname) ? extractPageId(url) : null;
    } catch {
      return null;
    }
  },
});

export default NOTION_IMPORT_SOURCE;
