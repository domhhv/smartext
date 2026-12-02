import { mergeRegister } from '@lexical/utils';
import {
  ElementNode,
  $isRootNode,
  type Spread,
  type NodeKey,
  $isElementNode,
  $isParagraphNode,
  type LexicalNode,
  type LexicalEditor,
  $createParagraphNode,
  type DOMExportOutput,
  type DOMConversionMap,
  type LexicalUpdateJSON,
  type SerializedElementNode,
} from 'lexical';

const TOGGLE_ICON_HIT_AREA_PX = 24;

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

  createDOM() {
    const dom = document.createElement('div');
    dom.className = 'editor-toggle';
    dom.dataset.open = String(this.__open);

    return dom;
  }

  updateDOM(prevNode: ToggleContainerNode, dom: HTMLElement) {
    if (prevNode.__open !== this.__open) {
      dom.dataset.open = String(this.__open);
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

  toggleOpen() {
    return this.setOpen(!this.getOpen());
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

  createDOM(_config: unknown, editor: LexicalEditor) {
    const dom = document.createElement('div');
    dom.className = 'editor-toggle-title';

    dom.addEventListener('click', (event) => {
      const isIconClick =
        event.target === dom && event.clientX - dom.getBoundingClientRect().left <= TOGGLE_ICON_HIT_AREA_PX;

      if (!isIconClick) {
        return;
      }

      event.preventDefault();
      editor.update(() => {
        const container = this.getLatest().getParent();

        if ($isToggleContainerNode(container)) {
          container.toggleOpen();
        }
      });
    });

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
