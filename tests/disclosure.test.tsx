import { act, fireEvent, render, renderHook, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { useDisclosure } from '../src/disclosure/useDisclosure';
import {
  Disclosure,
  DisclosureGroup,
  DisclosurePanel,
  DisclosureTrigger,
} from '../src/components/Disclosure';

function Composed(props: Parameters<typeof Disclosure>[0] extends infer P ? Partial<P> : never) {
  return (
    <Disclosure data-testid="disclosure" {...props}>
      <h3>
        <DisclosureTrigger>Trigger</DisclosureTrigger>
      </h3>
      <DisclosurePanel>
        <p>Content</p>
      </DisclosurePanel>
    </Disclosure>
  );
}

describe('useDisclosure', () => {
  it('returns aria attributes for the collapsed and expanded states', () => {
    const { result, rerender } = renderHook(({ isExpanded }) => useDisclosure({ isExpanded }), {
      initialProps: { isExpanded: false },
    });
    expect(result.current.buttonProps['aria-expanded']).toBe(false);
    expect(result.current.panelProps.hidden).toBe(true);
    expect(result.current.panelProps['aria-hidden']).toBe(true);
    expect(result.current.buttonProps['aria-controls']).toBe(result.current.panelProps.id);
    expect(result.current.panelProps['aria-labelledby']).toBe(result.current.buttonProps.id);
    rerender({ isExpanded: true });
    expect(result.current.buttonProps['aria-expanded']).toBe(true);
    expect(result.current.panelProps.hidden).toBe(false);
    expect(result.current.panelProps['aria-hidden']).toBeUndefined();
  });

  it('uses hidden="until-found" and expands on beforematch', () => {
    const panel = document.createElement('div');
    document.body.append(panel);
    const ref = { current: panel };
    const onExpandedChange = vi.fn();
    const { result } = renderHook(() => useDisclosure({ onExpandedChange }, ref));
    expect(panel.getAttribute('hidden')).toBe('until-found');
    act(() => {
      panel.dispatchEvent(new Event('beforematch', { bubbles: true }));
    });
    expect(result.current.isExpanded).toBe(true);
    expect(panel.hasAttribute('hidden')).toBe(false);
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    panel.remove();
  });

  it('keeps a controlled, closed panel hidden after beforematch', async () => {
    vi.useFakeTimers();
    try {
      const panel = document.createElement('div');
      document.body.append(panel);
      const ref = { current: panel };
      const onExpandedChange = vi.fn();
      const { result } = renderHook(() =>
        useDisclosure({ isExpanded: false, onExpandedChange }, ref),
      );
      act(() => {
        panel.dispatchEvent(new Event('beforematch'));
        // Simulate the browser revealing the match.
        panel.removeAttribute('hidden');
      });
      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(result.current.isExpanded).toBe(false);
      expect(panel.getAttribute('hidden')).toBe('until-found');
      expect(onExpandedChange).toHaveBeenCalledTimes(1);
      expect(onExpandedChange).toHaveBeenCalledWith(true);
      panel.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not toggle when disabled and keeps the panel hidden', () => {
    const onExpandedChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ isDisabled }) => useDisclosure({ isDisabled, onExpandedChange }),
      { initialProps: { isDisabled: true } },
    );
    expect(result.current.buttonProps.disabled).toBe(true);
    act(() => (result.current.buttonProps.onClick as () => void)());
    expect(onExpandedChange).not.toHaveBeenCalled();
    rerender({ isDisabled: false });
    expect(result.current.panelProps.hidden).toBe(true);
  });
});

