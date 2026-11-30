import 'server-only';
import { Client } from '@notionhq/client';

import NOTION from '@/lib/constants/notion';

export default function createNotionOAuthClient() {
  return new Client({ notionVersion: NOTION.API_VERSION });
}
