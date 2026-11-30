import { onKeyboardChange } from '../mobile/keyboard';
import { createSessionStore } from '../store';
import { logEvent } from './input-log';

export interface ViewportSample {
  /** ms since the page loaded */
  t: number;
  innerHeight: number;
  height: number;
  offsetTop: number;
  inset: number;
  open: boolean;
  /**
   * With the keyboard up: px between the docked bar's bottom edge and the top
   * of the keyboard (the visual viewport's bottom). Positive is a gap, negative
   * an overlap. Null when the bar is not on the keyboard.
   */
  gap: number | null;
}

const LIMIT = 40;
const tenth = (value: number) => Math.round(value * 10) / 10;

export const viewportTrace = createSessionStore<ViewportSample[]>('playground:viewport-trace', []);

/** Records every viewport change and, with the keyboard up, the bar's distance from it. */
export function startViewportTrace(): () => void {
  return onKeyboardChange((state) => {
    // After every follower has moved for this change.
    queueMicrotask(() => {
      const dock = document.querySelector('.dock--keyboard');
      const gap =
        dock && state.open
          ? tenth(state.offsetTop + state.height - dock.getBoundingClientRect().bottom)
          : null;
      const sample: ViewportSample = {
        t: Math.round(performance.now()),
        innerHeight: tenth(state.innerHeight),
        height: tenth(state.height),
        offsetTop: tenth(state.offsetTop),
        inset: tenth(state.inset),
        open: state.open,
        gap,
      };
      viewportTrace.set([...viewportTrace.get(), sample].slice(-LIMIT));
      if (gap !== null && Math.abs(gap) > 1) {
        logEvent(
          'dock-gap',
          `${gap}px — inset ${sample.inset}, viewport ${sample.height}+${sample.offsetTop} of ${sample.innerHeight}`,
        );
      }
    });
  });
}
