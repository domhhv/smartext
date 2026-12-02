import { buildEditorFromExtensions } from '@lexical/extension';
import { HeadlessExtension } from '@lexical/headless/HeadlessExtension';
import { $convertFromMarkdownString } from '@lexical/markdown';
import { defineExtension } from 'lexical';

import LEXICAL_EDITOR_EXTENSION from '@/lib/constants/editor-extension';
import ENHANCED_LEXICAL_TRANSFORMERS from '@/lib/constants/enhanced-lexical-transformers';

const MARKDOWN_CONVERSION_EXTENSION = defineExtension({
  dependencies: [LEXICAL_EDITOR_EXTENSION, HeadlessExtension],
  name: 'MarkdownConversion',
  onError: (error) => {
    throw error;
  },
});

export default function convertMarkdownToEditorState(markdown: string) {
  const editor = buildEditorFromExtensions(MARKDOWN_CONVERSION_EXTENSION);

  try {
    editor.update(
      () => {
        $convertFromMarkdownString(markdown, ENHANCED_LEXICAL_TRANSFORMERS, undefined, true);
      },
      { discrete: true }
    );

    const editorState = editor.getEditorState();

    return JSON.stringify(
      editorState.read(
        () => {
          return editorState.toJSON();
        },
        { editor }
      )
    );
  } finally {
    editor.dispose();
  }
}
