import { Extension, type ChainedCommands } from '@tiptap/core';
import { PluginKey, type EditorState } from '@tiptap/pm/state';
import { Suggestion, type SuggestionProps } from '@tiptap/suggestion';

import { createStore } from '../store';
import { matchMembers, type Member } from './members';

export interface MentionMenu {
  open: boolean;
  items: Member[];
  index: number;
  select: ((member: Member) => void) | null;
}

const CLOSED: MentionMenu = { open: false, items: [], index: 0, select: null };

/** What the docked list renders. Written by the plugin, read by React. */
export const mentionMenu = createStore<MentionMenu>(CLOSED);

function show(props: SuggestionProps<Member, Member>): void {
  // Spaces are allowed (Vietnamese names have them), so a query that matches
  // nobody is just text: keep the list closed and leave Enter to the editor.
  // Suggestion also reports "loading" with no items before every lookup.
  mentionMenu.set({
    open: props.items.length > 0,
    items: props.items,
    index: 0,
    select: (member) => props.command(member),
  });
}

/**
 * Types "@" for the dock and sheet buttons, after a space when the caret
 * follows a word: Suggestion only starts after a space or at a line start.
 */
export function insertMentionTrigger(chain: ChainedCommands, state: EditorState): ChainedCommands {
  const { $from } = state.selection;
  const before = $from.parent.textBetween(
    Math.max(0, $from.parentOffset - 1),
    $from.parentOffset,
    undefined,
    '￼',
  );
  return chain.insertContent(before === '' || /\s/.test(before) ? '@' : ' @');
}

/**
 * `@` mentions. Suggestion reads the trigger and query from the DOCUMENT after
 * every transaction, never from keydown — so it works the same with Android
 * IMEs (key "Unidentified", keyCode 229), iOS autocorrect, Telex/VNI
 * composition and dictation.
 */
export const MentionSuggestion = Extension.create({
  name: 'mentionSuggestion',

  addProseMirrorPlugins() {
    return [
      Suggestion<Member, Member>({
        editor: this.editor,
        pluginKey: new PluginKey('mentionSuggestion'),
        char: '@',
        allowSpaces: true,
        // A no-break space too: some keyboards insert one before a typed "@".
        allowedPrefixes: [' ', ' '],
        items: ({ query }) => matchMembers(query).slice(0, 8),
        command: ({ editor, range, props }) => {
          // Reuse a space that is already there, as Tiptap's Mention does.
          const after = editor.state.selection.$to.nodeAfter;
          const to = after?.text?.startsWith(' ') ? range.to + 1 : range.to;
          editor
            .chain()
            .focus()
            .insertContentAt({ from: range.from, to }, [
              { type: 'mention', attrs: { id: props.id, label: props.label, kind: 'user' } },
              { type: 'text', text: ' ' },
            ])
            .run();
        },
        render: () => ({
          onStart: show,
          onUpdate: show,
          onExit: () => mentionMenu.set(CLOSED),
          onKeyDown: ({ event }) => {
            // Physical keyboards only; on a phone the list is tapped.
            const menu = mentionMenu.get();
            if (!menu.open || event.isComposing) return false;

            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              const step = event.key === 'ArrowDown' ? 1 : -1;
              mentionMenu.set({
                ...menu,
                index: (menu.index + step + menu.items.length) % menu.items.length,
              });
              return true;
            }
            if (event.key === 'Enter') {
              const member = menu.items[menu.index];
              if (member) menu.select?.(member);
              return Boolean(member);
            }
            if (event.key === 'Escape') {
              mentionMenu.set(CLOSED);
              return true;
            }
            return false;
          },
        }),
      }),
    ];
  },
});
