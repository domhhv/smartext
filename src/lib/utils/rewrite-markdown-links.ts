import mapMarkdownOutsideCode from '@/lib/utils/map-markdown-outside-code';

const MARKDOWN_LINK_REGEX = /(?<!!)\[([^\]]*)\]\(<?([^)\s>]+)>?\)/g;

export default function rewriteMarkdownLinks(markdown: string, resolveUrl: (url: string) => string | null) {
  return mapMarkdownOutsideCode(
    markdown,
    (text) => {
      return text.replace(MARKDOWN_LINK_REGEX, (match, label: string, url: string) => {
        const resolvedUrl = resolveUrl(url);

        return resolvedUrl ? `[${label}](${resolvedUrl})` : match;
      });
    },
    { skipInlineCode: true }
  );
}
