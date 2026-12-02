import { z } from 'zod';

import NOTION from '@/lib/constants/notion';
import type { ImportResult } from '@/lib/models/import-source.model';

export const notionConnectionSchema = z.object({
  accessToken: z.string().nonempty(),
  botId: z.string(),
  connectedAt: z.string(),
  refreshToken: z.string().nullable().default(null),
  workspaceIcon: z.string().nullable().default(null),
  workspaceId: z.string(),
  workspaceName: z.string().nullable().default(null),
});

export type NotionConnection = z.infer<typeof notionConnectionSchema>;

export type NotionConnectionSummary = Pick<NotionConnection, 'workspaceName'>;

export type NotionConnectionStatus = 'connected' | 'denied' | 'error';

export type NotionPageSummary = {
  icon: string | null;
  id: string;
  importedFileId: string | null;
  lastEditedTime: string;
  title: string;
};

export type NotionPageSearchResult =
  { nextCursor: string | null; pages: NotionPageSummary[]; status: 'connected' } | { status: 'not_connected' };

export type NotionImportResult = (ImportResult & { status: 'imported' }) | { status: 'not_connected' };

export const importNotionPagesSchema = z.object({
  pageIds: z.array(z.string().nonempty()).min(1).max(NOTION.MAX_PAGES_PER_IMPORT),
  parentId: z.uuid().nullable(),
});

export const searchNotionPagesSchema = z.object({
  cursor: z.string().nullable(),
  query: z.string().max(200),
});
