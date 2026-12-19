import { $isListNode, $createListNode, $isListItemNode, type ListItemNode } from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isTextNode, HISTORIC_TAG, $getSelection, $isRangeSelection, COLLABORATION_TAG } from 'lexical';
import * as React from 'react';

const CHECK_LIST_SHORTCUT_REGEX = /^\[\]$|^\[( |x)\]\s$/i;

function $getShortcutListItem() {
  const selection = $getSelection();

  if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
    return null;
  }

  const anchorNode = selection.anchor.getNode();
  const listItem = anchorNode.getParent();
  const list = listItem?.getParent();

  const isShortcut =
    $isTextNode(anchorNode) &&
    selection.anchor.offset === anchorNode.getTextContentSize() &&
    CHECK_LIST_SHORTCUT_REGEX.test(anchorNode.getTextContent()) &&
    $isListItemNode(listItem) &&
    listItem.getChildrenSize() === 1 &&
    $isListNode(list) &&
    list.getListType() === 'bullet';

  return isShortcut ? { anchorNode, list, listItem } : null;
}

function $convertToCheckListItem(listItem: ListItemNode, checked: boolean) {
  const list = listItem.getParent();

  if (!$isListNode(list)) {
    return;
  }

  if (list.getChildrenSize() === 1) {
    list.setListType('check');
  } else {
    const followingItems = listItem.getNextSiblings();
    const checkList = $createListNode('check');

    list.insertAfter(checkList);
    checkList.append(listItem);

    if (followingItems.length > 0) {
      checkList.insertAfter($createListNode('bullet').append(...followingItems));
    }
  }

  listItem.setChecked(checked);
  listItem.selectStart();
}

/**
 * Turns a bullet item into a checklist item when "[]" (or "[ ] " / "[x] ") is typed into it, the way Notion does after
 * "- " has already started a bullet list.
 */
export default function CheckListShortcutPlugin() {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    return editor.registerUpdateListener(({ dirtyLeaves, editorState, tags }) => {
      if (tags.has(HISTORIC_TAG) || tags.has(COLLABORATION_TAG) || editor.isComposing()) {
        return;
      }

      const shouldConvert = editorState.read(() => {
        const shortcut = $getShortcutListItem();

        return shortcut !== null && dirtyLeaves.has(shortcut.anchorNode.getKey());
      });

      if (!shouldConvert) {
        return;
      }

      editor.update(() => {
        const shortcut = $getShortcutListItem();

        if (!shortcut) {
          return;
        }

        const checked = shortcut.anchorNode.getTextContent().toLowerCase().includes('x');

        shortcut.anchorNode.remove();
        $convertToCheckListItem(shortcut.listItem, checked);
      });
    });
  }, [editor]);

  return null;
}
