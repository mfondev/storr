import { useEffect, useRef, useState } from 'react';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';

type CountUpProps = Omit<ThemedTextProps, 'children'> & {
  /** The final whole number to settle on. */
  value: number;
  /** How long the count takes, in milliseconds. */
  duration?: number;
};

// Ease-out cubic: fast at the start, gently settling at the end.
function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Renders a whole number that counts up from zero to `value` on mount, so a
 * dashboard stat animates into place instead of snapping. Re-counts whenever
 * `value` changes. All other props pass straight through to `ThemedText`, so it
 * carries the same type/colour/style as any other number on the screen.
 */
export function CountUp({ value, duration = 650, ...rest }: CountUpProps) {
  const [display, setDisplay] = useState(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const start = Date.now();
    const tick = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      setDisplay(Math.round(easeOut(progress) * value));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);

    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [value, duration]);

  return <ThemedText {...rest}>{display}</ThemedText>;
}
