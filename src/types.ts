import type { TargetedMouseEvent } from './preactTypes';

export type PointerType = 'keyboard' | 'mouse' | 'pen' | 'touch' | 'virtual';

export interface PressEvent {
  /** The type of press event being fired. */
  type: 'press' | 'pressstart' | 'pressend' | 'pressup';
  /** The pointer type that triggered the press event. */
  pointerType: PointerType;
  /** The target element of the press event. */
  target: Element;
  /** Whether the shift keyboard modifier was held during the press event. */
  shiftKey: boolean;
  /** Whether the ctrl keyboard modifier was held during the press event. */
  ctrlKey: boolean;
  /** Whether the meta keyboard modifier was held during the press event. */
  metaKey: boolean;
  /** Whether the alt keyboard modifier was held during the press event. */
  altKey: boolean;
  /** X position relative to the target. */
  x: number;
  /** Y position relative to the target. */
  y: number;
  /** The key that triggered the press event, if it was triggered by the keyboard. */
  key?: string;
  /**
   * By default, press events stop propagation to parent elements. In cases where a handler
   * decides not to handle a specific event, it can call `continuePropagation()` to allow a parent
   * to handle it.
   */
  continuePropagation(): void;
  /**
   * Prevents the default behavior of the DOM event that triggered this press event.
   * @deprecated Preact A11y extension; prefer handling the DOM event directly.
   */
  preventDefault(): void;
}

export interface PressEvents {
  /** Handler that is called when the press is released over the target. */
  onPress?: (event: PressEvent) => void;
  /** Handler that is called when a press interaction starts. */
  onPressStart?: (event: PressEvent) => void;
  /**
   * Handler that is called when a press interaction ends, either over the target or when the
   * pointer leaves the target.
   */
  onPressEnd?: (event: PressEvent) => void;
  /** Handler that is called when the press state changes. */
  onPressChange?: (isPressed: boolean) => void;
  /**
   * Handler that is called when a press is released over the target, regardless of whether it
   * started on the target or not.
   */
  onPressUp?: (event: PressEvent) => void;
  /**
   * **Not recommended – use `onPress` instead.** `onClick` is an alias for `onPress` provided for
   * compatibility with other libraries. `onPress` provides additional event details for non-mouse
   * interactions.
   */
  onClick?: (event: TargetedMouseEvent<Element>) => void;
}

export interface PressProps extends PressEvents {
  /** Whether the target is in a controlled press state (e.g. an overlay it triggers is open). */
  isPressed?: boolean;
  /** Whether the press events should be disabled. */
  isDisabled?: boolean;
  /** Whether the target should not receive focus on press. */
  preventFocusOnPress?: boolean;
  /**
   * Whether press events should be canceled when the pointer leaves the target while pressed.
   * By default, this is `false`, which means if the pointer returns back over the target while
   * still pressed, onPressStart will be fired again. If set to `true`, the press is canceled
   * when the pointer leaves the target and onPressStart will not be fired if the pointer returns.
   */
  shouldCancelOnPointerExit?: boolean;
  /** Whether text selection should be enabled on the pressable element. */
  allowTextSelectionOnPress?: boolean;
}
