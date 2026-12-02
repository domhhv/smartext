import 'server-only';
import { isFullPage, type Client, extractPageId, APIResponseError } from '@notionhq/client';

import NOTION from '@/lib/constants/notion';
import type { ImportedDocument } from '@/lib/models/import-source.model';
import getNotionPageTitle from '@/lib/utils/get-notion-page-title';
import normalizeNotionMarkdown from '@/lib/utils/normalize-notion-markdown';

const SUBPAGE_TAG_REGEX = /<page\b[^>]*\surl="([^"]+)"/g;

type PageToFetch = {
  id: string;
  isSubpage: boolean;
};

function getSubpageIds(notionMarkdown: string) {
  return [...notionMarkdown.matchAll(SUBPAGE_TAG_REGEX)].flatMap(([, url = '']) => {
    const pageId = extractPageId(url);

    return pageId ? [pageId] : [];
  });
}

async function fetchNotionDocument(notion: Client, pageId: string, isSubpage: boolean) {
  const [page, pageMarkdown] = await Promise.all([
    notion.pages.retrieve({ page_id: pageId }),
    notion.pages.retrieveMarkdown({ markdown_version: 'v2', page_id: pageId }),
  ]);

  const pageTitle = isFullPage(page) ? getNotionPageTitle(page) : 'Untitled';
  const icon = isFullPage(page) && page.icon?.type === 'emoji' ? page.icon.emoji : null;
  const title = icon && !pageTitle.startsWith(icon) ? `${icon} ${pageTitle}` : pageTitle;
  const { markdown, warnings } = normalizeNotionMarkdown(pageMarkdown.markdown);

  if (pageMarkdown.truncated) {
    warnings.push('the page is too long, so only its first part was imported');
  }

  const document: ImportedDocument = {
    markdown,
    replaceExisting: !isSubpage,
    sourceId: page.id,
    sourceUpdatedAt: isFullPage(page) ? page.last_edited_time : null,
    title,
    warnings: warnings.map((warning) => {
      return `"${title}": ${warning}`;
    }),
  };

  return { document, subpageIds: getSubpageIds(pageMarkdown.markdown) };
}

/**
 * Fetches the selected pages and, breadth-first, every subpage they contain, so links between them can be resolved.
 */
export default async function fetchNotionDocuments(notion: Client, pageIds: string[]) {
  const documents: ImportedDocument[] = [];
  const warnings: string[] = [];
  const visitedPageIds = new Set<string>();
  const queue: PageToFetch[] = pageIds.map((id) => {
    return { id: extractPageId(id) ?? id, isSubpage: false };
  });
  let skippedSubpageCount = 0;
  let inaccessibleSubpageCount = 0;

  for (let next = queue.shift(); next; next = queue.shift()) {
    if (visitedPageIds.has(next.id)) {
      continue;
    }

    visitedPageIds.add(next.id);

    if (documents.length >= NOTION.MAX_PAGES_WITH_SUBPAGES) {
      skippedSubpageCount += 1;
      continue;
    }

    try {
      const { document, subpageIds } = await fetchNotionDocument(notion, next.id, next.isSubpage);

      documents.push(document);
      queue.push(
        ...subpageIds.map((id) => {
          return { id, isSubpage: true };
        })
      );
    } catch (error) {
      if (!next.isSubpage || !APIResponseError.isAPIResponseError(error) || error.status !== 404) {
        throw error;
      }

      inaccessibleSubpageCount += 1;
    }
  }

  if (skippedSubpageCount > 0) {
    warnings.push(
      `${skippedSubpageCount} subpage(s) were skipped because one import is limited to ${NOTION.MAX_PAGES_WITH_SUBPAGES} pages`
    );
  }

  if (inaccessibleSubpageCount > 0) {
    warnings.push(`${inaccessibleSubpageCount} subpage(s) were skipped because Smartext has no access to them`);
  }

  return { documents, warnings };
}
