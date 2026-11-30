import { notionConnectionSchema } from '@/lib/models/notion-connection.model';

export default function getNotionConnection(privateMetadata: Record<string, unknown> | undefined) {
  const result = notionConnectionSchema.safeParse(privateMetadata?.notion);

  return result.success ? result.data : null;
}
