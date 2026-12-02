import type { Enums } from '@db-types';

export type ImportSourceType = Enums<'file_source_type'>;

export type ImportedDocument = {
  markdown: string;
  sourceId: string;
  sourceUpdatedAt: string | null;
  title: string;
  warnings: string[];
};

export type ImportSource = {
  type: ImportSourceType;
  getLinkedSourceId: (url: string) => string | null;
};

export type ImportedFileSummary = {
  id: string;
  name: string;
};

export type ImportResult = {
  files: ImportedFileSummary[];
  warnings: string[];
};
