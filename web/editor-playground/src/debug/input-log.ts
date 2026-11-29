import { createStore } from '../store';

export interface LoggedEvent {
  /** ms since the page loaded */
  t: number;
  type: string;
  detail: string;
}

const LIMIT = 80;

/** The last events the editor received — what a tester copies into a bug report. */
export const inputLog = createStore<LoggedEvent[]>([]);

export function logEvent(type: string, detail: string): void {
  inputLog.set(
    [...inputLog.get(), { t: Math.round(performance.now()), type, detail }].slice(-LIMIT),
  );
}

const quote = (value: string | null) => (value === null ? 'null' : JSON.stringify(value));

/**
 * Records what the IME actually sends: on Android, printable keys arrive as
 * keydown "Unidentified"/229 with the text only in beforeinput/composition
 * events, and Telex/VNI rewrite earlier characters mid-composition.
 */
export function attachInputLogging(dom: HTMLElement): () => void {
  const listeners: [string, (event: Event) => void][] = [
    [
      'keydown',
      (event) => {
        const e = event as KeyboardEvent;
        logEvent(
          'keydown',
          `key=${quote(e.key)} code=${e.code || '""'} keyCode=${e.keyCode}${
            e.isComposing ? ' composing' : ''
          }`,
        );
      },
    ],
    [
      'beforeinput',
      (event) => {
        const e = event as InputEvent;
        logEvent(
          'beforeinput',
          `${e.inputType} data=${quote(e.data)}${e.isComposing ? ' composing' : ''}`,
        );
      },
    ],
    [
      'input',
      (event) => {
        const e = event as InputEvent;
        logEvent('input', `${e.inputType} data=${quote(e.data)}`);
      },
    ],
    [
      'compositionstart',
      (event) => logEvent('compositionstart', quote((event as CompositionEvent).data)),
    ],
    [
      'compositionupdate',
      (event) => logEvent('compositionupdate', quote((event as CompositionEvent).data)),
    ],
    [
      'compositionend',
      (event) => logEvent('compositionend', quote((event as CompositionEvent).data)),
    ],
  ];

  for (const [type, listener] of listeners) dom.addEventListener(type, listener, true);
  return () => {
    for (const [type, listener] of listeners) dom.removeEventListener(type, listener, true);
  };
}
