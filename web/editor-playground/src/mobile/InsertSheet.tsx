import type { ChainedCommands } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { createPortal } from 'react-dom';

import { insertMentionTrigger } from '../editor/mention-suggestion';

interface InsertSheetProps {
  editor: Editor;
  open: boolean;
  onClose: () => void;
}

interface InsertItem {
  label: string;
  hint: string;
  run: (chain: ChainedCommands, editor: Editor) => ChainedCommands;
}

const ITEMS: InsertItem[] = [
  {
    label: 'Bảng 3×3',
    hint: 'Cuộn ngang trên màn hình hẹp',
    run: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  },
  { label: 'Việc cần làm', hint: 'Danh sách có ô tích', run: (c) => c.toggleTaskList() },
  { label: 'Khối mã', hint: 'Giữ nguyên khoảng trắng', run: (c) => c.toggleCodeBlock() },
  {
    label: 'Ghi chú nổi bật',
    hint: 'Một khung thông tin',
    run: (c) =>
      c.insertContent({
        type: 'callout',
        attrs: { variant: 'info' },
        content: [{ type: 'paragraph' }],
      }),
  },
  { label: 'Mục thu gọn', hint: 'Tiêu đề mở ra nội dung', run: (c) => c.setDetails() },
  { label: 'Đường kẻ', hint: 'Ngăn cách hai phần', run: (c) => c.setHorizontalRule() },
  {
    label: 'Ảnh mẫu',
    hint: 'Một ảnh có kích thước cố định',
    run: (c) =>
      c.insertContent({
        type: 'image',
        attrs: { src: '/sample.svg', alt: 'Ảnh mẫu', width: 640, height: 360 },
      }),
  },
  {
    label: 'Nhắc tên',
    hint: 'Mở danh sách @',
    run: (c, editor) => insertMentionTrigger(c, editor.state),
  },
];

/**
 * The "+" sheet. It opens with the keyboard dismissed, like Google Docs. A
 * choice runs with focus() SYNCHRONOUSLY inside the tap — on iOS that is the
 * only way the keyboard comes back; one await first and it stays down.
 */
export function InsertSheet({ editor, open, onClose }: InsertSheetProps) {
  if (!open) return null;

  return createPortal(
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Chèn">
      <button type="button" className="sheet__backdrop" aria-label="Đóng" onClick={onClose} />
      <div className="sheet__panel">
        <div className="sheet__header">
          <strong>Chèn</strong>
          <button type="button" className="sheet__close" onClick={onClose}>
            Đóng
          </button>
        </div>
        <ul className="sheet__list">
          {ITEMS.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                className="sheet__item"
                onClick={() => {
                  item.run(editor.chain().focus(), editor).run();
                  onClose();
                }}>
                <span>{item.label}</span>
                <small>{item.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
