// @ts-nocheck -- ported from React Aria's useOverlayPosition tests.
/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { fireEvent, render } from '@testing-library/preact';
import { Fragment } from 'preact';
import { useRef } from 'preact/hooks';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOverlayPosition } from '../src/overlays/useOverlayPosition';

function Example({
  triggerTop = 250,
  containerStyle = { width: '600px', height: '600px' } as Record<string, unknown>,
  ...props
}) {
  let targetRef = useRef(null);
  let containerRef = useRef(null);
  let overlayRef = useRef(null);
  let { overlayProps, placement, arrowProps } = useOverlayPosition({
    targetRef,
    overlayRef,
    arrowSize: 8,
    ...props,
  });
  let style = { width: '300px', height: '200px', ...overlayProps.style };
  return (
    <Fragment>
      <div
        ref={targetRef}
        data-testid="trigger"
        style={{ left: '10px', top: `${triggerTop}px`, width: '100px', height: '100px' }}
      >
        Trigger
      </div>
      <div ref={containerRef} data-testid="container" style={containerStyle}>
        <div ref={overlayRef} data-testid="overlay" style={style}>
          <div data-testid="arrow" {...arrowProps} />
          placement: {placement}
        </div>
      </div>
    </Fragment>
  );
}

let original = window.HTMLElement.prototype.getBoundingClientRect;
const originalVisualViewport = window.visualViewport;
afterAll(() => {
  HTMLElement.prototype.getBoundingClientRect = original;
  delete HTMLElement.prototype.clientHeight;
  delete HTMLElement.prototype.clientWidth;
  window.visualViewport = originalVisualViewport;
  document.body.style.margin = '';
  vi.restoreAllMocks();
});
HTMLElement.prototype.getBoundingClientRect = function () {
  let rect = original.apply(this);
  if (this.tagName === 'BODY') {
    return {
      ...rect,
      height: this.clientHeight,
      width: this.clientWidth,
    };
  }
  return {
    ...rect,
    left: parseInt(this.style.left, 10) || 0,
    top: parseInt(this.style.top, 10) || 0,
    right: parseInt(this.style.right, 10) || 0,
    bottom: parseInt(this.style.bottom, 10) || 0,
    width: parseInt(this.style.width, 10) || 0,
    height: parseInt(this.style.height, 10) || 0,
  };
};

/** Simulates a scroll that moves the trigger relative to the viewport. */
function moveTrigger() {
  const trigger = document.querySelector<HTMLElement>('[data-testid="trigger"]')!;
  trigger.style.top = `${(parseInt(trigger.style.top, 10) || 0) - 50}px`;
}

