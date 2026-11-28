import type { ComponentChildren } from 'preact';
import type { JSX, TargetedMouseEvent } from '../preactTypes';
import { useId } from '../utils/useId';

export interface AriaListBoxSectionProps {
  heading?: ComponentChildren;
  'aria-label'?: string;
}

export interface ListBoxSectionAria {
  itemProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'role'>;
  headingProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'id' | 'onMouseDown' | 'role'>;
  groupProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'aria-label' | 'aria-labelledby' | 'role'>;
}

/** Provides listbox section wrapper, visual heading, and labeled group semantics. */
export function useListBoxSection(props: AriaListBoxSectionProps): ListBoxSectionAria {
  const headingId = useId();
  // Like React Aria, an empty heading ('' / false) does not label the group.
  const hasHeading = props.heading != null && props.heading !== false && props.heading !== '';
  return {
    itemProps: { role: 'presentation' as const },
    headingProps: hasHeading
      ? {
          id: headingId,
          role: 'presentation' as const,
          onMouseDown: (event: TargetedMouseEvent<HTMLElement>) => event.preventDefault(),
        }
      : {},
    groupProps: {
      role: 'group' as const,
      'aria-label': props['aria-label'],
      'aria-labelledby': hasHeading ? headingId : undefined,
    },
  };
}
