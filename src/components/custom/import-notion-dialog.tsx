'use client';

import * as Sentry from '@sentry/nextjs';
import { SearchIcon, SquareIcon, FileTextIcon, SquareCheckIcon, LoaderCircleIcon } from 'lucide-react';
import Link from 'next/link';
import posthog from 'posthog-js';
import * as React from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@/components/providers/confirm-provider';
import { useDocument } from '@/components/providers/document-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogTitle,
  DialogFooter,
  DialogHeader,
  DialogContent,
  DialogDescription,
} from '@/components/ui/dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { importNotionPages, searchNotionPages } from '@/lib/actions/notion.actions';
import NOTION from '@/lib/constants/notion';
import type { NotionPageSummary } from '@/lib/models/notion-connection.model';
import cn from '@/lib/utils/cn';
import getErrorMessage from '@/lib/utils/get-error-message';

const SEARCH_DEBOUNCE_MS = 300;
const MAX_WARNINGS_SHOWN = 3;

type ImportNotionDialogProps = {
  open: boolean;
  parentFolderId?: string | null;
  onOpenChange: (open: boolean) => void;
};

type ImportNotionDialogContentProps = {
  parentFolderId: string | null;
  onClose: () => void;
};

type LoadStatus = 'error' | 'loaded' | 'loading' | 'not_connected';

function formatWarnings(warnings: string[]) {
  const shown = warnings.slice(0, MAX_WARNINGS_SHOWN);
  const hiddenCount = warnings.length - shown.length;

  return hiddenCount > 0 ? [...shown, `and ${hiddenCount} more`].join('\n') : shown.join('\n');
}