describe('useOverlayPosition', function () {
  beforeEach(() => {
    window.visualViewport = {
      offsetTop: 0,
      height: 768,
      offsetLeft: 0,
      scale: 1,
      width: 500,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
      onresize: () => {},
      onscroll: () => {},
      pageLeft: 0,
      pageTop: 0,
    } as VisualViewport;
    document.body.style.margin = '0'; // jsdom defaults to having a margin of 8px, we should fix this down the line
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      value: 768,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 500 });

    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
      function (this: HTMLElement) {
        return parseInt(this.style.width, 10) || 0;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
      function (this: HTMLElement) {
        return parseInt(this.style.height, 10) || 0;
      },
    );
  });

  it('should position the overlay relative to the trigger', function () {
    let res = render(<Example />);
    let overlay = res.getByTestId('overlay');
    let arrow = res.getByTestId('arrow');

    expect(overlay).toHaveStyle(`
      position: absolute;
      z-index: 100000;
      left: 12px;
      top: 350px;
      max-height: 406px;
    `);

    expect(overlay).toHaveTextContent('placement: bottom');
    // Arrow should be placed in the center of the button aka trigger left + trigger width / 2 - overlay left.
    expect(arrow).toHaveStyle(`
      left: 48px;
    `);
  });

  it('should position the overlay relative to the trigger at top', function () {
    let res = render(<Example placement="top" />);
    let overlay = res.getByTestId('overlay');
    let arrow = res.getByTestId('arrow');

    expect(overlay).toHaveStyle(`
      position: absolute;
      z-index: 100000;
      left: 12px;
      bottom: 350px;
      max-height: 238px;
    `);

    expect(overlay).toHaveTextContent('placement: top');
    expect(arrow).toHaveStyle(`
      left: 48px;
    `);
  });

  it('should update the position on window resize', function () {
    let res = render(<Example triggerTop={400} />);
    let overlay = res.getByTestId('overlay');

    expect(overlay).toHaveStyle(`
      left: 12px;
      top: 500px;
      max-height: 256px;
    `);

    expect(overlay).toHaveTextContent('placement: bottom');

    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: 1000 });
    fireEvent(window, new Event('resize'));

    expect(overlay).toHaveStyle(`
      left: 12px;
      top: 500px;
      max-height: 488px;
    `);

    expect(overlay).toHaveTextContent('placement: bottom');
  });

  it('should update the position on props change', function () {
    let res = render(<Example />);
    let overlay = res.getByTestId('overlay');

    expect(overlay).toHaveStyle(`
      left: 12px;
      top: 350px;
      max-height: 406px;
    `);

    res.rerender(<Example offset={20} />);

    expect(overlay).toHaveStyle(`
      left: 12px;
      top: 370px;
      max-height: 386px;
    `);
  });

  it("should update the overlay's maxHeight by the given one if it's smaller than available viewport height.", function () {
    let res = render(<Example maxHeight={450} />);
    let overlay = res.getByTestId('overlay');

    expect(overlay).toHaveStyle(`
      left: 12px;
      top: 350px;
      max-height: 406px;
    `);

    res.rerender(<Example maxHeight={150} />);

    expect(overlay).toHaveStyle(`
      left: 12px;
      top: 350px;
      max-height: 150px;
    `);
  });

  it('should close the overlay when the trigger scrolls', function () {
    let onClose = vi.fn();
    let res = render(
      <div data-testid="scrollable">
        <Example isOpen onClose={onClose} />
      </div>,
    );

    let scrollable = res.getByTestId('scrollable');
    moveTrigger();
    fireEvent.scroll(scrollable);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should not close the overlay when an adjacent scrollable region scrolls', function () {
    let onClose = vi.fn();
    let res = render(
      <div>
        <Example isOpen onClose={onClose} />
        <div data-testid="scrollable">test</div>
      </div>,
    );

    let scrollable = res.getByTestId('scrollable');
    fireEvent.scroll(scrollable);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should close the overlay when the body scrolls', function () {
    let onClose = vi.fn();
    render(<Example isOpen onClose={onClose} />);

    moveTrigger();
    fireEvent.scroll(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should close the overlay when the document scrolls', function () {
    let onClose = vi.fn();
    render(<Example isOpen onClose={onClose} />);

    moveTrigger();
    fireEvent.scroll(document);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should close the overlay when target is window in a scroll event', function () {
    let onClose = vi.fn();
    render(<Example isOpen onClose={onClose} />);

    moveTrigger();
    fireEvent.scroll(window);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores scroll events that did not move a measurable trigger', function () {
    // Focusing an off-screen trigger scrolls it into view before its overlay opens; the
    // resulting (late) scroll event must not close the overlay that just opened.
    let rect = { top: 100, left: 20 };
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(
        () => ({ ...rect, width: 40, height: 20, right: 0, bottom: 0, x: 0, y: 0 }) as DOMRect,
      );
    try {
      let onClose = vi.fn();
      render(<Example isOpen onClose={onClose} />);
      fireEvent.scroll(document);
      expect(onClose).not.toHaveBeenCalled();

      rect = { top: 60, left: 20 };
      fireEvent.scroll(document);
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('arrow should be hidden when using assistive technologies', function () {
    let res = render(<Example />);
    let arrow = res.getByTestId('arrow');

    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow).toHaveAttribute('role', 'presentation');
  });

  it('does not close on scroll when onClose is null', function () {
    let res = render(
      <div data-testid="scrollable">
        <Example isOpen onClose={null} />
      </div>,
    );
    fireEvent.scroll(res.getByTestId('scrollable'));
    fireEvent.scroll(document.body);
    // Nothing to assert beyond not throwing; the overlay stays positioned.
    expect(res.getByTestId('overlay')).toHaveTextContent('placement: bottom');
  });

  it('ignores scrolling inside an input', function () {
    let onClose = vi.fn();
    let res = render(
      <div>
        <Example isOpen onClose={onClose} />
      </div>,
    );
    let input = document.createElement('input');
    res.getByTestId('trigger').appendChild(input);
    fireEvent.scroll(input);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('flips to the opposite side when there is not enough room', function () {
    let res = render(<Example triggerTop={600} />);
    expect(res.getByTestId('overlay')).toHaveTextContent('placement: top');
  });

  it('does not flip when shouldFlip is false', function () {
    let res = render(<Example shouldFlip={false} triggerTop={600} />);
    expect(res.getByTestId('overlay')).toHaveTextContent('placement: bottom');
  });

  it('does not position while closed', function () {
    let res = render(<Example isOpen={false} />);
    let overlay = res.getByTestId('overlay');
    expect(overlay).toHaveTextContent('placement:');
    expect(overlay).not.toHaveTextContent('bottom');
  });

  it('does not reposition on resize when shouldUpdatePosition is false', function () {
    let res = render(<Example shouldUpdatePosition={false} triggerTop={400} />);
    let overlay = res.getByTestId('overlay');
    expect(overlay).not.toHaveStyle('top: 500px');
    fireEvent(window, new Event('resize'));
    expect(overlay).not.toHaveStyle('top: 500px');
  });
});

describe('useOverlayPosition with positioned container', () => {
  let stubs: any[] = [];
  let realGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect;
  let realGetComputedStyle = window.getComputedStyle;
  beforeEach(() => {
    window.visualViewport = {
      offsetTop: 0,
      height: 768,
      offsetLeft: 0,
      scale: 1,
      width: 500,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
      onresize: () => {},
      onscroll: () => {},
      pageLeft: 0,
      pageTop: 0,
    } as VisualViewport;
    document.body.style.margin = '0';
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      value: 768,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 500 });
    stubs.push(
      vi
        .spyOn(window.HTMLElement.prototype, 'offsetParent', 'get')
        .mockImplementation(function (this: HTMLElement) {
          // Make sure container is is the offsetParent of overlay
          if (this.attributes.getNamedItem('data-testid')?.value === 'overlay') {
            return document.querySelector('[data-testid="container"]');
          } else {
            return null;
          }
        }),
      vi
        .spyOn(window.HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          return realGetBoundingClientRect.apply(this);
        }),
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
        if (element.attributes.getNamedItem('data-testid')?.value === 'container') {
          const sty = realGetComputedStyle(element);
          sty.position = 'relative';
          return sty;
        } else {
          return realGetComputedStyle(element);
        }
      }),
      vi
        .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
        .mockImplementation(function (this: HTMLElement) {
          return parseInt(this.style.width, 10) || 0;
        }),
      vi
        .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
        .mockImplementation(function (this: HTMLElement) {
          return parseInt(this.style.height, 10) || 0;
        }),
    );
  });

  afterEach(() => {
    stubs.forEach((stub) => stub.mockReset());
    stubs.length = 0;
  });

  it('should position the overlay relative to the trigger', function () {
    let res = render(
      <Example containerStyle={{ top: '150px', left: '0px', width: '400px', height: '400px' }} />,
    );
    let overlay = res.getByTestId('overlay');
    let arrow = res.getByTestId('arrow');

    // Usually top is at 350, but because container is already offset by 150,
    // top should only be 200.
    expect(overlay).toHaveStyle(`
      position: absolute;
      z-index: 100000;
      left: 12px;
      top: 200px;
      max-height: 406px;
    `);

    expect(overlay).toHaveTextContent('placement: bottom');
    expect(arrow).toHaveStyle(`
      left: 48px;
    `);
  });

  it('should position the overlay relative to the trigger at top', function () {
    let res = render(
      <Example
        placement="top"
        containerStyle={{ top: '150px', left: '0px', width: '400px', height: '400px' }}
      />,
    );
    let overlay = res.getByTestId('overlay');
    let arrow = res.getByTestId('arrow');

    // Expect bottom to be at 300; the top of the trigger is 250; container positioned
    // at 150, so relative to container it is 100, from the bottom of the container
    // of height 400 is 300.
    expect(overlay).toHaveStyle(`
      position: absolute;
      z-index: 100000;
      left: 12px;
      bottom: 300px;
      max-height: 238px;
    `);

    expect(overlay).toHaveTextContent('placement: top');
    expect(arrow).toHaveStyle(`
      left: 48px;
    `);
  });
});
