type SerializedNodeWithLinks = {
  children?: SerializedNodeWithLinks[];
  url?: unknown;
};

export default function rewriteEditorStateLinks(
  serializedEditorState: string,
  resolveUrl: (url: string) => string | null
) {
  const editorState = JSON.parse(serializedEditorState) as { root?: SerializedNodeWithLinks };
  let hasChanges = false;

  function visit(node: SerializedNodeWithLinks) {
    if (typeof node.url === 'string') {
      const resolvedUrl = resolveUrl(node.url);

      if (resolvedUrl && resolvedUrl !== node.url) {
        node.url = resolvedUrl;
        hasChanges = true;
      }
    }

    node.children?.forEach(visit);
  }

  if (editorState.root) {
    visit(editorState.root);
  }

  return hasChanges ? JSON.stringify(editorState) : null;
}
