import { createSchemaExtensions } from '@codertapsu/editor-core';
import { Placeholder } from '@tiptap/extensions';
import type { Transaction } from '@tiptap/pm/state';
import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useState } from 'react';

import { Checklist, DebugPanel } from './debug/DebugPanel';
import { attachInputLogging, logEvent } from './debug/input-log';
import { startViewportTrace } from './debug/viewport-trace';
import { MentionSuggestion } from './editor/mention-suggestion';
import { TaskToggleWithoutFocus } from './editor/task-toggle';
import { InsertSheet } from './mobile/InsertSheet';
import { DOCK_HEIGHT, KeyboardDock, type DockPlacement } from './mobile/KeyboardDock';
import { SuggestionList } from './mobile/SuggestionList';
import { useViewportMetrics } from './mobile/use-viewport';
import { sampleDoc } from './sample';

const initialPlacement: DockPlacement =
  new URLSearchParams(location.search).get('dock') === 'top' ? 'top' : 'keyboard';

// Built once. useEditor compares its options on every render and, when an
// array or object is new, calls setOptions() and with it view.updateState():
// here that would be every frame of the keyboard animation.
const EXTENSIONS = [
  ...createSchemaExtensions(),
  Placeholder.configure({ placeholder: 'Viết gì đó… gõ @ để nhắc tên, "# " để tạo tiêu đề' }),
  MentionSuggestion,
  TaskToggleWithoutFocus,
];
const INITIAL_CONTENT = sampleDoc();
const EDITOR_PROPS = {
  attributes: {
    class: 'zdoc',
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-label': 'Nội dung',
    autocapitalize: 'sentences',
    autocorrect: 'on',
    spellcheck: 'true',
    enterkeyhint: 'enter',
  },
};

export function App() {
  const metrics = useViewportMetrics();
  const [placement, setPlacement] = useState<DockPlacement>(initialPlacement);
  const [focused, setFocused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: INITIAL_CONTENT,
    immediatelyRender: true,
    // The dock subscribes to exactly what it shows (useEditorState); nothing
    // else re-renders on a keystroke, which matters on low-end Android.
    shouldRerenderOnTransaction: false,
    enableContentCheck: true,
    onContentError: ({ error }) => logEvent('content-error', error.message),
    editorProps: EDITOR_PROPS,
  });

  useEffect(() => {
    if (!editor) return undefined;

    const detach = attachInputLogging(editor.view.dom);
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return;
      const tags = [
        transaction.getMeta('composition') !== undefined ? 'composition' : '',
        String(transaction.getMeta('uiEvent') ?? ''),
      ].filter(Boolean);
      logEvent(
        'transaction',
        `steps=${transaction.steps.length}${tags.length ? ` ${tags.join(' ')}` : ''}`,
      );
    };

    editor.on('focus', onFocus);
    editor.on('blur', onBlur);
    editor.on('transaction', onTransaction);
    return () => {
      detach();
      editor.off('focus', onFocus);
      editor.off('blur', onBlur);
      editor.off('transaction', onTransaction);
    };
  }, [editor]);

  useEffect(() => startViewportTrace(), []);

  const dockShown = Boolean(editor) && !sheetOpen && (focused || !metrics.coarsePointer);
  const dockCover = placement === 'keyboard' && dockShown ? DOCK_HEIGHT : 0;
  // Room for the bar is kept whether or not it shows. If it followed the bar,
  // the page would shrink when the editor blurs — in the middle of the tap that
  // blurred it, moving the target out from under the finger.
  const dockReserve = placement === 'keyboard' ? DOCK_HEIGHT : 0;

  // Keep the caret clear of the keyboard and the dock: ProseMirror scrolls the
  // selection into view, but only knows the margins it is given. They go to the
  // view directly (editor.setOptions would make useEditor see changed options),
  // and never mid-composition: updating the view while a mark is pending can
  // make ProseMirror drop the IME's composition.
  useEffect(() => {
    if (!editor) return undefined;

    const margin = {
      top: 24 + (placement === 'top' ? DOCK_HEIGHT : 0),
      bottom: metrics.inset + dockReserve + 24,
      left: 0,
      right: 0,
    };
    const apply = () => {
      editor.view.setProps({ scrollMargin: margin, scrollThreshold: margin });
      if (focused && metrics.keyboardOpen) editor.commands.scrollIntoView();
    };
    if (!editor.view.composing) {
      apply();
      return undefined;
    }

    // After ProseMirror has finished its own composition-end work.
    let timer = 0;
    const later = () => {
      timer = window.setTimeout(apply, 50);
    };
    const dom = editor.view.dom;
    dom.addEventListener('compositionend', later, { once: true });
    return () => {
      dom.removeEventListener('compositionend', later);
      window.clearTimeout(timer);
    };
  }, [editor, metrics.inset, metrics.keyboardOpen, dockReserve, placement, focused]);

  if (!editor) return null;

  const openInsert = () => {
    // The sheet takes the keyboard's place; a choice brings the keyboard back.
    editor.commands.blur();
    setSheetOpen(true);
  };

  const dock = (where: DockPlacement) =>
    dockShown && placement === where ? (
      <KeyboardDock editor={editor} placement={where} onInsert={openInsert} />
    ) : null;

  return (
    <main className="page" style={{ paddingBottom: metrics.inset + dockReserve + 32 }}>
      <header className="page__header">
        <h1>Trình soạn thảo mới</h1>
        <p>
          Thử gõ tiếng Việt trên điện thoại: Safari, Chrome, và trong Zalo/Telegram (gửi đường dẫn
          này vào chat rồi mở).
        </p>
        <div className="page__actions">
          <button type="button" onClick={() => editor.commands.setContent(sampleDoc())}>
            Tải mẫu Yoopta
          </button>
          <button type="button" onClick={() => editor.commands.clearContent(true)}>
            Xoá nội dung
          </button>
          <button
            type="button"
            onClick={() => setPlacement(placement === 'keyboard' ? 'top' : 'keyboard')}>
            {placement === 'keyboard' ? 'Đặt thanh lên trên' : 'Đặt thanh trên bàn phím'}
          </button>
        </div>
      </header>

      {dock('top')}
      <EditorContent editor={editor} className="surface" />

      <details className="panel" open>
        <summary>Kịch bản kiểm tra</summary>
        <Checklist />
      </details>
      <details className="panel" onToggle={(event) => setDebugOpen(event.currentTarget.open)}>
        <summary>Gỡ lỗi và báo cáo</summary>
        {/* Mounted only while open: it re-renders on every keystroke. */}
        {debugOpen && <DebugPanel editor={editor} metrics={metrics} placement={placement} />}
      </details>

      {dock('keyboard')}
      <SuggestionList dockCover={dockCover} />
      <InsertSheet editor={editor} open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </main>
  );
}
