import { z } from 'zod';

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
