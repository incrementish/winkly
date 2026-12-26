import { Extension, mergeAttributes, type JSONContent } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import HardBreak from "@tiptap/extension-hard-break";
import Mention from "@tiptap/extension-mention";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, useEditor } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import type { SuggestionProps } from "@tiptap/suggestion";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Partner } from "../../../../../legacy/chat/direct";
import { gifOf } from "../../../../../legacy/chat/gifs";
import {
  plainText,
  withinMessageLimit,
} from "../../../../../legacy/chat/plainText";
import { youtubeUrl } from "../../../../../legacy/chat/youtube";
import { GifAttachment } from "../../../../../legacy/components/AttachedGif";
import { YouTubeAttachment } from "../../../../../legacy/components/AttachedYouTube";
import {
  MAX_NAME_LENGTH,
  mentionLabel,
  splitMentions,
  suggestMentions,
} from "../../../../../legacy/chat/mentions";
import { isTouchScreen } from "../../../../../legacy/touch";

type Choice = { id: string; label: string };
const PrototypeYouTubeAttachment = YouTubeAttachment.extend({
  parseHTML() {
    return [
      {
        tag: 'span[data-type="youtube"]',
        getAttrs: (element) => {
          const src = youtubeUrl(element.getAttribute("data-src") ?? "");
          return src ? { src } : false;
        },
      },
    ];
  },
  renderHTML({ node }) {
    return ["span", { "data-type": "youtube", "data-src": node.attrs.src }];
  },
});

export type PrototypeMessageInputHandle = {
  insertEmoji: (emoji: string) => void;
  insertAttachment: (type: "gif" | "youtube", url: string) => void;
  focus: () => void;
};

function documentFor(text: string, people: Partner[]): JSONContent {
  const content: JSONContent[] = [];
  function appendText(value: string) {
    value.split("\n").forEach((line, index) => {
      if (index) content.push({ type: "hardBreak" });
      content.push(
        ...splitMentions(line, people).map((piece): JSONContent =>
          typeof piece === "string"
            ? { type: "text", text: piece }
            : {
                type: "mention",
                attrs: {
                  id: piece.mention.guestId,
                  label: mentionLabel(piece.mention, people),
                },
              },
        ),
      );
    });
  }

  let cursor = 0;
  for (const match of text.matchAll(/(?<=\n)[^\n]+(?=\n)/g)) {
    const url = match[0];
    const gif = gifOf(url);
    const youtube = gif ? null : youtubeUrl(url);
    if ((!gif && !youtube) || match.index - 1 < cursor) continue;
    appendText(text.slice(cursor, match.index - 1));
    content.push({
      type: gif ? "gif" : "youtube",
      attrs: { src: gif ?? youtube },
    });
    cursor = match.index + url.length + 1;
  }
  appendText(text.slice(cursor));

  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content,
      },
    ],
  };
}

export const PrototypeMessageInput = forwardRef<
  PrototypeMessageInputHandle,
  {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    people: Partner[];
    labelForPerson?: (id: string) => string;
    disabled?: boolean;
    maxLength?: number;
  }
