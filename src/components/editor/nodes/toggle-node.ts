import { mergeRegister, $findMatchingParent } from '@lexical/utils';
import {
  ElementNode,
  $isRootNode,
  type Spread,
  type NodeKey,
  $getSelection,
  $isElementNode,
  setDOMUnmanaged,
  $isParagraphNode,
  type LexicalNode,
  $isRangeSelection,
  type LexicalEditor,
  $createParagraphNode,
  type DOMExportOutput,
  type DOMConversionMap,
  type LexicalUpdateJSON,
  type SerializedElementNode,
} from 'lexical';

type SerializedToggleContainerNode = Spread<{ open: boolean }, SerializedElementNode>;

export class ToggleContainerNode extends ElementNode {
  __open: boolean;

  static getType() {
    return 'toggle-container';
  }

  static clone(node: ToggleContainerNode) {
    return new ToggleContainerNode(node.__open, node.__key);
  }

  static importJSON(serializedNode: SerializedToggleContainerNode) {
    return $createToggleContainerNode(serializedNode.open).updateFromJSON(serializedNode);
  }

  static importDOM(): DOMConversionMap {
    return {
      details: () => {
        return {
          priority: 1,
          conversion: (element: HTMLElement) => {
            return { node: $createToggleContainerNode(element.hasAttribute('open')) };
          },
        };
      },
    };
  }

  constructor(open = true, key?: NodeKey) {
    super(key);
    this.__open = open;
  }

  createDOM(_config: unknown, editor: LexicalEditor) {
    const dom = document.createElement('div');
    dom.className = 'editor-toggle';
    dom.dataset.open = String(this.__open);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'editor-toggle-button';
    button.contentEditable = 'false';
    button.setAttribute('aria-label', 'Toggle content');
    button.setAttribute('aria-expanded', String(this.__open));
    button.setAttribute('aria-keyshortcuts', 'Meta+Enter Control+Enter');
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    button.addEventListener('keydown', (event) => {
      event.stopPropagation();
    });
    button.addEventListener('click', () => {
      editor.update(() => {
        this.getLatest().toggleOpen();
      });
    });
    setDOMUnmanaged(button);
    dom.append(button);

    return dom;
  }

  getDOMSlot(element: HTMLElement) {
    return super.getDOMSlot(element).withAfter(element.querySelector(':scope > .editor-toggle-button'));
  }

  updateDOM(prevNode: ToggleContainerNode, dom: HTMLElement) {
    if (prevNode.__open !== this.__open) {
      dom.dataset.open = String(this.__open);
      dom.querySelector(':scope > .editor-toggle-button')?.setAttribute('aria-expanded', String(this.__open));
    }

    return false;
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('details');

    if (this.__open) {
      element.setAttribute('open', '');
    }

    return { element };
  }

  updateFromJSON(serializedNode: LexicalUpdateJSON<SerializedToggleContainerNode>) {
    return super.updateFromJSON(serializedNode).setOpen(serializedNode.open);
  }

  exportJSON(): SerializedToggleContainerNode {
    return { ...super.exportJSON(), open: this.getOpen() };
  }

  getOpen() {
    return this.getLatest().__open;
  }

  setOpen(open: boolean) {
    const writable = this.getWritable();
    writable.__open = open;

    return writable;
  }

  /**
   * Collapsing moves a caret inside the content to the title, so it never ends up in hidden text.
   */
  toggleOpen() {
    const container = this.setOpen(!this.getOpen());
    const selection = $getSelection();
    const [title, content] = container.getChildren();

    if (!container.getOpen() && $isRangeSelection(selection) && $isToggleTitleNode(title)) {
      const isInsideContent = [selection.anchor, selection.focus].some((point) => {
        return $findMatchingParent(point.getNode(), (node) => {
          return node.is(content);
        });
      });

      if (isInsideContent) {
        title.selectEnd();
      }
    }

    return container;
  }
}

export class ToggleTitleNode extends ElementNode {
  static getType() {
    return 'toggle-title';
  }

  static clone(node: ToggleTitleNode) {
    return new ToggleTitleNode(node.__key);
  }

  static importJSON(serializedNode: SerializedElementNode) {
    return $createToggleTitleNode().updateFromJSON(serializedNode);
  }

  static importDOM(): DOMConversionMap {
    return {
      summary: () => {
        return {
          priority: 1,
          conversion: () => {
            return { node: $createToggleTitleNode() };
          },
        };
      },
    };
  }

  createDOM() {
    const dom = document.createElement('div');
    dom.className = 'editor-toggle-title';

    return dom;
  }

  updateDOM() {
    return false;
  }

  exportDOM(): DOMExportOutput {
    return { element: document.createElement('summary') };
  }

