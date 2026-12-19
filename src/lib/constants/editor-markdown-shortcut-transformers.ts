import { QUOTE, type ElementTransformer } from '@lexical/markdown';
import { QuoteNode, $createQuoteNode } from '@lexical/rich-text';

import {
  ToggleTitleNode,
  ToggleContentNode,
  $createToggleNode,
  $isToggleTitleNode,
  ToggleContainerNode,
} from '@/components/editor/nodes/toggle-node';
import ENHANCED_LEXICAL_TRANSFORMERS from '@/lib/constants/enhanced-lexical-transformers';

const TOGGLE_SHORTCUT: ElementTransformer = {
  dependencies: [ToggleContainerNode, ToggleTitleNode, ToggleContentNode],
  regExp: /^>\s/,
  type: 'element',
  export: () => {
    return null;
  },
  replace: (parentNode, children, _match, isImport) => {
    if (isImport) {
      return false;
    }

    const toggleNode = $createToggleNode({ title: children });

    parentNode.replace(toggleNode);

    const titleNode = toggleNode.getFirstChild();

    if ($isToggleTitleNode(titleNode)) {
      titleNode.selectStart();
    }
  },
};

const QUOTE_SHORTCUT: ElementTransformer = {
  dependencies: [QuoteNode],
  regExp: /^"\s/,
  type: 'element',
  export: () => {
    return null;
  },
  replace: (parentNode, children, _match, isImport) => {
    if (isImport) {
      return false;
    }

    const quoteNode = $createQuoteNode().append(...children);

    parentNode.replace(quoteNode);
    quoteNode.selectStart();
  },
};

/**
 * Typing shortcuts follow Notion: "> " starts a toggle and '" ' starts a quote. Imported Markdown keeps standard
 * syntax, so "> text" still becomes a quote there.
 */
const EDITOR_MARKDOWN_SHORTCUT_TRANSFORMERS = [
  TOGGLE_SHORTCUT,
  QUOTE_SHORTCUT,
  ...ENHANCED_LEXICAL_TRANSFORMERS.filter((transformer) => {
    return transformer !== QUOTE;
  }),
];

export default EDITOR_MARKDOWN_SHORTCUT_TRANSFORMERS;
