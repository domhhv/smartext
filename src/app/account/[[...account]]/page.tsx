import { currentUser } from '@clerk/nextjs/server';

import Account from '@/components/account/account';
import type { NotionConnectionStatus } from '@/lib/models/notion-connection.model';
import getNotionConnection from '@/lib/utils/get-notion-connection';

const NOTION_CONNECTION_STATUSES = ['connected', 'denied', 'error'] satisfies NotionConnectionStatus[];

function parseNotionStatus(value: string | string[] | undefined) {
  return (
    NOTION_CONNECTION_STATUSES.find((status) => {
      return status === value;
    }) ?? null
  );
}

type AccountPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const [user, { notion }] = await Promise.all([currentUser(), searchParams]);
  const hasOpenaiApiKey = Boolean(user?.privateMetadata.openaiApiKey);
  const hasClaudeApiKey = Boolean(user?.privateMetadata.claudeApiKey);
  const notionConnection = getNotionConnection(user?.privateMetadata);

  return (
    <div className="flex h-full items-center justify-center">
      <Account
        hasOpenaiApiKey={hasOpenaiApiKey}
        hasClaudeApiKey={hasClaudeApiKey}
        notionStatus={parseNotionStatus(notion)}
        notionConnection={notionConnection && { workspaceName: notionConnection.workspaceName }}
      />
    </div>
  );
}
