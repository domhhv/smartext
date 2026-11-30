import 'server-only';

export default function getNotionOAuthCredentials() {
  const clientId = process.env.NOTION_CLIENT_ID;
  const clientSecret = process.env.NOTION_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('NOTION_CLIENT_ID and NOTION_CLIENT_SECRET are required');
  }

  return { clientId, clientSecret };
}
