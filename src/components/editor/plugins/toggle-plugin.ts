import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import {
  $getSelection,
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

  const anchorNode = selection.anchor.getNode();
  const titleNode = $isToggleTitleNode(anchorNode) ? anchorNode : anchorNode.getParent();
  const isAtTitleStart = anchorNode === titleNode || anchorNode.getPreviousSibling() === null;
  const containerNode = titleNode?.getParent();

  if (!$isToggleTitleNode(titleNode) || !isAtTitleStart || !$isToggleContainerNode(containerNode)) {
    return false;
  }

  event?.preventDefault();
  $unwrapToggleContainerNode(containerNode)?.selectStart();

  return true;
}

export default function TogglePlugin() {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    return mergeRegister(
      editor.registerCommand(INSERT_TOGGLE_COMMAND, $insertToggle, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(KEY_BACKSPACE_COMMAND, $unwrapToggleOnBackspaceAtTitleStart, COMMAND_PRIORITY_LOW)
    );
  }, [editor]);

  return null;
}
