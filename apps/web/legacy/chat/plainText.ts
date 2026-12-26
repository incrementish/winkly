import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

// What the box holds as the words that are sent: line breaks as they are, and each mention with its "@".
export function plainText(doc: Node, includeGifUrls = true): string {
  return doc.textBetween(0, doc.content.size, "\n", (leaf) =>
    leaf.type.name === "hardBreak"
      ? "\n"
      : leaf.type.name === "mention"
        ? `@${leaf.attrs.label}`
        : leaf.type.name === "gif" || leaf.type.name === "youtube"
          ? includeGifUrls
            ? `\n${leaf.attrs.src}\n`
            : "\n"
          : "",
  );
}

export function withinMessageLimit(
  transaction: Transaction,
  max: number,
): boolean {
  return (
    !transaction.docChanged ||
    plainText(transaction.doc).length <= max ||
    plainText(transaction.doc).length <= plainText(transaction.before).length
  );
}
