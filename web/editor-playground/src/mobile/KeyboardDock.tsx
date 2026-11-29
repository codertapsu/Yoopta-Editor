import type { ChainedCommands } from '@tiptap/core';
import { useEditorState, type Editor } from '@tiptap/react';
import { useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { insertMentionTrigger } from '../editor/mention-suggestion';

export const DOCK_HEIGHT = 56;

export type DockPlacement = 'keyboard' | 'top';

interface DockProps {
  editor: Editor;
  /** px the keyboard covers; the dock is lifted by this much */
  inset: number;
  keyboardOpen: boolean;
  placement: DockPlacement;
  onInsert: () => void;
}

// A press must not move focus: on a phone that blurs the editor, collapses the
// keyboard and drops a pending mark. The click still runs the command.
const keepFocus = {
  onPointerDown: (event: PointerEvent) => event.preventDefault(),
  onMouseDown: (event: MouseEvent) => event.preventDefault(),
};

function DockButton(props: {
  label: string;
  children: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      className="dock__button"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      {...keepFocus}
      onClick={props.onPress}>
      {props.children}
    </button>
  );
}

/**
 * The formatting toolbar for touch: docked on the keyboard, horizontally
 * scrollable, 44px targets. `Aa` swaps the row in place for block types, so
 * changing a block never closes the keyboard.
 */
export function KeyboardDock({ editor, inset, keyboardOpen, placement, onInsert }: DockProps) {
  const [row, setRow] = useState<'text' | 'blocks'>('text');
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      paragraph: e.isActive('paragraph') && !e.isActive('listItem') && !e.isActive('taskItem'),
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      quote: e.isActive('blockquote'),
      code: e.isActive('codeBlock'),
      callout: e.isActive('callout'),
      itemType: e.isActive('taskItem') ? 'taskItem' : e.isActive('listItem') ? 'listItem' : null,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const run = (command: (chain: ChainedCommands) => ChainedCommands) =>
    command(editor.chain().focus()).run();

  const textRow = (
    <>
      <DockButton label="Kiểu khối (Aa)" onPress={() => setRow('blocks')}>
        Aa
      </DockButton>
      <DockButton label="In đậm" pressed={state.bold} onPress={() => run((c) => c.toggleBold())}>
        <b>B</b>
      </DockButton>
      <DockButton
        label="In nghiêng"
        pressed={state.italic}
        onPress={() => run((c) => c.toggleItalic())}>
        <i>I</i>
      </DockButton>
      <DockButton
        label="Gạch chân"
        pressed={state.underline}
        onPress={() => run((c) => c.toggleUnderline())}>
        <u>U</u>
      </DockButton>
      <DockButton
        label="Gạch ngang"
        pressed={state.strike}
        onPress={() => run((c) => c.toggleStrike())}>
        <s>S</s>
      </DockButton>
      <span className="dock__divider" aria-hidden="true" />
      <DockButton
        label="Danh sách chấm"
        pressed={state.bullet}
        onPress={() => run((c) => c.toggleBulletList())}>
        •
      </DockButton>
      <DockButton
        label="Danh sách số"
        pressed={state.ordered}
        onPress={() => run((c) => c.toggleOrderedList())}>
        1.
      </DockButton>
      <DockButton
        label="Việc cần làm"
        pressed={state.task}
        onPress={() => run((c) => c.toggleTaskList())}>
        ☐
      </DockButton>
      <DockButton
        label="Thụt vào"
        disabled={!state.itemType}
        onPress={() => state.itemType && run((c) => c.sinkListItem(state.itemType as string))}>
        ⇥
      </DockButton>
      <DockButton
        label="Thụt ra"
        disabled={!state.itemType}
        onPress={() => state.itemType && run((c) => c.liftListItem(state.itemType as string))}>
        ⇤
      </DockButton>
      <span className="dock__divider" aria-hidden="true" />
      <DockButton
        label="Nhắc tên (@)"
        onPress={() => run((c) => insertMentionTrigger(c, editor.state))}>
        @
      </DockButton>
      <DockButton label="Chèn" onPress={onInsert}>
        +
      </DockButton>
      <DockButton label="Hoàn tác" disabled={!state.canUndo} onPress={() => run((c) => c.undo())}>
        ↶
      </DockButton>
      <DockButton label="Làm lại" disabled={!state.canRedo} onPress={() => run((c) => c.redo())}>
        ↷
      </DockButton>
      <DockButton label="Ẩn bàn phím" onPress={() => editor.commands.blur()}>
        ⌄
      </DockButton>
    </>
  );

  const blockRow = (
    <>
      <DockButton label="Quay lại" onPress={() => setRow('text')}>
        ←
      </DockButton>
      <DockButton
        label="Văn bản"
        pressed={state.paragraph}
        onPress={() => run((c) => c.setParagraph())}>
        ¶
      </DockButton>
      <DockButton
        label="Tiêu đề 1"
        pressed={state.h1}
        onPress={() => run((c) => c.toggleHeading({ level: 1 }))}>
        H1
      </DockButton>
      <DockButton
        label="Tiêu đề 2"
        pressed={state.h2}
        onPress={() => run((c) => c.toggleHeading({ level: 2 }))}>
        H2
      </DockButton>
      <DockButton
        label="Tiêu đề 3"
        pressed={state.h3}
        onPress={() => run((c) => c.toggleHeading({ level: 3 }))}>
        H3
      </DockButton>
      <DockButton
        label="Danh sách chấm"
        pressed={state.bullet}
        onPress={() => run((c) => c.toggleBulletList())}>
        •
      </DockButton>
      <DockButton
        label="Danh sách số"
        pressed={state.ordered}
        onPress={() => run((c) => c.toggleOrderedList())}>
        1.
      </DockButton>
      <DockButton
        label="Việc cần làm"
        pressed={state.task}
        onPress={() => run((c) => c.toggleTaskList())}>
        ☐
      </DockButton>
      <DockButton
        label="Trích dẫn"
        pressed={state.quote}
        onPress={() => run((c) => c.toggleBlockquote())}>
        ❝
      </DockButton>
      <DockButton
        label="Khối mã"
        pressed={state.code}
        onPress={() => run((c) => c.toggleCodeBlock())}>
        {'</>'}
      </DockButton>
      <DockButton
        label="Ghi chú nổi bật"
        pressed={state.callout}
        onPress={() => run((c) => (state.callout ? c.lift('callout') : c.wrapIn('callout')))}>
        ⚑
      </DockButton>
    </>
  );

  const dock = (
    <div
      role="toolbar"
      aria-label="Định dạng"
      className={`dock dock--${placement}${keyboardOpen ? '' : ' dock--resting'}`}
      style={
        placement === 'keyboard' ? { transform: `translate3d(0, ${-inset}px, 0)` } : undefined
      }>
      {row === 'text' ? textRow : blockRow}
    </div>
  );

  // Fixed to the keyboard: portaled, so no transformed ancestor can break `position: fixed`.
  return placement === 'keyboard' ? createPortal(dock, document.body) : dock;
}
