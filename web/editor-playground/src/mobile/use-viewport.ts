import { useEffect, useState } from 'react';

export interface ViewportMetrics {
  innerHeight: number;
  /** visualViewport height: what is left above the on-screen keyboard */
  height: number;
  offsetTop: number;
  /** pixels the keyboard covers at the bottom of the layout viewport */
  inset: number;
  keyboardOpen: boolean;
  coarsePointer: boolean;
}

// A keyboard is taller than this; smaller insets are browser chrome moving.
const KEYBOARD_MIN_PX = 120;

function read(): ViewportMetrics {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const offsetTop = viewport?.offsetTop ?? 0;
  const inset = Math.max(0, Math.round(window.innerHeight - height - offsetTop));

  return {
    innerHeight: window.innerHeight,
    height: Math.round(height),
    offsetTop: Math.round(offsetTop),
    inset,
    keyboardOpen: inset > KEYBOARD_MIN_PX,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
  };
}

/**
 * Tracks the visual viewport. iOS never shrinks the layout viewport for the
 * keyboard — only the visual one — so a fixed toolbar must be lifted by the
 * difference. Android WebViews mostly resize the layout viewport instead
 * (inset ~0). Updates are batched to one per frame.
 */
export function useViewportMetrics(): ViewportMetrics {
  const [metrics, setMetrics] = useState(read);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setMetrics(read()));
    };
    const viewport = window.visualViewport;

    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return metrics;
}
