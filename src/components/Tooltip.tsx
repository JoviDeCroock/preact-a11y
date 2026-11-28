import { cloneElement, Fragment } from 'preact';
import type { ComponentChildren, Ref, VNode } from 'preact';
import type { JSX } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { useOverlayPosition, type Placement } from '../overlays/useOverlayPosition';
import { useTooltip } from '../tooltip/useTooltip';
import { useTooltipTrigger, type AriaTooltipTriggerProps } from '../tooltip/useTooltipTrigger';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';

export type TooltipPlacement = 'top' | 'bottom' | 'start' | 'end' | 'left' | 'right';

export interface TooltipProps extends AriaTooltipTriggerProps {
  children: VNode<JSX.HTMLAttributes<HTMLElement>>;
  content: ComponentChildren;
  /** The placement of the tooltip with respect to the trigger. @default 'top' */
  placement?: TooltipPlacement;
  /** The additional offset applied along the main axis. @default 0 */
  offset?: number;
  /** The additional offset applied along the cross axis. @default 0 */
  crossOffset?: number;
  /** Padding between the tooltip and its boundary. @default 12 */
  containerPadding?: number;
  /** Whether the tooltip flips when there is not enough room. @default true */
  shouldFlip?: boolean;
  className?: string;
  elementRef?: Ref<HTMLDivElement>;
  'aria-label'?: string;
}

function joinIds(...ids: Array<string | undefined>): string | undefined {
  const result = ids.filter(Boolean).join(' ');
  return result || undefined;
}

export function Tooltip({
  children,
  content,
  placement = 'top',
  offset,
  crossOffset,
  containerPadding,
  shouldFlip,
  className,
  elementRef,
  'aria-label': ariaLabel,
  ...props
}: TooltipProps) {
  const triggerRef = useRef<HTMLElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const trigger = useTooltipTrigger(props, triggerRef);
  const { tooltipProps } = useTooltip(
    { id: trigger.tooltipId, isOpen: trigger.isOpen, 'aria-label': ariaLabel },
    trigger.state,
  );
  const position = useOverlayPosition({
    targetRef: triggerRef,
    overlayRef: tooltipRef,
    placement: placement as Placement,
    offset,
    crossOffset,
    containerPadding,
    shouldFlip,
    isOpen: trigger.isOpen,
    // Hide the tooltip when the trigger scrolls, like React Aria Components.
    onClose: () => trigger.close(),
  });
  const childProps = children.props as JSX.HTMLAttributes<HTMLElement>;
  const mergedTriggerProps = mergeProps(
    childProps as Record<string, unknown>,
    trigger.triggerProps as Record<string, unknown>,
  ) as JSX.HTMLAttributes<HTMLElement> & {
    ref?: Ref<HTMLElement>;
    elementRef?: Ref<HTMLElement>;
  };
  mergedTriggerProps['aria-describedby'] = joinIds(
    typeof childProps['aria-describedby'] === 'string' ? childProps['aria-describedby'] : undefined,
    trigger.triggerProps['aria-describedby'] as string | undefined,
  );
  if (typeof children.type === 'string') {
    mergedTriggerProps.ref = mergeRefs(children.ref ?? undefined, triggerRef);
  } else {
    mergedTriggerProps.elementRef = mergeRefs(
      (childProps as { elementRef?: Ref<HTMLElement> }).elementRef,
      triggerRef,
    );
  }

  return (
    <Fragment>
      {cloneElement(children, mergedTriggerProps)}
      {trigger.isOpen && (
        <div
          {...tooltipProps}
          className={className}
          data-placement={position.placement ?? placement}
          ref={mergeRefs(tooltipRef, elementRef)}
          style={position.overlayProps.style}
        >
          {content}
        </div>
      )}
    </Fragment>
  );
}