>(function PrototypeMessageInput(
  {
    value,
    onChange,
    placeholder,
    people,
    labelForPerson,
    disabled = false,
    maxLength,
  },
  ref,
) {
  const { t } = useTranslation("prototype");
  const [suggestion, setSuggestion] = useState<SuggestionProps<
    Partner,
    Choice
  > | null>(null);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const matches = suggestion ? suggestMentions(people, suggestion.query) : [];
  const latest = useRef({
    people,
    onChange,
    suggestion,
    active,
    matches,
    labelForPerson,
    maxLength,
  });
  useLayoutEffect(() => {
    latest.current = {
      people,
      onChange,
      suggestion,
      active,
      matches,
      labelForPerson,
      maxLength,
    };
  });
  const editor = useEditor({
    immediatelyRender: false,
    content: documentFor(value, people),
    extensions: [
      Document.extend({ content: "paragraph" }),
      Paragraph,
      Text,
      HardBreak,
      GifAttachment,
      PrototypeYouTubeAttachment,
      UndoRedo,
      Extension.create({
        name: "messageLimit",
        addProseMirrorPlugins: () => [
          new Plugin({
            filterTransaction: (transaction) =>
              latest.current.maxLength === undefined ||
              withinMessageLimit(transaction, latest.current.maxLength),
          }),
        ],
      }),
      Extension.create({
        name: "prototypeSend",
        priority: 100.5,
        addKeyboardShortcuts() {
          return {
            Enter: ({ editor }) => {
              if (editor.view.composing) return false;
              if (isTouchScreen()) return editor.commands.setHardBreak();
              editor.view.dom.closest("form")?.requestSubmit();
              return true;
            },
          };
        },
      }),
      Mention.configure({
        HTMLAttributes: { class: "message-mention" },
        renderHTML: ({ options, node }) => [
          "span",
          mergeAttributes(options.HTMLAttributes, {
            "data-mention-id": node.attrs.id,
          }),
          latest.current.labelForPerson?.(node.attrs.id) ??
            node.attrs.label.split("#")[0],
        ],
        renderText: ({ node }) => `@${node.attrs.label}`,
        deleteTriggerWithBackspace: true,
        suggestion: {
          char: "@",
          allowSpaces: true,
          items: ({ query }) => suggestMentions(latest.current.people, query),
          shouldShow: ({ query }) =>
            query.length <= MAX_NAME_LENGTH &&
            suggestMentions(latest.current.people, query).length > 0,
          render: () => ({
            onStart: (props) => {
              setSuggestion(props);
              setActive(0);
            },
            onUpdate: (props) => {
              if (latest.current.suggestion?.query !== props.query)
                setActive(0);
              setSuggestion(props);
            },
            onExit: () => setSuggestion(null),
            onKeyDown: ({ event }) => {
              const {
                suggestion: open,
                matches: offered,
                active: current,
                people,
              } = latest.current;
              if (!open || !offered.length || event.isComposing) return false;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive(
                  (Math.min(current, offered.length - 1) +
                    step +
                    offered.length) %
                    offered.length,
                );
                return true;
              }
              if (
                (event.key === "Enter" || event.key === "Tab") &&
                !event.shiftKey
              ) {
                const person = offered[Math.min(current, offered.length - 1)];
                open.command({
                  id: person.guestId,
                  label: mentionLabel(person, people),
                });
                return true;
              }
              return false;
            },
          }),
        },
      }),
    ],
    editorProps: {
      attributes: {
        id: "message",
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": "message-label",
        class:
          "prototype-message-editor min-h-control max-h-editor-max overflow-auto rounded-composer border-0 bg-surface-hover px-4 py-control-inset text-sm leading-5 whitespace-pre-wrap text-white wrap-anywhere outline-none has-[[data-type=gif]]:max-h-editor-media-max has-[[data-type=youtube]]:max-h-editor-media-max",
      },
    },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onUpdate: ({ editor }) =>
      latest.current.onChange(plainText(editor.state.doc)),
  });
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);
  useEffect(() => {
    if (editor && plainText(editor.state.doc) !== value) {
      editor.commands.setContent(documentFor(value, people), {
        emitUpdate: false,
      });
    }
  }, [editor, value, people]);
  const shown = focused && suggestion !== null && matches.length > 0;
  const selected = Math.min(active, Math.max(0, matches.length - 1));
  useEffect(() => {
    if (!editor) return;
    const box = editor.view.dom;
    box.setAttribute("aria-placeholder", placeholder);
    box.setAttribute("aria-disabled", String(disabled));
    if (shown) {
      box.setAttribute("aria-controls", "message-mentions");
      box.setAttribute("aria-activedescendant", `message-mention-${selected}`);
    } else {
      box.removeAttribute("aria-controls");
      box.removeAttribute("aria-activedescendant");
    }
  }, [editor, placeholder, shown, selected, disabled]);
  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        editor?.commands.focus();
      },
      insertEmoji: (emoji) => {
        editor?.commands.insertContent({ type: "text", text: emoji });
        if (window.matchMedia("(pointer: fine)").matches)
          requestAnimationFrame(() =>
            requestAnimationFrame(() => editor?.commands.focus()),
          );
      },
      insertAttachment: (type, url) => {
        editor?.commands.insertContent({ type, attrs: { src: url } });
        if (window.matchMedia("(pointer: fine)").matches)
          requestAnimationFrame(() =>
            requestAnimationFrame(() => editor?.commands.focus()),
          );
      },
    }),
    [editor],
  );
  return (
    <div className="prototype-message-input relative min-w-0 flex-1 [&_.message-mention]:rounded-sm [&_.message-mention]:bg-surface-message-mention [&_.message-mention]:font-semibold [&_.message-mention]:text-text-history">
      {shown && (
        <ul
          id="message-mentions"
          className="prototype-mention-list absolute bottom-mention-offset left-0 z-3 m-0 max-h-mention-max-height w-mention-width list-none overflow-auto rounded-xl border border-solid border-border-default bg-surface-raised p-1.5 shadow-menu"
          role="listbox"
          aria-label={t("mentionPerson")}
        >
          {matches.map((person, index) => (
            <li
              key={person.guestId}
              id={`message-mention-${index}`}
              role="option"
              className="cursor-pointer rounded-option px-2.5 py-control-inset text-sm aria-selected:bg-surface-option-selected"
              aria-selected={index === selected}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(index)}
              onClick={() =>
                suggestion.command({
                  id: person.guestId,
                  label: mentionLabel(person, people),
                })
              }
            >
              {person.nickname}
              {labelForPerson && (
                <span className="mention-identity text-xs text-text-mention">
                  {labelForPerson(person.guestId).slice(person.nickname.length)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {!value && (
        <span
          className="prototype-message-placeholder pointer-events-none absolute top-inline right-4 left-4 z-1 truncate text-sm leading-5 text-text-editor-placeholder"
          aria-hidden="true"
        >
          {placeholder}
        </span>
      )}
      <EditorContent editor={editor} />
    </div>
  );
});
