import 'server-only';

import NOTION from '@/lib/constants/notion';

export default function getNotionRedirectUri(origin: string) {
  return process.env.NOTION_REDIRECT_URI || new URL(NOTION.CALLBACK_PATH, origin).toString();
}
