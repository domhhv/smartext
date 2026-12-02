const CODE_FENCE_LINE_REGEX = /^\s*(```|~~~)/;
const INLINE_CODE_REGEX = /`[^`\n]*`/g;
const PLACEHOLDER_REGEX = /(\d+)/g;

type MapMarkdownOutsideCodeOptions = {
  skipInlineCode?: boolean;
};

function maskCodeFences(markdown: string, maskedCode: string[]) {
  const lines: string[] = [];
  let fenceLines: string[] | null = null;

  for (const line of markdown.split('\n')) {
    const isFenceLine = CODE_FENCE_LINE_REGEX.test(line);

    if (fenceLines) {
      fenceLines.push(line);

      if (isFenceLine) {
        lines.push(`${maskedCode.push(fenceLines.join('\n')) - 1}`);
        fenceLines = null;
      }
    } else if (isFenceLine) {
      fenceLines = [line];
    } else {
      lines.push(line);
    }
  }

  if (fenceLines) {
    lines.push(`${maskedCode.push(fenceLines.join('\n')) - 1}`);
  }

  return lines.join('\n');
}

/**
 * Applies a text transform to Markdown while leaving fenced code blocks (and optionally inline code spans) untouched.
 * Code is swapped for placeholders during the transform, so constructs around it, like links with code text, still match.
 */
export default function mapMarkdownOutsideCode(
  markdown: string,
  transform: (text: string) => string,
  { skipInlineCode = false }: MapMarkdownOutsideCodeOptions = {}
) {
  const maskedCode: string[] = [];
  let maskedMarkdown = maskCodeFences(markdown, maskedCode);

  if (skipInlineCode) {
    maskedMarkdown = maskedMarkdown.replace(INLINE_CODE_REGEX, (code) => {
      return `${maskedCode.push(code) - 1}`;
    });
  }

  return transform(maskedMarkdown).replace(PLACEHOLDER_REGEX, (placeholder, index: string) => {
    return maskedCode[Number(index)] ?? placeholder;
  });
}
