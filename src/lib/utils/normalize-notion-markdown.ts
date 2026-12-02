const QUOTE_TAGS = new Set(['callout', 'quote']);

const UNWRAPPED_TAGS = new Set([
  'callout',
  'column',
  'columns',
  'details',
  'meeting-notes',
  'meeting-notes-section-notes',
  'meeting-notes-section-summary',
  'meeting-notes-section-transcript',
  'quote',
  'summary',
  'synced-block',
  'synced-block-reference',
  'tab',
  'tabs',
  'toggle',
]);

const LINK_TAGS_REGEX = /<(page|database|folder)\b[^>]*\surl="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
const LABELED_MENTION_REGEX = /<mention\b[^>]*\surl="([^"]+)"[^>]*>([\s\S]*?)<\/mention>/g;
const EMPTY_MENTION_REGEX = /<mention\b[^>]*\surl="([^"]+)"[^>]*\/>/g;
const SOURCE_LINK_REGEX = /<(?:bookmark|embed|link-preview)\b[^>]*\s(?:source|url)="([^"]+)"[^>]*\/>/g;
const IMAGE_TAG_REGEX = /<image\b[^>]*\ssource="([^"]+)"[^>]*(?:\/>|>([\s\S]*?)<\/image>)/g;
const ATTACHMENT_TAG_REGEX = /<(file|pdf|video|audio)\b[^>]*(?:\/>|>[\s\S]*?<\/\1>)/g;
const DATE_TAG_REGEX = /<date\b[^>]*\sstart="([^"]+)"[^>]*\/>/g;
const EQUATION_TAG_REGEX = /<equation\b[^>]*>([\s\S]*?)<\/equation>/g;
const INLINE_CODE_TAG_REGEX = /<code>([\s\S]*?)<\/code>/g;
const ADJACENT_FORMAT_TAGS_REGEX = /<\/(b|i|s)><\1>/g;
const FORMAT_TAG_REGEX = /<(b|i|s)>(\s*)([\s\S]*?)(\s*)<\/\1>/g;
const HTML_TABLE_REGEX = /<table\b[^>]*>([\s\S]*?)<\/table>/g;
const TABLE_ROW_REGEX = /<tr\b[^>]*>([\s\S]*?)<\/tr>/g;
const TABLE_CELL_REGEX = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g;
const SELF_CLOSING_LINE_REGEX = /^\s*<[a-z][\w-]*\b[^>]*\/>\s*$/;
const OPENING_TAG_LINE_REGEX = /^\t*<([a-z][\w-]*)\b[^>]*>(.*)$/;
const CLOSING_TAG_LINE_REGEX = /^\t*<\/([a-z][\w-]*)>\s*$/;
const CODE_FENCE_LINE_REGEX = /^\s*(```|~~~)/;

const FORMAT_MARKERS: Record<string, string> = {
  b: '**',
  i: '*',
  s: '~~',
};

function isWebUrl(url: string) {
  return /^https?:\/\//.test(url);
}

function convertHtmlTable(_match: string, tableBody: string) {
  const rows = [...tableBody.matchAll(TABLE_ROW_REGEX)].map(([, rowBody = '']) => {
    return [...rowBody.matchAll(TABLE_CELL_REGEX)].map(([, cell = '']) => {
      return cell
        .replace(/<br\s*\/?>|\s*\n\s*/g, ' ')
        .replace(/\|/g, '\\|')
        .trim();
    });
  });

  const [header, ...body] = rows;

  if (!header) {
    return '';
  }

  const toRow = (cells: string[]) => {
    return `| ${cells.join(' | ')} |`;
  };

  const table = [
    toRow(header),
    toRow(
      header.map(() => {
        return '---';
      })
    ),
    ...body.map(toRow),
  ].join('\n');

  return `\n${table}\n`;
}

function replaceInlineTags(markdown: string) {
  return markdown
    .replace(INLINE_CODE_TAG_REGEX, (_match, code: string) => {
      return code.includes('`') ? code : `\`${code}\``;
    })
    .replace(IMAGE_TAG_REGEX, (_match, source: string, caption = '') => {
      return `![${caption.trim()}](${source})`;
    })
    .replace(LINK_TAGS_REGEX, (_match, _tag, url: string, title: string) => {
      const label = title.trim() || 'Untitled';

      return isWebUrl(url) ? `[${label}](${url})` : label;
    })
    .replace(LABELED_MENTION_REGEX, (_match, url: string, label: string) => {
      return isWebUrl(url) ? `[${label}](${url})` : label;
    })
    .replace(EMPTY_MENTION_REGEX, (_match, url: string) => {
      return isWebUrl(url) ? `[Notion page](${url})` : '';
    })
    .replace(SOURCE_LINK_REGEX, (_match, url: string) => {
      return `[${url}](${url})`;
    })
    .replace(DATE_TAG_REGEX, (_match, start: string) => {
      return start;
    })
    .replace(EQUATION_TAG_REGEX, (_match, equation: string) => {
      return `\`${equation.trim()}\``;
    })
    .replace(HTML_TABLE_REGEX, convertHtmlTable)
    .replace(ADJACENT_FORMAT_TAGS_REGEX, '')
    .replace(FORMAT_TAG_REGEX, (_match, tag: string, leading: string, text: string, trailing: string) => {
      const marker = FORMAT_MARKERS[tag] ?? '';

      return text ? `${leading}${marker}${text}${marker}${trailing}` : `${leading}${trailing}`;
    })
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/?(u|p)>|<span\b[^>]*>|<\/span>/g, '');
}

