import 'server-only';
import { Client } from '@notionhq/client';

import NOTION from '@/lib/constants/notion';

export default function createNotionClient(accessToken: string) {
  return new Client({ auth: accessToken, notionVersion: NOTION.API_VERSION });
}
