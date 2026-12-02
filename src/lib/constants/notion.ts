const NOTION = Object.freeze({
  API_VERSION: '2026-03-11',
  AUTHORIZE_URL: 'https://api.notion.com/v1/oauth/authorize',
  CALLBACK_PATH: '/api/notion/callback',
  INTEGRATIONS_PAGE_PATH: '/account/integrations',
  MAX_PAGES_PER_IMPORT: 20,
  MAX_PAGES_WITH_SUBPAGES: 100,
  OAUTH_STATE_COOKIE: 'notion_oauth_state',
  OAUTH_STATE_COOKIE_PATH: '/api/notion',
  OAUTH_STATE_MAX_AGE_SECONDS: 600,
});

export default NOTION;
