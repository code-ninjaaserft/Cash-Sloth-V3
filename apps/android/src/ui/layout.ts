import { useLayoutEffect, useState, type RefObject } from 'react';

/** Observe CSS's presentation choice. Never creates or reloads domain state. */
export function useSplitView(
  main: RefObject<HTMLElement | null>,
  tab: string,
): boolean {
  const [split, setSplit] = useState(false);
  useLayoutEffect(() => {
    const update = () =>
      setSplit(
        main.current !== null &&
          getComputedStyle(main.current)
            .getPropertyValue('--split-view')
            .trim() === '1',
      );
    const observer = new ResizeObserver(update);
    if (main.current) observer.observe(main.current);
    const header = document.querySelector('.app-header');
    if (header) observer.observe(header);
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [main, tab]);
  return split;
}