  insertNewAfter(_selection: unknown, restoreSelection = true) {
    const container = this.getParent();
    const paragraph = $createParagraphNode();

    if (!$isToggleContainerNode(container)) {
      this.insertAfter(paragraph, restoreSelection);

      return paragraph;
    }

    const content = this.getNextSibling();

    if (container.getOpen() && $isToggleContentNode(content)) {
      const firstChild = content.getFirstChild();

      if ($isParagraphNode(firstChild) && firstChild.isEmpty()) {
        return firstChild;
      }

      if (firstChild) {
        firstChild.insertBefore(paragraph, restoreSelection);
      } else {
        content.append(paragraph);
      }

      return paragraph;
    }

    container.insertAfter(paragraph, restoreSelection);

    return paragraph;
  }
}

export class ToggleContentNode extends ElementNode {
  static getType() {
    return 'toggle-content';
  }

  static clone(node: ToggleContentNode) {
    return new ToggleContentNode(node.__key);
  }

  static importJSON(serializedNode: SerializedElementNode) {
    return $createToggleContentNode().updateFromJSON(serializedNode);
  }

  static importDOM(): DOMConversionMap {
    return {
      div: (element: HTMLElement) => {
        if (!element.hasAttribute('data-lexical-toggle-content')) {
          return null;
        }

        return {
          priority: 2,
          conversion: () => {
            return { node: $createToggleContentNode() };
          },
        };
      },
    };
  }

  createDOM() {
    const dom = document.createElement('div');
    dom.className = 'editor-toggle-content';

    return dom;
  }

  updateDOM() {
    return false;
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('div');
    element.setAttribute('data-lexical-toggle-content', 'true');

    return { element };
  }

  isShadowRoot() {
    return true;
  }

  canIndent() {
    return false;
  }
}

export function $createToggleContainerNode(open = true) {
  return new ToggleContainerNode(open);
}

export function $createToggleTitleNode() {
  return new ToggleTitleNode();
}

export function $createToggleContentNode() {
  return new ToggleContentNode();
}

export function $createToggleNode({ open = true, title = [] }: { open?: boolean; title?: LexicalNode[] } = {}) {
  const titleNode = $createToggleTitleNode().append(...title);
  const contentNode = $createToggleContentNode().append($createParagraphNode());

  return $createToggleContainerNode(open).append(titleNode, contentNode);
}

export function $isToggleContainerNode(node: LexicalNode | null | undefined): node is ToggleContainerNode {
  return node instanceof ToggleContainerNode;
}

export function $isToggleTitleNode(node: LexicalNode | null | undefined): node is ToggleTitleNode {
  return node instanceof ToggleTitleNode;
}

export function $isToggleContentNode(node: LexicalNode | null | undefined): node is ToggleContentNode {
  return node instanceof ToggleContentNode;
}

/**
 * Replaces a toggle with its blocks: the title becomes a paragraph and the content's blocks follow it.
 * Returns the paragraph made from the title.
 */
export function $unwrapToggleContainerNode(container: ToggleContainerNode) {
  let titleParagraph: ElementNode | null = null;

  for (const child of container.getChildren()) {
    if ($isToggleTitleNode(child)) {
      titleParagraph = $createParagraphNode().append(...child.getChildren());
      container.insertBefore(titleParagraph);
    } else if ($isToggleContentNode(child)) {
      for (const block of child.getChildren()) {
        container.insertBefore(block);
      }
    } else if ($isElementNode(child)) {
      container.insertBefore(child);
    }
  }

  container.remove();

  return titleParagraph;
}

/**
 * Keeps toggles well formed: a container holds exactly a title and a content node, titles and contents never live
 * outside a container, content is never empty, and a toggle is never the last block of the document so the caret can
 * always leave it.
 */
export function registerToggleTransforms(editor: LexicalEditor) {
  return mergeRegister(
    editor.registerNodeTransform(ToggleContainerNode, (node) => {
      const [title, content, ...rest] = node.getChildren();

      if (!$isToggleTitleNode(title) || !$isToggleContentNode(content) || rest.length > 0) {
        $unwrapToggleContainerNode(node);

        return;
      }

      if ($isRootNode(node.getParent()) && node.getNextSibling() === null) {
        node.insertAfter($createParagraphNode());
      }
    }),
    editor.registerNodeTransform(ToggleTitleNode, (node) => {
      if (!$isToggleContainerNode(node.getParent())) {
        node.replace($createParagraphNode().append(...node.getChildren()));
      }
    }),
    editor.registerNodeTransform(ToggleContentNode, (node) => {
      if (!$isToggleContainerNode(node.getParent())) {
        for (const block of node.getChildren()) {
          node.insertBefore(block);
        }

        node.remove();

        return;
      }

      if (node.isEmpty()) {
        node.append($createParagraphNode());
      }
    })
  );
}
