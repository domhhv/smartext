'use client';

import { Show, useUser, UserButton, SignInButton, SignUpButton } from '@clerk/nextjs';
import {
  SunIcon,
  KeyIcon,
  MoonIcon,
  LogInIcon,
  UploadIcon,
  MonitorIcon,
  FolderPlusIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  ClipboardPasteIcon,
  FilePlusCornerIcon,
  PanelLeftCloseIcon,
  PanelRightCloseIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import posthog from 'posthog-js';
import * as React from 'react';

import ImportMarkdownDialog from '@/components/custom/import-markdown-dialog';
import ImportNotionDialog from '@/components/custom/import-notion-dialog';
import PasteMarkdownDialog from '@/components/custom/paste-markdown-dialog';
import TooltipButton from '@/components/custom/tooltip-button';
import GithubIcon from '@/components/icons/github';
import NotionIcon from '@/components/icons/notion';
import SidebarDirectoryPlaceholder from '@/components/layout/sidebar-directory-placeholder';
import SidebarDirectoryTree from '@/components/layout/sidebar-directory-tree';
import { useDocument } from '@/components/providers/document-provider';
import { useSidebar } from '@/components/providers/sidebar-provider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonGroup, ButtonGroupSeparator } from '@/components/ui/button-group';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { TooltipProvider } from '@/components/ui/tooltip';
import useIsMobile from '@/lib/hooks/use-is-mobile';
import useTooltipGroup from '@/lib/hooks/use-tooltip-group';
import type { FileItem } from '@/lib/models/file.model';
import buildDirectoryTree from '@/lib/utils/build-directory-tree';
import cn from '@/lib/utils/cn';

type SidebarProps = {
  documents: FileItem[];
  folders: FileItem[];
  isAuthenticated: boolean;
  isDirectoryError: boolean;
};

export default function Sidebar({ documents, folders, isAuthenticated, isDirectoryError }: SidebarProps) {
  const { isLoaded, user } = useUser();
  const isMobile = useIsMobile();
  const { closeSidebar, isExpanded, toggleSidebar } = useSidebar();
  const { documentIdInteractedWith, folderIdInteractedWith, openDocumentDialog, openFolderDialog } = useDocument();
  const segment = useSelectedLayoutSegment();
  const { setTheme, theme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [isImportMarkdownDialogOpen, setIsImportMarkdownDialogOpen] = React.useState(false);
  const [isImportNotionDialogOpen, setIsImportNotionDialogOpen] = React.useState(false);
  const [isPasteMarkdownDialogOpen, setIsPasteMarkdownDialogOpen] = React.useState(false);
  const tooltipGroup = useTooltipGroup();
  const directoryTree = React.useMemo(() => {
    return buildDirectoryTree(folders, documents);
  }, [folders, documents]);
  const isDirectoryEmpty = documents.length === 0 && folders.length === 0;

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!isMobile || !isExpanded) {
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement;
      const sidebar = document.getElementById('sidebar');

      if (sidebar && !sidebar.contains(target) && !documentIdInteractedWith && !folderIdInteractedWith) {
        closeSidebar();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [closeSidebar, isExpanded, isMobile, documentIdInteractedWith, folderIdInteractedWith]);

  return (
    <>
      {isMobile && isExpanded && <div className="bg-background/80 fixed inset-0 z-40 backdrop-blur-xs" />}

      <aside
        id="sidebar"
        className={cn(
          'border-border bg-background sticky top-0 flex h-full flex-col transition-all duration-30 max-md:border-r',
          !isAuthenticated && 'justify-between',
          isMobile
            ? cn(
                'fixed top-0 left-0 z-50 h-full w-64 transition-transform duration-30',
                isExpanded ? 'translate-x-0' : '-translate-x-full'
              )
            : 'w-full min-w-0 overflow-hidden'
        )}
      >
        <div>
          <div
            onMouseLeave={tooltipGroup.onGroupMouseLeave}
            className="border-border flex items-center border-b px-1.5 py-2 transition-all"
          >
            <TooltipProvider>
              <TooltipButton
                size="icon"
                variant="ghost"
                className="shrink-0"
                onClick={toggleSidebar}
                {...tooltipGroup.getTooltipProps()}
                aria-label="Toggle sidebar"
                tooltip={isExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
                tooltipContentProps={{
                  align: 'start',
                }}
              >
                {isExpanded ? <PanelLeftCloseIcon /> : <PanelRightCloseIcon />}
              </TooltipButton>
              {isExpanded && (
                <>
                  <div
                    className={cn('flex basis-full items-center justify-end gap-2 px-1', mounted && 'justify-between')}
                  >
                    {mounted && (
                      <TooltipButton
                        size="icon"
                        variant="ghost"
                        aria-label="Toggle theme mode"
                        tooltipContentProps={{
                          align: 'start',
                        }}
                        {...tooltipGroup.getTooltipProps()}
                        onClick={() => {
                          const nextTheme = theme === 'light' ? 'system' : theme === 'system' ? 'dark' : 'light';
                          posthog.capture('clicked_on_theme_mode', {
                            mode: nextTheme,
                          });
                          setTheme(nextTheme);
                        }}
                        tooltip={
                          <div className="flex flex-col gap-1">
                            <p className="text-sm">Toggle theme mode</p>
                            <span className="text-tiny">
                              Current setting: <strong>{theme || 'system'}</strong>
                            </span>
                          </div>
                        }
                      >
                        {theme === 'light' && <SunIcon className="size-3.5" />}
                        {theme === 'system' && <MonitorIcon className="size-3.5" />}
                        {theme === 'dark' && <MoonIcon className="size-3.5" />}
                      </TooltipButton>
                    )}
                    <div className="flex items-center gap-2">
                      <div className="text-muted-foreground flex flex-col gap-0.5 text-[9px]">
                        <span className="text-right text-slate-500">
                          Built by{' '}
                          <Link
                            target="_blank"
                            rel="noopener noreferrer"
                            href="https://www.linkedin.com/in/domhhv"
                            className="text-muted-foreground hover:text-accent-foreground text-[9px] font-medium"
                          >
                            Dom H.
                          </Link>
                        </span>
                        <span className="rounded-full bg-slate-300 px-1 py-px text-[8px] font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-400">
                          <span className="mr-1 inline-block size-1 rounded-full bg-slate-500 align-middle" />
                          Available for hire
                        </span>
                      </div>
                      <Link target="_blank" rel="noopener noreferrer" href="https://github.com/domhhv/smartext">
                        <TooltipButton
                          size="xs"
                          variant="outline"
                          className="h-8 w-8"
                          {...tooltipGroup.getTooltipProps()}
                          tooltipContentProps={{
                            align: 'start',
                          }}
                          tooltip={
                            <div className="flex items-center gap-1">
                              <ExternalLinkIcon className="size-3" />
                              <span>View source code on GitHub</span>
                            </div>
                          }
                        >
                          <GithubIcon className="fill-muted-foreground size-4!" />
                        </TooltipButton>
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </TooltipProvider>
          </div>
        </div>

        {!isAuthenticated && isExpanded && (
          <div className="flex-1 overflow-y-auto p-4">
            <h3 className="scroll-m-20 text-2xl font-semibold tracking-tight">Welcome to Smartext</h3>
            <p className="text-muted-foreground mt-2 text-sm">
              Sign in or create an account to start creating and managing your documents.
            </p>
            <SidebarDirectoryPlaceholder description="Organize your work into documents and nested folders — here's what your directory could look like:" />
          </div>
        )}

        {isAuthenticated && !isExpanded && (
          <div className="mt-2 flex-1 text-center">
            <Button
              size="icon"
              variant="ghost"
              aria-label="New folder"
              onClick={() => {
                openFolderDialog();
              }}
            >
              <FolderPlusIcon />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="New document"
              onClick={() => {
                openDocumentDialog();
              }}
            >
              <FilePlusCornerIcon />
            </Button>
          </div>
        )}

        {isAuthenticated && isExpanded && (
          <>
            <div className="p-4 pb-0">
              <h3 className="scroll-m-20 text-2xl font-semibold tracking-tight">Your directory</h3>
              {isDirectoryEmpty && isDirectoryError && (
                <Alert className="mt-1" variant="destructive">
                  <AlertDescription>Something went wrong while loading your documents and folders</AlertDescription>
                </Alert>
              )}
              {segment === null ? (
                <ButtonGroup className="mt-3 w-full">
                  <Button
                    className="flex-1"
                    onClick={() => {
                      openDocumentDialog();
                    }}
                  >
                    New Document
                  </Button>
                  <ButtonGroupSeparator />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" aria-label="More options for creating items">
                        <ChevronDownIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem
                        className="space-x-2"
                        onClick={() => {
                          openFolderDialog();
                        }}
                      >
                        <FolderPlusIcon />
                        New Folder
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex-col items-start gap-0.5 space-x-0"
                        onClick={() => {
                          setIsImportMarkdownDialogOpen(true);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <UploadIcon />
                          Import Markdown
                        </div>
                        <p className="text-muted-foreground pl-6 text-xs">Select a .md file to create a new document</p>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex-col items-start gap-0.5 space-x-0"
                        onClick={() => {
                          setIsImportNotionDialogOpen(true);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <NotionIcon />
                          Import from Notion
                        </div>
                        <p className="text-muted-foreground pl-6 text-xs">
                          Choose Notion pages to import as new documents
                        </p>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="flex-col items-start gap-0.5 space-x-0"
                        onClick={() => {
                          setIsPasteMarkdownDialogOpen(true);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <ClipboardPasteIcon />
                          Paste Markdown
                        </div>
                        <p className="text-muted-foreground pl-6 text-xs">
                          Paste markdown text to create a new document
                        </p>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </ButtonGroup>
              ) : (
                <Link href="/">
                  <Button variant="outline" className="mt-3 w-full">
                    Go to Editor
                  </Button>
                </Link>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-4 pt-0">
              {isDirectoryEmpty && !isDirectoryError ? (
                <SidebarDirectoryPlaceholder />
              ) : (
                <div className="mt-3">
                  <SidebarDirectoryTree folders={directoryTree.folders} documents={directoryTree.documents} />
                </div>
              )}
            </div>
          </>
        )}

        <div className={cn('border-border pt-2', isExpanded && 'border-t p-3')}>
          {!isLoaded && <Spinner className="mx-auto mb-2 size-6" />}
          <Show when="signed-out">
            <div className="flex flex-col gap-2">
              {isExpanded ? (
                <>
                  <SignInButton>
                    <Button variant="secondary">Log In</Button>
                  </SignInButton>
                  <SignUpButton>
                    <Button>Register</Button>
                  </SignUpButton>
                </>
              ) : (
                <SignInButton mode="modal">
                  <Button size="icon" variant="ghost" aria-label="Log in" className="mx-auto mb-1">
                    <LogInIcon className="size-4" />
                  </Button>
                </SignInButton>
              )}
            </div>
          </Show>
          <Show when="signed-in">
            <div className={cn('flex items-center gap-3', !isExpanded && 'justify-center pb-2')}>
              <UserButton
                userProfileUrl="/account"
                userProfileMode="navigation"
                appearance={{
                  elements: {
                    avatarBox: 'h-8 w-8',
                  },
                }}
              >
                <UserButton.MenuItems>
                  <UserButton.Link label="API Keys" href="/account/api-keys" labelIcon={<KeyIcon size={16} />} />
                </UserButton.MenuItems>
              </UserButton>
              {isExpanded && user && (
                <div className="flex-1 overflow-hidden">
                  <p className="text-foreground truncate text-sm font-medium">{user.fullName}</p>
                  {user.primaryEmailAddress && (
                    <p className="text-muted-foreground truncate text-xs">{user.primaryEmailAddress.emailAddress}</p>
                  )}
                </div>
              )}
            </div>
          </Show>
        </div>
      </aside>

      <ImportMarkdownDialog open={isImportMarkdownDialogOpen} onOpenChange={setIsImportMarkdownDialogOpen} />
      <ImportNotionDialog open={isImportNotionDialogOpen} onOpenChange={setIsImportNotionDialogOpen} />
      <PasteMarkdownDialog open={isPasteMarkdownDialogOpen} onOpenChange={setIsPasteMarkdownDialogOpen} />
    </>
  );
}
