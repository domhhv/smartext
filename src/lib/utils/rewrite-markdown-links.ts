const MARKDOWN_LINK_REGEX = /(?<!!)\[([^\]]*)\]\(<?([^)\s>]+)>?\)/g;

export default function rewriteMarkdownLinks(markdown: string, resolveUrl: (url: string) => string | null) {
  return markdown.replace(MARKDOWN_LINK_REGEX, (match, text: string, url: string) => {
    const resolvedUrl = resolveUrl(url);

    return resolvedUrl ? `[${text}](${resolvedUrl})` : match;
  });
}
