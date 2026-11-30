import type { FileItem } from '@/lib/models/file.model';

export type FolderNode = FileItem & {
  documents: FileItem[];
  subfolders: FolderNode[];
};

export type DirectoryTree = {
  documents: FileItem[];
  folders: FolderNode[];
};

export default function buildDirectoryTree(folders: FileItem[], documents: FileItem[]): DirectoryTree {
  const nodesById = new Map<string, FolderNode>(
    folders.map((folder) => {
      return [folder.id, { ...folder, documents: [], subfolders: [] }];
    })
  );

  const rootFolders: FolderNode[] = [];

  for (const node of nodesById.values()) {
    const parent = node.parentId ? nodesById.get(node.parentId) : undefined;

    if (parent) {
      parent.subfolders.push(node);
    } else {
      rootFolders.push(node);
    }
  }

  const rootDocuments: FileItem[] = [];

  for (const document of documents) {
    const parent = document.parentId ? nodesById.get(document.parentId) : undefined;

    if (parent) {
      parent.documents.push(document);
    } else {
      rootDocuments.push(document);
    }
  }

  return { documents: rootDocuments, folders: rootFolders };
}