describe('Disclosure', () => {
  it('toggles the composed trigger and panel', async () => {
    const user = userEvent.setup();
    render(<Composed />);
    const disclosure = screen.getByTestId('disclosure');
    const button = screen.getByRole('button', { name: 'Trigger' });
    const content = screen.getByText('Content');
    const panel = content.parentElement!;
    expect(panel).toHaveAttribute('role', 'group');
    expect(panel).toHaveAttribute('hidden', 'until-found');
    expect(disclosure).not.toHaveAttribute('data-expanded');
    expect(content).not.toBeVisible();
    expect(button).toHaveAttribute('aria-controls', panel.id);

    await user.click(button);
    expect(disclosure).toHaveAttribute('data-expanded', 'true');
    expect(button).toHaveAttribute('data-expanded', 'true');
    expect(content).toBeVisible();
    expect(screen.getByRole('group', { name: 'Trigger' })).toBe(panel);

    await user.click(button);
    expect(disclosure).not.toHaveAttribute('data-expanded');
    expect(panel).toHaveAttribute('hidden', 'until-found');
  });

  it('supports the disabled state', () => {
    render(<Composed isDisabled />);
    expect(screen.getByTestId('disclosure')).toHaveAttribute('data-disabled', 'true');
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByText('Content')).not.toBeVisible();
  });

  it('expands a disabled disclosure via isExpanded', () => {
    render(<Composed isDisabled isExpanded />);
    expect(screen.getByText('Content')).toBeVisible();
  });

  it('supports a controlled isExpanded prop', async () => {
    const onExpandedChange = vi.fn();
    const user = userEvent.setup();
    render(<Composed isExpanded onExpandedChange={onExpandedChange} />);
    await user.click(screen.getByRole('button'));
    expect(onExpandedChange).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('disclosure')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByText('Content')).toBeVisible();
  });

  it('does not toggle on repeated keydown events', async () => {
    const onExpandedChange = vi.fn();
    const user = userEvent.setup();
    render(<Composed onExpandedChange={onExpandedChange} />);
    await user.tab();
    expect(screen.getByRole('button')).toHaveFocus();
    await user.keyboard('{Enter>4/}');
    expect(screen.getByText('Content')).toBeVisible();
    expect(onExpandedChange).toHaveBeenCalledTimes(1);
    await user.keyboard('{Enter>4/}');
    expect(screen.getByText('Content')).not.toBeVisible();
    expect(onExpandedChange).toHaveBeenCalledTimes(2);
  });

  it('toggles with Space and reports keyboard focus within', async () => {
    const user = userEvent.setup();
    render(<Composed />);
    await user.tab();
    expect(screen.getByTestId('disclosure')).toHaveAttribute('data-focus-visible-within', 'true');
    await user.keyboard(' ');
    expect(screen.getByText('Content')).toBeVisible();
  });

  it('expands from find-in-page through the panel', () => {
    render(<Composed />);
    const panel = screen.getByText('Content').parentElement!;
    act(() => {
      fireEvent(panel, new Event('beforematch'));
    });
    expect(screen.getByTestId('disclosure')).toHaveAttribute('data-expanded', 'true');
    expect(panel).not.toHaveAttribute('hidden');
  });

  it('supports nested disclosures', async () => {
    const user = userEvent.setup();
    render(
      <Disclosure data-testid="outer">
        <DisclosureTrigger>Outer</DisclosureTrigger>
        <DisclosurePanel>
          <Disclosure data-testid="inner">
            <DisclosureTrigger>Inner</DisclosureTrigger>
            <DisclosurePanel>Inner content</DisclosurePanel>
          </Disclosure>
        </DisclosurePanel>
      </Disclosure>,
    );
    await user.click(screen.getByRole('button', { name: 'Outer' }));
    await user.click(screen.getByRole('button', { name: 'Inner' }));
    expect(screen.getByTestId('outer')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('inner')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByText('Inner content')).toBeVisible();
  });

  it('throws when parts are rendered outside a disclosure', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<DisclosureTrigger>Orphan</DisclosureTrigger>)).toThrow(
      /inside <Disclosure>/,
    );
    vi.restoreAllMocks();
  });
});

function Group(props: Partial<Parameters<typeof DisclosureGroup>[0]>) {
  return (
    <DisclosureGroup data-testid="group" {...props}>
      <Disclosure data-testid="one" id="one" title="One">
        One content
      </Disclosure>
      <Disclosure data-testid="two" id="two" title="Two">
        Two content
      </Disclosure>
    </DisclosureGroup>
  );
}

describe('DisclosureGroup', () => {
  it('only allows one disclosure to be expanded at a time by default', async () => {
    const user = userEvent.setup();
    render(<Group />);
    await user.click(screen.getByRole('button', { name: 'One' }));
    expect(screen.getByTestId('one')).toHaveAttribute('data-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Two' }));
    expect(screen.getByTestId('one')).not.toHaveAttribute('data-expanded');
    expect(screen.getByTestId('two')).toHaveAttribute('data-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Two' }));
    expect(screen.getByTestId('two')).not.toHaveAttribute('data-expanded');
  });

  it('allows multiple disclosures when allowsMultipleExpanded is set', async () => {
    const user = userEvent.setup();
    render(<Group allowsMultipleExpanded />);
    await user.click(screen.getByRole('button', { name: 'One' }));
    await user.click(screen.getByRole('button', { name: 'Two' }));
    expect(screen.getByTestId('one')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('two')).toHaveAttribute('data-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'One' }));
    expect(screen.getByTestId('one')).not.toHaveAttribute('data-expanded');
  });

  it('supports controlled expandedKeys and reports changes', async () => {
    const onExpandedChange = vi.fn();
    const user = userEvent.setup();
    function Controlled() {
      const [keys, setKeys] = useState<Set<string>>(new Set(['one']));
      return (
        <Group
          expandedKeys={keys}
          onExpandedChange={(next) => {
            onExpandedChange(next);
            setKeys(next);
          }}
        />
      );
    }
    render(<Controlled />);
    expect(screen.getByTestId('one')).toHaveAttribute('data-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Two' }));
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['two']));
    expect(screen.getByTestId('two')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('one')).not.toHaveAttribute('data-expanded');
  });

  it('collapses extra default keys when multiple expansion is not allowed', () => {
    render(<Group defaultExpandedKeys={['one', 'two']} />);
    expect(screen.getByTestId('one')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('two')).not.toHaveAttribute('data-expanded');
  });

  it('disables every disclosure when the group is disabled', () => {
    render(<Group isDisabled />);
    expect(screen.getByTestId('group')).toHaveAttribute('data-disabled', 'true');
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
    expect(screen.getByTestId('one')).toHaveAttribute('data-disabled', 'true');
  });
});
