import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister, $findMatchingParent } from '@lexical/utils';
import {
  $getSelection,
  isModifierMatch,
  CONTROL_OR_META,
  KEY_DOWN_COMMAND,
  type LexicalNode,
  $isParagraphNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  COMMAND_PRIORITY_LOW,
  KEY_BACKSPACE_COMMAND,
  COMMAND_PRIORITY_EDITOR,
} from 'lexical';
import * as React from 'react';

import {
  $createToggleNode,
  $isToggleTitleNode,
  $isToggleContainerNode,
  $unwrapToggleContainerNode,
} from '@/components/editor/nodes/toggle-node';
import INSERT_TOGGLE_COMMAND from '@/lib/constants/editor-insert-toggle-command';
import { $findTopLevelElement } from '@/lib/utils/editor-helpers';

function $insertToggle() {
  const selection = $getSelection();

  if (!$isRangeSelection(selection)) {
    return false;
  }

  const block = $findTopLevelElement(selection.anchor.getNode());
  const isParagraph = $isParagraphNode(block);
  const toggleNode = $createToggleNode({ title: isParagraph ? block.getChildren() : [] });

  if ($isRootOrShadowRoot(block)) {
    block.append(toggleNode);
  } else if (isParagraph) {
    block.replace(toggleNode);
  } else {
    block.insertAfter(toggleNode);
  }

  const titleNode = toggleNode.getFirstChild();

  if ($isToggleTitleNode(titleNode)) {
    titleNode.selectEnd();
  }

  return true;
}

function $unwrapToggleOnBackspaceAtTitleStart(event: KeyboardEvent | null) {
  const selection = $getSelection();

  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.offset !== 0) {
    return false;
  }

  let node: LexicalNode | null = selection.anchor.getNode();

  while (node && !$isToggleTitleNode(node) && node.getPreviousSibling() === null) {
    node = node.getParent();
  }

  const containerNode = node?.getParent();

  if (!$isToggleTitleNode(node) || !$isToggleContainerNode(containerNode)) {
    return false;
  }

  event?.preventDefault();
  $unwrapToggleContainerNode(containerNode)?.selectStart();

  return true;
}

function $toggleOpenOnShortcut(event: KeyboardEvent) {
  const selection = $getSelection();

  if (event.key !== 'Enter' || !isModifierMatch(event, CONTROL_OR_META) || !$isRangeSelection(selection)) {
    return false;
  }

  const containerNode = $findMatchingParent(selection.anchor.getNode(), $isToggleContainerNode);

  if (!containerNode) {
    return false;
  }

  event.preventDefault();
  containerNode.toggleOpen();

  return true;
}

export default function TogglePlugin() {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    return mergeRegister(
      editor.registerCommand(INSERT_TOGGLE_COMMAND, $insertToggle, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(KEY_DOWN_COMMAND, $toggleOpenOnShortcut, COMMAND_PRIORITY_LOW),
      editor.registerCommand(KEY_BACKSPACE_COMMAND, $unwrapToggleOnBackspaceAtTitleStart, COMMAND_PRIORITY_LOW)
    );
  }, [editor]);

  return null;
}
