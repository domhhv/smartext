import type { Enums } from '@db-types';

export type ImportSourceType = Enums<'file_source_type'>;

export type ImportedDocument = {
  markdown: string;
  replaceExisting: boolean;
  sourceId: string;
  sourceUpdatedAt: string | null;
  title: string;
  warnings: string[];
};

export type ImportSource = {
  type: ImportSourceType;
  getLinkedSourceId: (url: string) => string | null;
  getLinkFragment: (sourceId: string) => string;
  isTrustedAssetUrl: (url: string) => boolean;
};

export type ImportedFileSummary = {
  id: string;
  name: string;
  replaced: boolean;
  updatedAt: string | null;
};

export type ImportResult = {
  files: ImportedFileSummary[];
  warnings: string[];
};
