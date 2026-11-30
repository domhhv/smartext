import { type CamelCasedPropertiesDeep } from 'type-fest';

import type { Tables, TablesInsert, TablesUpdate } from '@db-types';

export type FileItem = CamelCasedPropertiesDeep<Tables<'files'>>;

export type FilesInsert = CamelCasedPropertiesDeep<TablesInsert<'files'>>;

export type FilesUpdate = CamelCasedPropertiesDeep<TablesUpdate<'files'>>;
