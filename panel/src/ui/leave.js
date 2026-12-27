import { useLayoutEffect } from 'react';

/**
 * What React takes away is gone at once. This leaves a dead copy of the box behind, in `host` or
 * where it stood, until the `leaving` animation of the stylesheet is over.
 */
export const useLeave = (ref, host) => {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box?.getAnimations) return undefined; // jsdom
    return () => {
      const parent = host || box.parentNode;
      const { scrollTop } = box;
      queueMicrotask(() => {
        if (box.isConnected || !parent.isConnected) return;
        const copy = box.cloneNode(true);
        copy.classList.add('leaving');
        copy.removeAttribute('role');
        copy.inert = true;
        if (copy.matches('dialog')) copy.setAttribute('open', '');
        parent.append(copy);
        copy.scrollTop = scrollTop;
        Promise.allSettled(copy.getAnimations().map(({ finished }) => finished)).then(() =>
          copy.remove()
        );
      });
    };
  }, [ref, host]);
};
