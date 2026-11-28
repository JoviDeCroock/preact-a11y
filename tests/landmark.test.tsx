import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNSTABLE_createLandmarkController, useLandmark, type AriaLandmarkRole } from '../src';

interface LandmarkProps {
  children?: ComponentChildren;
  role: AriaLandmarkRole;
  label?: string;
  focus?: (direction: 'forward' | 'backward') => void;
}

function Landmark({ children, role, label, focus }: LandmarkProps) {
  const ref = useRef<HTMLElement>(null);
  const { landmarkProps } = useLandmark({ role, 'aria-label': label, focus }, ref);
  return (
    <section {...landmarkProps} ref={ref}>
      {children}
    </section>
  );
}

function NavAndMain() {
  return (
    <div>
      <Landmark label="Site" role="navigation">
        <a href="/home">Home</a>
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
      </Landmark>
      <Landmark label="Content" role="main">
        <input aria-label="First name" />
      </Landmark>
    </div>
  );
}

const main = () => screen.getByRole('main');
const nav = () => screen.getByRole('navigation');

afterEach(() => vi.restoreAllMocks());

describe('useLandmark', () => {
  it('moves forward and wraps with F6', async () => {
    const user = userEvent.setup();
    render(<NavAndMain />);
    await user.tab();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus();
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    // Wrapping returns to the element that was last focused inside the navigation.
    await user.keyboard('{F6}');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus();
  });

  it('moves backward and wraps with Shift+F6', async () => {
    const user = userEvent.setup();
    render(<NavAndMain />);
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(main()).toHaveFocus();
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(nav()).toHaveFocus();
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(main()).toHaveFocus();
  });

  it('works with a single landmark', async () => {
    const user = userEvent.setup();
    render(
      <Landmark label="Only" role="main">
        <button>Inside</button>
      </Landmark>,
    );
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
  });

  it('restores the last focused element when returning to a landmark', async () => {
    const user = userEvent.setup();
    render(<NavAndMain />);
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole('textbox')).toHaveFocus();
    await user.keyboard('{F6}');
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveFocus();
    await user.keyboard('{F6}');
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('is only focusable (tabIndex=-1) while focused through navigation', async () => {
    const user = userEvent.setup();
    render(<NavAndMain />);
    expect(nav()).not.toHaveAttribute('tabindex');
    expect(main()).not.toHaveAttribute('tabindex');
    await user.keyboard('{F6}');
    expect(nav()).toHaveFocus();
    expect(nav()).toHaveAttribute('tabindex', '-1');
    await user.keyboard('{F6}');
    expect(main()).toHaveAttribute('tabindex', '-1');
    expect(nav()).not.toHaveAttribute('tabindex');
    act(() => (document.activeElement as HTMLElement).blur());
    expect(main()).not.toHaveAttribute('tabindex');
  });

  it('cannot be focused with the mouse', () => {
    render(<NavAndMain />);
    fireEvent.mouseDown(nav());
    fireEvent.mouseUp(nav());
    expect(document.body).toHaveFocus();
  });

  it('focuses the main landmark with Alt+F6, and does nothing without one', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<NavAndMain />);
    await user.tab();
    await user.keyboard('{Alt>}{F6}{/Alt}');
    expect(main()).toHaveFocus();
    unmount();
    render(
      <Landmark label="Site" role="navigation">
        <a href="/home">Home</a>
      </Landmark>,
    );
    await user.tab();
    await user.keyboard('{Alt>}{F6}{/Alt}');
    expect(screen.getByRole('link')).toHaveFocus();
  });

  it('navigates nested landmarks in DOM order', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Landmark label="Outer" role="main">
          <Landmark label="Inner" role="region">
            <button>Inner action</button>
          </Landmark>
          <button>Outer action</button>
        </Landmark>
        <Landmark label="Footer" role="contentinfo">
          <button>Footer action</button>
        </Landmark>
      </>,
    );
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    await user.keyboard('{F6}');
    expect(screen.getByRole('region')).toHaveFocus();
    await user.keyboard('{F6}');
    expect(screen.getByRole('contentinfo')).toHaveFocus();
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(screen.getByRole('region')).toHaveFocus();
    // From inside the inner landmark, the previous landmark is its parent.
    act(() => screen.getByRole('button', { name: 'Inner action' }).focus());
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(main()).toHaveFocus();
    // Focus inside the outer landmark (outside the inner one) is remembered for the outer one.
    act(() => screen.getByRole('button', { name: 'Outer action' }).focus());
    await user.keyboard('{F6}');
    expect(screen.getByRole('button', { name: 'Inner action' })).toHaveFocus();
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(screen.getByRole('button', { name: 'Outer action' })).toHaveFocus();
  });

  it('fires a cancelable event when wrapping forward and backward', async () => {
    const user = userEvent.setup();
    const onNavigation = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener('react-aria-landmark-navigation', onNavigation);
    render(<NavAndMain />);
    await user.tab();
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    expect(onNavigation).toHaveBeenCalledTimes(1);
    expect((onNavigation.mock.calls[0]![0] as CustomEvent).detail).toEqual({
      direction: 'forward',
    });
    act(() => screen.getByRole('link', { name: 'Home' }).focus());
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus();
    expect((onNavigation.mock.calls[1]![0] as CustomEvent).detail).toEqual({
      direction: 'backward',
    });
    window.removeEventListener('react-aria-landmark-navigation', onNavigation);
  });

  it('skips aria-hidden landmarks', async () => {
    const user = userEvent.setup();
    render(
      <Landmark label="Main" role="main">
        <div aria-hidden="true">
          <Landmark label="Region 1" role="region">
            <button>Hidden</button>
          </Landmark>
        </div>
        <Landmark label="Region 2" role="region">
          <button>Visible</button>
        </Landmark>
      </Landmark>,
    );
    const region2 = screen.getByRole('region', { name: 'Region 2' });
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    await user.keyboard('{F6}');
    expect(region2).toHaveFocus();
    await user.keyboard('{F6}');
    expect(main()).toHaveFocus();
    await user.keyboard('{Shift>}{F6}{/Shift}');
    expect(region2).toHaveFocus();
  });

  it('lets landmarks that manage focus handle it themselves', async () => {
    const user = userEvent.setup();
    const focus = vi.fn(() => screen.getByRole('button', { name: 'Managed' }).focus());
    render(
      <>
        <Landmark label="Site" role="navigation">
          <a href="/">Home</a>
        </Landmark>
        <Landmark focus={focus} label="Managed region" role="region">
          <button>Managed</button>
        </Landmark>
      </>,
    );
    await user.keyboard('{F6}{F6}');
    expect(focus).toHaveBeenCalledWith('forward');
    expect(screen.getByRole('button', { name: 'Managed' })).toHaveFocus();
  });

  it('tracks landmarks added to and removed from the DOM', async () => {
    const user = userEvent.setup();
    function Dynamic() {
      const [show, setShow] = useState(true);
      return (
        <>
          <Landmark label="Main" role="main">
            <button onClick={() => setShow((value) => !value)}>Toggle</button>
          </Landmark>
          {show && (
            <Landmark label="Aside" role="complementary">
              <button>Aside</button>
            </Landmark>
          )}
        </>
      );
    }
    render(<Dynamic />);
    await user.click(screen.getByRole('button', { name: 'Toggle' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    await user.keyboard('{F6}');
    expect(screen.getByRole('button', { name: 'Toggle' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Toggle' }));
    await user.keyboard('{F6}');
    expect(screen.getByRole('complementary')).toHaveFocus();
  });

  it('warns about duplicate roles without unique labels', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { unmount } = render(
      <>
        <Landmark label="Primary" role="navigation" />
        <Landmark label="Secondary" role="navigation" />
      </>,
    );
    expect(warn).not.toHaveBeenCalled();
    unmount();
    render(
      <>
        <Landmark role="navigation" />
        <Landmark role="navigation" />
      </>,
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("more than one landmark with the 'navigation' role"),
      expect.any(Array),
    );
  });

  it('warns about duplicate labels for the same role', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <>
        <Landmark label="Same" role="region" />
        <Landmark label="Same" role="region" />
      </>,
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("'Same' label"), expect.any(Array));
  });

  it('ignores Ctrl+F6 and Meta+F6', async () => {
    const user = userEvent.setup();
    render(<NavAndMain />);
    await user.tab();
    await user.keyboard('{Control>}{F6}{/Control}');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus();
  });
});

describe('UNSTABLE_createLandmarkController', () => {
  it('navigates forward, backward, from a given element, and to main', () => {
    render(
      <>
        <Landmark label="Banner" role="banner">
          <button>Top</button>
        </Landmark>
        <Landmark label="Main" role="main" />
        <Landmark label="Footer" role="contentinfo" />
      </>,
    );
    const controller = UNSTABLE_createLandmarkController();
    expect(controller.focusNext()).toBe(true);
    expect(screen.getByRole('banner')).toHaveFocus();
    expect(controller.focusNext()).toBe(true);
    expect(main()).toHaveFocus();
    expect(controller.focusPrevious()).toBe(true);
    expect(screen.getByRole('banner')).toHaveFocus();
    expect(controller.navigate('backward', { from: main() })).toBe(true);
    expect(screen.getByRole('banner')).toHaveFocus();
    expect(controller.navigate('forward', { from: main() })).toBe(true);
    expect(screen.getByRole('contentinfo')).toHaveFocus();
    expect(controller.focusMain()).toBe(true);
    expect(main()).toHaveFocus();
    controller.dispose();
    controller.dispose();
    expect(controller.focusNext()).toBe(false);
    expect(controller.focusMain()).toBe(false);
  });

  it('keeps F6 listeners active while a controller exists without landmarks', () => {
    const controller = UNSTABLE_createLandmarkController();
    expect(controller.focusNext()).toBe(false);
    expect(controller.focusMain()).toBe(false);
    controller.dispose();
  });

  it('starts from the nearest landmark when focus is outside every landmark', () => {
    render(
      <>
        <Landmark label="First" role="region" />
        <button>Between</button>
        <Landmark label="Second" role="complementary" />
      </>,
    );
    const between = screen.getByRole('button', { name: 'Between' });
    const controller = UNSTABLE_createLandmarkController();
    expect(controller.focusNext({ from: between })).toBe(true);
    expect(screen.getByRole('complementary')).toHaveFocus();
    expect(controller.focusPrevious({ from: between })).toBe(true);
    expect(screen.getByRole('region')).toHaveFocus();
    controller.dispose();
  });
});
