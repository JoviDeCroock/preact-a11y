import { act, fireEvent, render, screen, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { Tab, TabList, TabPanel, Tabs, type TabsProps } from '../src/components';

function renderTabs(props: Partial<TabsProps> = {}, locale?: string) {
  const tree = (
    <Tabs {...props}>
      <TabList aria-label="Test">
        <Tab id="a">Alpha</Tab>
        <Tab id="b">Beta</Tab>
        <Tab id="c">Gamma</Tab>
      </TabList>
      <TabPanel id="a">Panel A</TabPanel>
      <TabPanel id="b">Panel B</TabPanel>
      <TabPanel id="c">Panel C</TabPanel>
    </Tabs>
  );
  return render(locale ? <I18nProvider locale={locale}>{tree}</I18nProvider> : tree);
}

describe('Tabs', () => {
  it('selects the first tab by default and links tabs and panels', () => {
    renderTabs();
    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('tabindex', '0');
    expect(tabs[1]).toHaveAttribute('tabindex', '-1');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tabs[0]!.id);
    expect(tabs[0]).toHaveAttribute('aria-controls', panel.id);
    expect(tabs[1]).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('tablist')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('finds the first non-disabled tab and skips disabled tabs', async () => {
    const user = userEvent.setup();
    render(
      <Tabs>
        <TabList aria-label="Test">
          <Tab id="a" isDisabled>
            A
          </Tab>
          <Tab id="b">B</Tab>
          <Tab id="c">C</Tab>
        </TabList>
        <TabPanel id="a">A</TabPanel>
        <TabPanel id="b">B</TabPanel>
        <TabPanel id="c">C</TabPanel>
      </Tabs>,
    );
    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(tabs[1]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(tabs[2]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(tabs[1]).toHaveFocus();
  });

  it('supports disabledKeys and skips them when wrapping', async () => {
    const user = userEvent.setup();
    renderTabs({ disabledKeys: ['c'] });
    const tabs = screen.getAllByRole('tab');
    expect(tabs[2]).toHaveAttribute('data-disabled', 'true');
    await user.tab();
    expect(tabs[0]).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(tabs[1]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(tabs[0]).toHaveFocus();
  });

  it('selects the first tab and makes the panel tabbable when every tab is disabled', async () => {
    const user = userEvent.setup();
    renderTabs({ isDisabled: true });
    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    for (const tab of tabs) expect(tab).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
    await user.click(tabs[1]!);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('only makes the panel tabbable when it has no tabbable content', async () => {
    const user = userEvent.setup();
    render(
      <Tabs>
        <TabList aria-label="Test">
          <Tab id="a">A</Tab>
          <Tab id="b">B</Tab>
        </TabList>
        <TabPanel id="a">
          <button>Inside</button>
        </TabPanel>
        <TabPanel id="b">Text only</TabPanel>
      </Tabs>,
    );
    const panel = screen.getByRole('tabpanel');
    expect(panel).not.toHaveAttribute('tabindex');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Inside' })).toHaveFocus();
    await user.click(screen.getByRole('tab', { name: 'B' }));
    expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex', '0');
  });

  it('calls onSelectionChange and updates the panel id on press', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    renderTabs({ onSelectionChange });
    const tabs = screen.getAllByRole('tab');
    await user.click(tabs[1]!);
    expect(onSelectionChange).toHaveBeenLastCalledWith('b');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('data-selected', 'true');
    expect(tabs[0]).not.toHaveAttribute('data-selected');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B');
    await user.click(tabs[1]!);
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
  });

  it('respects controlled selection', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [key, setKey] = useState('a');
      return (
        <>
          <Tabs selectedKey={key} onSelectionChange={setKey}>
            <TabList aria-label="Test">
              <Tab id="a">A</Tab>
              <Tab id="b">B</Tab>
            </TabList>
            <TabPanel id="a">Panel A</TabPanel>
            <TabPanel id="b">Panel B</TabPanel>
          </Tabs>
          <button onClick={() => setKey('a')}>Reset</button>
        </>
      );
    }
    render(<Controlled />);
    await user.click(screen.getByRole('tab', { name: 'B' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel A');
  });

  it('supports orientation and data attributes', () => {
    renderTabs({ orientation: 'vertical' });
    const tablist = screen.getByRole('tablist');
    expect(tablist).toHaveAttribute('aria-orientation', 'vertical');
    expect(tablist).toHaveAttribute('data-orientation', 'vertical');
    expect(tablist.parentElement).toHaveAttribute('data-orientation', 'vertical');
  });

  it('navigates vertical tabs with up/down and left/right in RTL', async () => {
    const user = userEvent.setup();
    renderTabs({ orientation: 'vertical' }, 'ar-AE');
    const tabs = screen.getAllByRole('tab');
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowUp}');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowLeft}');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  describe.each([
    ['horizontal', 'en-US', 'ArrowLeft', 'ArrowRight'],
    ['horizontal', 'ar-AE', 'ArrowRight', 'ArrowLeft'],
    ['vertical', 'en-US', 'ArrowUp', 'ArrowDown'],
    ['vertical', 'en-US', 'ArrowLeft', 'ArrowRight'],
    ['vertical', 'ar-AE', 'ArrowRight', 'ArrowLeft'],
  ] as const)('focus wrapping in %s tabs (%s)', (orientation, locale, previous, next) => {
    it('wraps focus between the first and last tabs by default', async () => {
      const user = userEvent.setup();
      renderTabs({ orientation }, locale);
      const tabs = screen.getAllByRole('tab');
      await user.tab();
      expect(tabs[0]).toHaveFocus();
      await user.keyboard(`{${previous}}`);
      expect(tabs[2]).toHaveFocus();
      await user.keyboard(`{${next}}`);
      expect(tabs[0]).toHaveFocus();
    });

    it('does not wrap focus when shouldFocusWrap is false', async () => {
      const user = userEvent.setup();
      renderTabs({ orientation, shouldFocusWrap: false }, locale);
      const tabs = screen.getAllByRole('tab');
      await user.tab();
      await user.keyboard(`{${previous}}`);
      expect(tabs[0]).toHaveFocus();
      await user.keyboard(`{${next}}{${next}}`);
      expect(tabs[2]).toHaveFocus();
      await user.keyboard(`{${next}}`);
      expect(tabs[2]).toHaveFocus();
    });
  });

  it('ignores the cross-axis arrows for horizontal tabs and PageUp/PageDown', async () => {
    const user = userEvent.setup();
    renderTabs();
    const tabs = screen.getAllByRole('tab');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(tabs[1]).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowUp}{PageDown}{PageUp}');
    expect(tabs[1]).toHaveFocus();
  });

  it('moves to the first and last tabs with Home and End', async () => {
    const user = userEvent.setup();
    renderTabs();
    const tabs = screen.getAllByRole('tab');
    await user.tab();
    await user.keyboard('{End}');
    expect(tabs[2]).toHaveFocus();
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(tabs[0]).toHaveFocus();
  });

  it('supports manual activation and keeps the focused tab as the tab stop', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Tabs
          defaultSelectedKey="a"
          keyboardActivation="manual"
          onSelectionChange={onSelectionChange}
        >
          <TabList aria-label="Test">
            <Tab id="a">A</Tab>
            <Tab id="b">B</Tab>
            <Tab id="c">C</Tab>
          </TabList>
          <TabPanel id="a">
            <button>Panel A action</button>
          </TabPanel>
          <TabPanel id="b">Panel B</TabPanel>
          <TabPanel id="c">Panel C</TabPanel>
        </Tabs>
      </>,
    );
    const tabs = screen.getAllByRole('tab');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(tabs[1]).toHaveFocus();
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('tabindex', '0');
    expect(onSelectionChange).not.toHaveBeenCalled();
    await user.keyboard(' ');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(onSelectionChange).toHaveBeenLastCalledWith('b');
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onSelectionChange).toHaveBeenLastCalledWith('c');
  });

  it('focuses tabs by typeahead', async () => {
    const user = userEvent.setup();
    renderTabs();
    const tabs = screen.getAllByRole('tab');
    await user.tab();
    await user.keyboard('g');
    expect(tabs[2]).toHaveFocus();
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
  });

  it('only mounts the selected panel unless shouldForceMount is set', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Tabs>
        <TabList aria-label="Test">
          <Tab id="a">A</Tab>
          <Tab id="b">B</Tab>
        </TabList>
        <TabPanel id="a" shouldForceMount>
          Panel A
        </TabPanel>
        <TabPanel id="b">Panel B</TabPanel>
      </Tabs>,
    );
    expect(screen.queryByText('Panel B')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'B' }));
    const forced = container.querySelector('[data-inert]');
    expect(forced).toHaveTextContent('Panel A');
    expect(forced).toHaveAttribute('hidden');
    expect(forced).toHaveAttribute('inert');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B');
  });

  it('sanitizes whitespace in generated ids and supports labelled panels', () => {
    render(
      <Tabs>
        <TabList aria-label="Test">
          <Tab id="first tab">First</Tab>
        </TabList>
        <TabPanel aria-label="Custom label" id="first tab">
          Content
        </TabPanel>
      </Tabs>,
    );
    const tab = screen.getByRole('tab');
    expect(tab.id).not.toMatch(/\s/);
    const panel = screen.getByRole('tabpanel', { name: 'Custom label' });
    expect(panel.id).not.toMatch(/\s/);
  });

  it('supports nested tabs independently', async () => {
    const user = userEvent.setup();
    render(
      <Tabs>
        <TabList aria-label="Outer">
          <Tab id="outer-a">Outer A</Tab>
          <Tab id="outer-b">Outer B</Tab>
        </TabList>
        <TabPanel id="outer-a">
          <Tabs>
            <TabList aria-label="Inner">
              <Tab id="inner-a">Inner A</Tab>
              <Tab id="inner-b">Inner B</Tab>
            </TabList>
            <TabPanel id="inner-a">Inner panel A</TabPanel>
            <TabPanel id="inner-b">Inner panel B</TabPanel>
          </Tabs>
        </TabPanel>
        <TabPanel id="outer-b">Outer panel B</TabPanel>
      </Tabs>,
    );
    const inner = screen.getByRole('tablist', { name: 'Inner' });
    const innerTabs = within(inner).getAllByRole('tab');
    expect(innerTabs[0]).toHaveAttribute('aria-selected', 'true');
    act(() => innerTabs[0]!.focus());
    await user.keyboard('{ArrowRight}');
    expect(innerTabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Outer A' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(innerTabs[0]).toHaveFocus();
  });

  it('ignores keyboard interaction on a disabled tab', () => {
    const onSelectionChange = vi.fn();
    renderTabs({ onSelectionChange, disabledKeys: ['b'] });
    const disabled = screen.getByRole('tab', { name: 'Beta' });
    fireEvent.keyDown(disabled, { key: 'ArrowRight' });
    fireEvent.click(disabled);
    expect(onSelectionChange).not.toHaveBeenCalled();
  });
});
