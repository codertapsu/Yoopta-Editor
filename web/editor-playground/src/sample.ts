import { yooptaToDoc } from '@codertapsu/editor-core';
import type { JSONContent } from '@tiptap/core';

const el = (type: string, children: unknown[], props?: Record<string, unknown>) => ({
  type,
  children,
  ...(props ? { props } : {}),
});
const text = (value: string, marks: Record<string, unknown> = {}) => ({ text: value, ...marks });
const mention = (id: string, name: string) =>
  el('mention', [text('')], { id, name, type: 'user', nodeType: 'inlineVoid' });

/** A Yoopta document like those stored in Zira today, converted the way the migration will. */
const YOOPTA_SAMPLE: Record<string, unknown> = Object.fromEntries(
  [
    { type: 'HeadingOne', value: [el('heading-one', [text('Kế hoạch tuần')])] },
    {
      type: 'Paragraph',
      value: [
        el('paragraph', [
          text('Gửi '),
          mention('u-an', 'Nguyễn Văn An'),
          text(' bản nháp trước '),
          text('thứ Sáu', { bold: true }),
          text('.'),
        ]),
      ],
    },
    { type: 'TodoList', value: [el('todo-list', [text('Viết báo cáo tuần')], { checked: true })] },
    {
      type: 'TodoList',
      depth: 1,
      value: [
        el('todo-list', [text('Gửi '), mention('u-binh', 'Trần Thị Bình'), text(' duyệt')], {
          checked: false,
        }),
      ],
    },
    {
      type: 'NumberedList',
      value: [
        el('numbered-list', [
          text('Họp '),
          el('link', [text('nhóm')], { url: 'https://meet.example/abc' }),
          text(' lúc 9 giờ'),
        ]),
      ],
    },
    {
      type: 'Callout',
      value: [el('callout', [text('Lưu ý: hạn chót là thứ Sáu.')], { theme: 'info' })],
    },
  ].map((block, order) => [
    `b${order}`,
    {
      id: `b${order}`,
      type: block.type,
      value: block.value,
      meta: { order, depth: block.depth ?? 0 },
    },
  ]),
);

export function sampleDoc(): JSONContent {
  return yooptaToDoc(YOOPTA_SAMPLE).doc;
}
