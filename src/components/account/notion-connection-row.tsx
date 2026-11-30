import { CircleXIcon, CircleAlertIcon, CircleCheckIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import NotionIcon from '@/components/icons/notion';
import { useConfirm } from '@/components/providers/confirm-provider';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import QuantumLoader from '@/components/ui/quantum-loader';
import { disconnectNotion } from '@/lib/actions/notion.actions';
import useEventListener from '@/lib/hooks/use-event-listener';
import type { NotionConnectionStatus, NotionConnectionSummary } from '@/lib/models/notion-connection.model';

type NotionConnectionRowProps = {
  connection: NotionConnectionSummary | null;
  status: NotionConnectionStatus | null;
};

const statusAlerts = {
  connected: {
    description: 'Smartext can now access the Notion pages you selected.',
    icon: CircleCheckIcon,
    title: 'Notion connected',
    variant: 'success',
  },
  denied: {
    description: 'You cancelled the connection in Notion. No access was granted.',
    icon: CircleAlertIcon,
    title: 'Connection cancelled',
    variant: 'default',
  },
  error: {
    description: 'Something went wrong while connecting to Notion. Please try again.',
    icon: CircleAlertIcon,
    title: 'Connection failed',
    variant: 'destructive',
  },
} as const;

export default function NotionConnectionRow({ connection, status }: NotionConnectionRowProps) {
  const [isDisconnecting, setIsDisconnecting] = React.useState(false);
  const [disconnectError, setDisconnectError] = React.useState<string | null>(null);
  const { confirm } = useConfirm();
  const router = useRouter();
  const statusAlert = status && (status !== 'connected' || connection) ? statusAlerts[status] : null;

  useEventListener('focus', () => {
    router.refresh();
  });

  async function onDisconnect() {
    const confirmed = await confirm({
      cancelText: 'Cancel',
      confirmText: 'Disconnect',
      title: 'Disconnect Notion',
      variant: 'destructive',
      description:
        'Smartext will lose access to your Notion pages. Documents you already imported will stay in Smartext.',
    });

    if (!confirmed) {
      return;
    }

    try {
      setIsDisconnecting(true);
      setDisconnectError(null);
      await disconnectNotion();
    } catch {
      setDisconnectError(
        'Failed to revoke Smartext access in Notion. Your connection was kept so you can try again later.'
      );
    } finally {
      setIsDisconnecting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <NotionIcon className="size-5" />
          <div>
            <div className="font-medium">Notion</div>
            <div className="text-muted-foreground flex items-center gap-1 text-sm">
              {connection ? (
                <>
                  <span>Connected to {connection.workspaceName || 'your workspace'}</span>
                  <CircleCheckIcon size={14} />
                </>
              ) : (
                <>
                  <span>Not connected</span>
                  <CircleXIcon size={14} />
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          {connection ? (
            <>
              <Button asChild size="sm" variant="outline">
                <a target="_blank" href="/api/notion/connect">
                  Manage pages
                </a>
              </Button>
              <Button size="sm" variant="destructive" onClick={onDisconnect} disabled={isDisconnecting}>
                {isDisconnecting && <QuantumLoader size={16} color="var(--color-white)" />}
                Disconnect
              </Button>
            </>
          ) : (
            <Button asChild size="sm" variant="outline">
              <a target="_blank" href="/api/notion/connect">
                Connect
              </a>
            </Button>
          )}
        </div>
      </div>

      {statusAlert && (
        <Alert variant={statusAlert.variant}>
          <statusAlert.icon size={16} />
          <AlertTitle>{statusAlert.title}</AlertTitle>
          <AlertDescription>{statusAlert.description}</AlertDescription>
        </Alert>
      )}

      {disconnectError && (
        <Alert variant="destructive">
          <CircleAlertIcon size={16} />
          <AlertTitle>Disconnect failed</AlertTitle>
          <AlertDescription>{disconnectError}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
