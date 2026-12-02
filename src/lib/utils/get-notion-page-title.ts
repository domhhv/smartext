import type { PageObjectResponse } from '@notionhq/client';

export default function getNotionPageTitle(page: PageObjectResponse) {
  const titleProperty = Object.values(page.properties).find((property) => {
    return property.type === 'title';
  });

  const title =
    titleProperty?.type === 'title'
      ? titleProperty.title
          .map(({ plain_text }) => {
            return plain_text;
          })
          .join('')
          .trim()
      : '';

  return title || 'Untitled';
}
