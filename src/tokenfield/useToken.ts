import type { JSX, RefObject, TargetedMouseEvent } from '../preactTypes';
import { useEffect, useState } from 'preact/hooks';

export interface TokenProps {}

export interface TokenAria {
  tokenProps: Omit<JSX.HTMLAttributes<HTMLSpanElement>, 'ref'> & {
    'data-preact-a11y-token': true;
  };
  isSelected: boolean;
}

/** Makes a token atomic to content editing and reports native selection overlap. */
export function useToken(
  _props: TokenProps,
  _state: unknown,
  ref: RefObject<HTMLSpanElement>,
): TokenAria {
  const [isSelected, setSelected] = useState(false);
  useEffect(() => {
    const document = ref.current?.ownerDocument;
    if (!document) return;
    const onSelectionChange = () => {
      const selection = document.defaultView?.getSelection();
      const token = ref.current;
      if (!selection || !token || selection.rangeCount === 0 || selection.isCollapsed) {
        setSelected(false);
        return;
      }
      setSelected(selection.getRangeAt(0).intersectsNode(token));
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [ref]);

  return {
    tokenProps: {
      'data-preact-a11y-token': true,
      contentEditable: false,
      draggable: false,
      style: {
        userSelect: 'all',
        WebkitUserSelect: 'all',
        WebkitTapHighlightColor: 'transparent',
      },
      onClick(event: TargetedMouseEvent<HTMLSpanElement>) {
        // Screen readers activate tokens with virtual clicks; select the whole token so it can be
        // deleted or replaced like a native atomic selection.
        if (isSelected || event.detail !== 0) return;
        const token = ref.current;
        const selection = token?.ownerDocument.defaultView?.getSelection();
        if (!token || !selection) return;
        const range = token.ownerDocument.createRange();
        range.setStartBefore(token);
        range.setEndAfter(token);
        selection.removeAllRanges();
        selection.addRange(range);
        token.ownerDocument.dispatchEvent(new Event('selectionchange'));
      },
    },
    isSelected,
  };
}