function ImportNotionDialogContent({ onClose, parentFolderId }: ImportNotionDialogContentProps) {
  const { confirm } = useConfirm();
  const { activeDocument, reloadDocumentAfterUpdate } = useDocument();
  const [query, setQuery] = React.useState('');
  const [pages, setPages] = React.useState<NotionPageSummary[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<LoadStatus>('loading');
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [selectedPages, setSelectedPages] = React.useState<ReadonlyMap<string, NotionPageSummary>>(new Map());
  const requestIdRef = React.useRef(0);
  const isSelectionFull = selectedPages.size >= NOTION.MAX_PAGES_PER_IMPORT;

  const loadPages = React.useCallback(async (searchQuery: string, cursor: string | null) => {
    const requestId = ++requestIdRef.current;

    try {
      const result = await searchNotionPages({ cursor, query: searchQuery });

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (result.status === 'not_connected') {
        return setStatus('not_connected');
      }

      setPages((previousPages) => {
        return cursor ? [...previousPages, ...result.pages] : result.pages;
      });
      setNextCursor(result.nextCursor);
      setStatus('loaded');
    } catch (error) {
      if (requestId === requestIdRef.current) {
        Sentry.captureException(error);
        console.error('Error loading Notion pages: ', error);
        setStatus('error');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, []);

  React.useEffect(() => {
    const timeout = setTimeout(
      () => {
        void loadPages(query, null);
      },
      query ? SEARCH_DEBOUNCE_MS : 0
    );

    return () => {
      clearTimeout(timeout);
    };
  }, [query, loadPages]);

  function handleQueryChange(event: React.ChangeEvent<HTMLInputElement>) {
    setQuery(event.target.value);
    setStatus('loading');
  }

  function handleLoadMore() {
    setIsLoadingMore(true);
    void loadPages(query, nextCursor);
  }

  function togglePage(page: NotionPageSummary) {
    setSelectedPages((previousSelection) => {
      const nextSelection = new Map(previousSelection);

      if (!nextSelection.delete(page.id)) {
        nextSelection.set(page.id, page);
      }

      return nextSelection;
    });
  }

  async function handleImport() {
    const pagesToImport = [...selectedPages.values()];
    const reimportedCount = pagesToImport.filter(({ importedFileId }) => {
      return importedFileId;
    }).length;

    if (reimportedCount > 0) {
      const confirmed = await confirm({
        cancelText: 'Cancel',
        confirmText: 'Replace',
        description: `${reimportedCount} of the selected pages ${reimportedCount === 1 ? 'was' : 'were'} imported before. Importing again replaces those documents with their current Notion content, including any edits made in Smartext. Subpages imported before are kept as they are.`,
        title: 'Replace imported documents?',
        variant: 'destructive',
      });

      if (!confirmed) {
        return;
      }
    }

    try {
      setIsImporting(true);

      const result = await importNotionPages({
        parentId: parentFolderId,
        pageIds: pagesToImport.map(({ id }) => {
          return id;
        }),
      });

      if (result.status === 'not_connected') {
        return setStatus('not_connected');
      }

      const replacedActiveFile = result.files.find(({ id, replaced }) => {
        return replaced && id === activeDocument?.id;
      });

      if (replacedActiveFile) {
        reloadDocumentAfterUpdate({ documentId: replacedActiveFile.id, updatedAt: replacedActiveFile.updatedAt });
      }

      posthog.capture('documents_imported_from_notion', { count: result.files.length });
      toast.success(
        result.files.length === 1
          ? `Imported "${result.files[0]?.name}" from Notion`
          : `Imported ${result.files.length} pages from Notion`
      );

      if (result.warnings.length > 0) {
        toast.warning('Imported with notes', {
          description: formatWarnings(result.warnings),
        });
      }

      onClose();
    } catch (error) {
      Sentry.captureException(error);
      console.error('Error importing Notion pages: ', error);
      toast.error('Error importing Notion pages', {
        description: getErrorMessage(error),
      });
    } finally {
      setIsImporting(false);
    }
  }

  if (status === 'not_connected') {
    return (
      <>
        <DialogDescription>
          Connect your Notion workspace and choose which pages Smartext can access, then come back to import them.
        </DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button asChild>
            <Link href={NOTION.INTEGRATIONS_PAGE_PATH}>Connect Notion</Link>
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogDescription>
        Select up to {NOTION.MAX_PAGES_PER_IMPORT} pages. Each page and its subpages become documents, and links between
        imported pages open the matching document.
      </DialogDescription>

      <InputGroup>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput autoFocus value={query} onChange={handleQueryChange} placeholder="Search Notion pages" />
      </InputGroup>

      <div className="-mx-2 h-72 overflow-y-auto">
        {status === 'loading' && (
          <div className="flex h-full items-center justify-center">
            <LoaderCircleIcon className="text-muted-foreground animate-spin" />
          </div>
        )}

        {status === 'error' && (
          <div className="text-muted-foreground flex h-full items-center justify-center px-4 text-center text-sm">
            Failed to load Notion pages. Please try again.
          </div>
        )}

        {status === 'loaded' && pages.length === 0 && (
          <div className="text-muted-foreground flex h-full items-center justify-center px-4 text-center text-sm">
            {query
              ? 'No pages match your search.'
              : 'No pages found. Use "Manage pages" in your account settings to give Smartext access to more pages.'}
          </div>
        )}

        {status === 'loaded' && pages.length > 0 && (
          <ul className="space-y-0.5">
            {pages.map((page) => {
              const isSelected = selectedPages.has(page.id);
              const SelectionIcon = isSelected ? SquareCheckIcon : SquareIcon;

              return (
                <li key={page.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    disabled={isImporting || (isSelectionFull && !isSelected)}
                    onClick={() => {
                      togglePage(page);
                    }}
                    className={cn(
                      'hover:bg-accent flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors disabled:pointer-events-none disabled:opacity-50',
                      isSelected && 'bg-accent'
                    )}
                  >
                    <SelectionIcon className="text-muted-foreground size-4 shrink-0" />
                    <span className="flex size-4 shrink-0 items-center justify-center">
                      {page.icon ?? <FileTextIcon className="text-muted-foreground size-4" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{page.title}</span>
                    {page.importedFileId && <Badge variant="secondary">Imported</Badge>}
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {new Date(page.lastEditedTime).toLocaleDateString()}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {status === 'loaded' && nextCursor && (
          <Button size="sm" variant="ghost" className="mt-1 w-full" disabled={isLoadingMore} onClick={handleLoadMore}>
            {isLoadingMore && <LoaderCircleIcon className="animate-spin" />}
            Load more
          </Button>
        )}
      </div>

      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Cancel</Button>
        </DialogClose>
        <Button
          disabled={selectedPages.size === 0 || isImporting}
          onClick={() => {
            void handleImport();
          }}
        >
          {isImporting && <LoaderCircleIcon className="animate-spin" />}
          Import{selectedPages.size > 0 && ` ${selectedPages.size}`}
        </Button>
      </DialogFooter>
    </>
  );
}

export default function ImportNotionDialog({ onOpenChange, open, parentFolderId }: ImportNotionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Import from Notion</DialogTitle>
          </DialogHeader>
          <ImportNotionDialogContent
            parentFolderId={parentFolderId ?? null}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}
