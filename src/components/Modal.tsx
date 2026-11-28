import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { DismissButton } from '../overlays/DismissButton';
import { FocusScope, type FocusScopeRestoreFocus } from '../overlays/FocusScope';
import type { AriaModalProps } from '../overlays/useModal';
import { useModalOverlay } from '../overlays/useModalOverlay';
import type { AriaOverlayProps } from '../overlays/useOverlay';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';

export interface ModalProps
  extends
    AriaModalProps,
    AriaOverlayProps,
    Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaModalProps | keyof AriaOverlayProps> {
  children: ComponentChildren;
  elementRef?: Ref<HTMLDivElement>;
  /** Whether to prevent the page from scrolling while open. @default true */
  shouldPreventScroll?: boolean;
  /** Whether the modal is performing an entry animation (outside content stays exposed). */
  isEntering?: boolean;
  /** Where focus goes when the modal closes. @default true */
  restoreFocus?: FocusScopeRestoreFocus;
  /** Label of the visually hidden dismiss button rendered when `isDismissable`. */
  dismissButtonLabel?: string;
}

export function Modal({
  children,
  elementRef,
  isOpen = true,
  isDismissable = false,
  isKeyboardDismissDisabled,
  isEntering,
  shouldCloseOnInteractOutside,
  shouldPreventScroll = true,
  restoreFocus = true,
  dismissButtonLabel = 'Dismiss dialog',
  onClose,
  role,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  isDisabled: _isDisabled,
  shouldCloseOnBlur: _shouldCloseOnBlur,
  ...domProps
}: ModalProps) {
  return isOpen ? (
    <FocusScope autoFocus contain restoreFocus={restoreFocus}>
      <ModalInner
        {...domProps}
        aria-describedby={ariaDescribedby}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        dismissButtonLabel={dismissButtonLabel}
        elementRef={elementRef}
        isDismissable={isDismissable}
        isEntering={isEntering}
        isKeyboardDismissDisabled={isKeyboardDismissDisabled}
        onClose={onClose}
        role={role}
        shouldCloseOnInteractOutside={shouldCloseOnInteractOutside}
        shouldPreventScroll={shouldPreventScroll}
      >
        {children}
      </ModalInner>
    </FocusScope>
  ) : null;
}

function ModalInner({
  children,
  elementRef,
  isDismissable,
  isKeyboardDismissDisabled,
  isEntering,
  shouldCloseOnInteractOutside,
  shouldPreventScroll,
  dismissButtonLabel,
  onClose,
  role,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  ...domProps
}: Omit<ModalProps, 'isOpen' | 'restoreFocus'>) {
  const localRef = useRef<HTMLDivElement>(null);
  const { modalProps } = useModalOverlay(
    {
      isOpen: true,
      isDismissable,
      isKeyboardDismissDisabled,
      isEntering,
      shouldCloseOnInteractOutside,
      shouldPreventScroll,
      onClose,
      role,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby,
    },
    localRef,
  );

  return (
    <div
      {...(mergeProps(
        domProps as Record<string, unknown>,
        modalProps as Record<string, unknown>,
      ) as JSX.HTMLAttributes<HTMLDivElement>)}
      ref={mergeRefs(localRef, elementRef)}
    >
      {children}
      {isDismissable && <DismissButton label={dismissButtonLabel} onDismiss={() => onClose?.()} />}
    </div>
  );
}