function mapOutsideCodeFences(markdown: string, transform: (text: string) => string) {
  const chunks: string[] = [];
  let pendingLines: string[] = [];
  let isInsideFence = false;

  for (const line of markdown.split('\n')) {
    const isFenceLine = CODE_FENCE_LINE_REGEX.test(line);

    if (isFenceLine && !isInsideFence) {
      chunks.push(transform(pendingLines.join('\n')));
      pendingLines = [];
    }

    if (isInsideFence || isFenceLine) {
      chunks.push(line);
    } else {
      pendingLines.push(line);
    }

    if (isFenceLine) {
      isInsideFence = !isInsideFence;
    }
  }

  chunks.push(transform(pendingLines.join('\n')));

  return chunks.join('\n');
}

/**
 * Converts Notion-flavored Markdown (v2) into the plain Markdown that the editor's transformers understand.
 * Block tags are unwrapped and their tab-indented children are dedented; callouts and quotes become blockquotes.
 */
export default function normalizeNotionMarkdown(notionMarkdown: string) {
  let attachmentCount = 0;
  let unsupportedBlockCount = 0;

  const markdown = mapOutsideCodeFences(notionMarkdown, (text) => {
    return replaceInlineTags(
      text.replace(ATTACHMENT_TAG_REGEX, () => {
        attachmentCount += 1;

        return '';
      })
    );
  });

  const openTags: string[] = [];
  const lines: string[] = [];
  let isInsideFence = false;

  for (const line of markdown.split('\n')) {
    if (isInsideFence || CODE_FENCE_LINE_REGEX.test(line)) {
      const quotePrefix = '> '.repeat(
        openTags.filter((tag) => {
          return QUOTE_TAGS.has(tag);
        }).length
      );

      if (CODE_FENCE_LINE_REGEX.test(line)) {
        isInsideFence = !isInsideFence;
      }

      lines.push(`${quotePrefix}${line.replace(new RegExp(`^\\t{0,${openTags.length}}`), '')}`);
      continue;
    }

    const closingTag = line.match(CLOSING_TAG_LINE_REGEX)?.[1];

    if (closingTag && UNWRAPPED_TAGS.has(closingTag)) {
      openTags.splice(openTags.lastIndexOf(closingTag), 1);
      continue;
    }

    const quoteDepth = openTags.filter((tag) => {
      return QUOTE_TAGS.has(tag);
    }).length;
    const prefix = '> '.repeat(quoteDepth);
    const dedentedLine = line.replace(new RegExp(`^\\t{0,${openTags.length}}`), '');
    const [, openingTag, rest = ''] = dedentedLine.match(OPENING_TAG_LINE_REGEX) ?? [];

    if (openingTag && UNWRAPPED_TAGS.has(openingTag)) {
      const closingTagSuffix = `</${openingTag}>`;
      const isSingleLine = rest.trimEnd().endsWith(closingTagSuffix);
      const content = isSingleLine ? rest.trimEnd().slice(0, -closingTagSuffix.length) : rest;
      const contentPrefix = QUOTE_TAGS.has(openingTag) ? `${prefix}> ` : prefix;

      if (content.trim()) {
        lines.push(`${contentPrefix}${content.trim()}`);
      }

      if (!isSingleLine) {
        openTags.push(openingTag);
      }

      continue;
    }

    if (SELF_CLOSING_LINE_REGEX.test(dedentedLine)) {
      if (!/^\s*<(empty-block|p|table-of-contents)\b/.test(dedentedLine)) {
        unsupportedBlockCount += 1;
      }

      lines.push(prefix.trimEnd());
      continue;
    }

    lines.push(dedentedLine ? `${prefix}${dedentedLine}` : prefix.trimEnd());
  }

  const warnings: string[] = [];

  if (attachmentCount > 0) {
    warnings.push(`${attachmentCount} file attachment(s) were skipped`);
  }

  if (unsupportedBlockCount > 0) {
    warnings.push(`${unsupportedBlockCount} unsupported block(s) were skipped`);
  }

  return {
    warnings,
    markdown: lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  };
}
