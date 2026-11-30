import { docMentionIds, docToHtml, docToText } from '@codertapsu/editor-core';
import { useEditorState, type Editor } from '@tiptap/react';
import { useState } from 'react';

import type { DockPlacement } from '../mobile/KeyboardDock';
import type { ViewportMetrics } from '../mobile/use-viewport';
import { useStore } from '../store';
import { CHECKS, checkResults, type CheckResult } from './checklist';
import { clearInputLog, inputLog } from './input-log';
import { viewportTrace } from './viewport-trace';

/** The bottom safe-area inset the browser reports (home indicator, gesture bar). */
function safeAreaBottom(): number {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(probe);
  const value = Number.parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  probe.remove();
  return value;
}

/** Copy without the async Clipboard API, which needs a secure context (LAN is plain http). */
function copyText(value: string): boolean {
  const area = document.createElement('textarea');
  area.value = value;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  return copied;
}

export function Checklist() {
  const results = useStore(checkResults);
  const mark = (id: string, result: CheckResult) => {
    const next = { ...results };
    if (next[id] === result) delete next[id];
    else next[id] = result;
    checkResults.set(next);
  };

  return (
    <ol className="checks">
      {CHECKS.map((check) => (
        <li key={check.id} data-result={results[check.id] ?? 'open'}>
          <div>
            <strong>{check.title}</strong>
            <p>{check.how}</p>
          </div>
          <div className="checks__actions">
            <button
              type="button"
              aria-pressed={results[check.id] === 'pass'}
              onClick={() => mark(check.id, 'pass')}>
              Đạt
            </button>
            <button
              type="button"
              aria-pressed={results[check.id] === 'fail'}
              onClick={() => mark(check.id, 'fail')}>
              Lỗi
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function DebugPanel({
  editor,
  metrics,
  placement,
}: {
  editor: Editor;
  metrics: ViewportMetrics;
  placement: DockPlacement;
}) {
  const events = useStore(inputLog);
  const trace = useStore(viewportTrace);
  const gaps = trace.flatMap((sample) => (sample.gap === null ? [] : [sample.gap]));
  const worstGap = gaps.reduce((worst, gap) => (Math.abs(gap) > Math.abs(worst) ? gap : worst), 0);
  const results = useStore(checkResults);
  const [copied, setCopied] = useState<string | null>(null);
  const doc = useEditorState({ editor, selector: ({ editor: e }) => e.getJSON() });

  const report = () =>
    JSON.stringify(
      {
        when: new Date().toISOString(),
        userAgent: navigator.userAgent,
        options: {
          search: location.search,
          dock: placement,
          viewportMeta: document.querySelector('meta[name=viewport]')?.getAttribute('content'),
        },
        viewport: { ...metrics, safeAreaBottom: safeAreaBottom() },
        virtualKeyboardApi: 'virtualKeyboard' in navigator,
        checks: results,
        text: docToText(doc),
        mentions: docMentionIds(doc),
        events: events.slice(-40),
        viewportTrace: trace,
        doc,
      },
      null,
      2,
    );

  return (
    <div className="debug">
      <dl className="debug__metrics">
        <dt>innerHeight</dt>
        <dd>{metrics.innerHeight}</dd>
        <dt>visualViewport</dt>
        <dd>
          {metrics.height} (offsetTop {metrics.offsetTop})
        </dd>
        <dt>keyboard</dt>
        <dd>
          {metrics.keyboardOpen ? 'open' : 'closed'} · inset {metrics.inset.toFixed(1)}px
        </dd>
        <dt>bar vs keyboard</dt>
        <dd>
          {gaps.length === 0
            ? 'not measured yet'
            : `worst ${worstGap.toFixed(1)}px over ${gaps.length} samples (+ gap, − overlap)`}
        </dd>
        <dt>pointer</dt>
        <dd>{metrics.coarsePointer ? 'coarse (touch)' : 'fine'}</dd>
      </dl>

      <button
        type="button"
        className="debug__copy"
        onClick={() =>
          setCopied(
            copyText(report()) ? 'Đã sao chép báo cáo — dán vào chat.' : 'Không sao chép được.',
          )
        }>
        Sao chép báo cáo
      </button>
      <button
        type="button"
        className="debug__copy"
        onClick={() => {
          clearInputLog();
          viewportTrace.set([]);
          setCopied(null);
        }}>
        Xoá nhật ký
      </button>
      {copied && <p className="debug__note">{copied}</p>}

      <h3>Sự kiện bàn phím (mới nhất cuối)</h3>
      <pre className="debug__log">
        {events.length === 0
          ? 'Gõ vào ô soạn thảo để thấy sự kiện.'
          : events.map((e) => `${e.t}  ${e.type.padEnd(17)} ${e.detail}`).join('\n')}
      </pre>

      <h3>Văn bản thuần (docToText)</h3>
      <pre className="debug__out">{docToText(doc) || '—'}</pre>
      <h3>Người được nhắc</h3>
      <pre className="debug__out">{docMentionIds(doc).join(', ') || '—'}</pre>
      <h3>HTML tĩnh (docToHtml)</h3>
      <pre className="debug__out">{docToHtml(doc)}</pre>
    </div>
  );
}
