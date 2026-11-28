import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { useComboBox, useMenu, useMenuItem, useMenuTrigger, useSelect } from '../src';

function HookMenu({
  onAction,
  autoFocus,
}: {
  onAction: (key: string, interaction?: unknown) => void;
  autoFocus?: boolean | 'first' | 'last';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [focusedKey, setFocusedKey] = useState<string>();
  const { menuProps } = useMenu(
    {
      'aria-label': 'Hook menu',
      autoFocus,
      focusedKey,
      onAction,
      onFocusedKeyChange: setFocusedKey,
    },
    ref,
  );
  return (
    <div {...menuProps} ref={ref}>
      {['one', 'two'].map((key) => (
        <div data-key={key} id={key} key={key} role="menuitem">
          {key}
        </div>
      ))}
    </div>
  );
}

function HookItem({
  itemKey,
  ...props
}: Omit<Parameters<typeof useMenuItem>[0], 'key'> & { itemKey: string }) {
  const { menuItemProps } = useMenuItem({ ...props, key: itemKey });
  return <div {...menuItemProps}>{itemKey}</div>;
}

describe('useMenu / useMenuItem', () => {
  it('calls the menu-level onAction for keyboard activation of plain items', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<HookMenu autoFocus="last" onAction={onAction} />);
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(menu).toHaveAttribute('aria-activedescendant', 'two'));
    await user.keyboard(' ');
    expect(onAction).toHaveBeenLastCalledWith('two', { pointerType: 'keyboard', key: ' ' });
  });

  it('focuses the menu without an item when autoFocus is true', async () => {
    render(<HookMenu autoFocus onAction={vi.fn()} />);
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(menu).toHaveFocus());
    expect(menu).not.toHaveAttribute('aria-activedescendant');
  });

  it('focuses the first item when tabbed into', async () => {
    const user = userEvent.setup();
    render(<HookMenu onAction={vi.fn()} />);
    await user.tab();
    expect(screen.getByRole('menu')).toHaveAttribute('aria-activedescendant', 'one');
  });

  it('derives roles from the selection mode and reports pointer types', () => {
    const onAction = vi.fn();
    render(
      <>
        <HookItem id="a" itemKey="a" onAction={onAction} selectionMode="multiple" />
        <HookItem id="b" isSelected itemKey="b" selectionMode="single" />
        <HookItem
          aria-haspopup="menu"
          id="c"
          itemKey="c"
          onAction={onAction}
          selectionMode="single"
        />
        <HookItem id="d" isDisabled itemKey="d" onAction={onAction} />
      </>,
    );
    expect(screen.getByRole('menuitemcheckbox')).not.toBeChecked();
    expect(screen.getByRole('menuitemradio')).toBeChecked();
    const trigger = screen.getByRole('menuitem', { name: 'c' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-checked');

    fireEvent.click(screen.getByRole('menuitemcheckbox'), { detail: 0 });
    expect(onAction).toHaveBeenLastCalledWith('a', { pointerType: 'virtual' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'd' }));
    expect(onAction).toHaveBeenCalledTimes(1);

    // A mouse press that started elsewhere and is released over the item activates it.
    fireEvent.pointerUp(screen.getByRole('menuitemcheckbox'), { button: 0, pointerType: 'mouse' });
    expect(onAction).toHaveBeenLastCalledWith('a', { pointerType: 'mouse' });
    expect(onAction).toHaveBeenCalledTimes(2);
  });
});

function HookTrigger() {
  const [isOpen, setOpen] = useState(false);
  const [strategy, setStrategy] = useState<string>();
  const { menuTriggerProps, menuProps } = useMenuTrigger({
    isOpen,
    triggerId: 'trigger',
    menuId: 'menu',
    onOpenChange(next, focusStrategy) {
      setOpen(next);
      setStrategy(focusStrategy);
    },
  });
  return (
    <>
      <button {...menuTriggerProps}>Open</button>
      {isOpen && (
        <div
          data-autofocus={String(menuProps.autoFocus)}
          data-strategy={strategy}
          id={menuProps.id}
        >
          menu
        </div>
      )}
    </>
  );
}

describe('useMenuTrigger', () => {
  it('opens on touch release and on virtual clicks with focus on the first item', () => {
    render(<HookTrigger />);
    const trigger = screen.getByRole('button');
    fireEvent.pointerDown(trigger, { button: 0, pointerType: 'touch' });
    expect(screen.queryByText('menu')).not.toBeInTheDocument();
    fireEvent.click(trigger, { detail: 1 });
    expect(screen.getByText('menu')).not.toHaveAttribute('data-strategy');
    fireEvent.click(trigger, { detail: 1 });
    expect(screen.queryByText('menu')).not.toBeInTheDocument();
    fireEvent.click(trigger, { detail: 0 });
    expect(screen.getByText('menu')).toHaveAttribute('data-strategy', 'first');
  });
});

function HookSelect() {
  const [isOpen, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { labelProps, triggerProps, menuProps } = useSelect({
    isOpen,
    triggerId: 'select-trigger',
    listBoxId: 'select-list',
    valueId: 'select-value',
    'aria-label': 'Size',
    triggerRef,
    onOpenChange: setOpen,
  });
  return (
    <>
      <span {...labelProps}>Visible text</span>
      <button {...triggerProps} ref={triggerRef}>
        <span id="select-value">Medium</span>
      </button>
      {isOpen && (
        <div aria-labelledby={menuProps['aria-labelledby']} id={menuProps.id} role="listbox" />
      )}
    </>
  );
}

describe('useSelect', () => {
  it('labels the trigger and listbox with aria-label when there is no label element', async () => {
    const user = userEvent.setup();
    render(<HookSelect />);
    const trigger = screen.getByRole('button');
    expect(trigger).toHaveAttribute('aria-labelledby', 'select-value select-trigger');
    expect(trigger).toHaveAccessibleName('Medium Size');
    await user.click(screen.getByText('Visible text'));
    expect(trigger).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-labelledby', 'select-trigger');
  });
});

function HookComboBox() {
  const [isOpen, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const navigate = vi.fn();
  const { inputProps, buttonProps, listBoxProps } = useComboBox({
    isOpen,
    inputValue: value,
    inputId: 'cb-input',
    listBoxId: 'cb-list',
    'aria-label': 'Fruit',
    activeDescendant: undefined,
    onInputChange: setValue,
    onOpenChange: setOpen,
    onNavigate: navigate,
    onSelectionAction: vi.fn(),
  });
  return (
    <>
      <input {...inputProps} />
      <button {...buttonProps}>▾</button>
      {isOpen && <div {...listBoxProps} />}
    </>
  );
}

describe('useComboBox', () => {
  it('closes without onCommit/onRevert handlers via Enter, Escape, and Tab', async () => {
    const user = userEvent.setup();
    render(<HookComboBox />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await user.type(input, 'a');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button'));
    expect(input).toHaveFocus();
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
