import { fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import {
  GridList,
  GridListItem,
  GridListSection,
  GridListSelectionCheckbox,
  type GridListProps,
} from '../src/components';

function active(grid: HTMLElement) {
  const id = grid.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.getAttribute('aria-label') : undefined;
}

function selectedRows() {
  return screen
    .getAllByRole('row')
    .filter((row) => row.getAttribute('aria-selected') === 'true')
    .map((row) => row.getAttribute('aria-label'));
}

function Pets(props: Partial<GridListProps> & { withCheckbox?: boolean }) {
  const { withCheckbox, ...gridProps } = props;
  return (
    <GridList aria-label="Pets" {...gridProps}>
      {['Cat', 'Dog', 'Kangaroo'].map((name) => (
        <GridListItem id={name.toLowerCase()} key={name} textValue={name}>
          {withCheckbox && <GridListSelectionCheckbox />}
          {name}
          <button>Info {name}</button>
        </GridListItem>
      ))}
    </GridList>
  );
}

async function focusGrid(user: ReturnType<typeof userEvent.setup>) {
  await user.tab();
  const grid = screen.getByRole('grid');
  expect(grid).toHaveFocus();
  return grid;
}

describe('GridList', () => {
  it('navigates enabled rows, performs actions, selects, and clears', async () => {
    const onSelectionChange = vi.fn();
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(
      <GridList
        aria-label="Projects"
        onAction={onAction}
        onSelectionChange={onSelectionChange}
        selectionMode="multiple"
      >
        <GridListItem id="alpha" textValue="Alpha">
          Alpha <GridListSelectionCheckbox /> <button>Open Alpha</button>
        </GridListItem>
        <GridListItem id="beta" isDisabled textValue="Beta">
          Beta
        </GridListItem>
        <GridListItem id="gamma" textValue="Gamma">
          Gamma <GridListSelectionCheckbox /> <button>Open Gamma</button>
        </GridListItem>
      </GridList>,
    );
    const grid = screen.getByRole('grid', { name: 'Projects' });
    await user.click(grid);
    expect(grid).toHaveAttribute('aria-activedescendant', expect.stringMatching(/alpha/));

    await user.keyboard('{ArrowDown}');
    expect(grid).toHaveAttribute('aria-activedescendant', expect.stringMatching(/gamma/));
    // With nothing selected, Enter performs the row action.
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenLastCalledWith('gamma');
    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['gamma']));
    // Once something is selected, Enter no longer triggers the action (checkbox selection mode).
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set());
  });

  it('moves into nested controls without turning their interaction into a row press', async () => {
    const onSelectionChange = vi.fn();
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(
      <GridList
        aria-label="Files"
        onAction={onAction}
        onSelectionChange={onSelectionChange}
        selectionMode="multiple"
      >
        <GridListItem id="report" textValue="Report">
          Report <GridListSelectionCheckbox /> <button>More actions</button>
        </GridListItem>
      </GridList>,
    );
    const grid = screen.getByRole('grid');
    await user.click(grid);
    await user.keyboard('{ArrowRight}');
    const checkbox = screen.getByRole('checkbox', { name: 'Select Report' });
    expect(checkbox).toHaveAttribute('tabindex', '-1');
    expect(checkbox).toHaveFocus();
    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['report']));
    expect(onAction).not.toHaveBeenCalled();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'More actions' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(checkbox).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(grid).toHaveFocus();
    // ArrowLeft from the row wraps to the last child.
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'More actions' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(grid).toHaveFocus();
  });

  it('labels row groups from section headings', () => {
    render(
      <GridList aria-label="Bookmarks">
        <GridListSection heading="Favorites" id="favorites">
          <GridListItem id="docs">Documentation</GridListItem>
        </GridListSection>
      </GridList>,
    );
    expect(screen.getByRole('rowgroup', { name: 'Favorites' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Documentation' })).toBeInTheDocument();
  });

  describe('ARIA', () => {
    it('labels rows from their text value and omits aria-selected without selection', () => {
      render(<Pets selectionMode="none" />);
      const rows = screen.getAllByRole('row');
      expect(rows[0]).toHaveAttribute('aria-label', 'Cat');
      expect(rows[0]).not.toHaveAttribute('aria-selected');
      expect(within(rows[0]!).getByRole('gridcell')).toHaveAttribute('aria-colindex', '1');
      expect(screen.getByRole('grid')).not.toHaveAttribute('aria-multiselectable');
    });

    it('supports disabled keys, disabling row checkboxes and selection', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(
        <Pets
          disabledKeys={['cat']}
          onSelectionChange={onSelectionChange}
          selectionMode="multiple"
          withCheckbox
        />,
      );
      const cat = screen.getByRole('row', { name: 'Cat' });
      expect(cat).toHaveAttribute('aria-disabled', 'true');
      expect(within(cat).getByRole('checkbox')).toBeDisabled();
      const grid = await focusGrid(user);
      expect(active(grid)).toBe('Dog');
      await user.click(cat);
      expect(onSelectionChange).not.toHaveBeenCalled();
      expect(active(grid)).toBe('Dog');
    });

    it('forwards ids to the grid, tree and tag group elements', async () => {
      const { Tree, TreeItem, TagGroup, Tag } = await import('../src/components');
      render(
        <>
          <Pets id="pets" />
          <Tree aria-label="Tree" id="tree">
            <TreeItem id="a" title="A" />
          </Tree>
          <TagGroup aria-label="Tags" id="tags">
            <Tag id="t">T</Tag>
          </TagGroup>
        </>,
      );
      expect(screen.getByRole('grid', { name: 'Pets' })).toHaveAttribute('id', 'pets');
      expect(screen.getByRole('treegrid')).toHaveAttribute('id', 'tree');
      expect(screen.getByRole('grid', { name: 'Tags' })).toHaveAttribute('id', 'tags');
    });

    it('renders an empty state', () => {
      render(
        <GridList aria-label="Empty" renderEmptyState={() => 'No results'}>
          {[]}
        </GridList>,
      );
      expect(screen.getByRole('grid')).toHaveAttribute('data-empty', 'true');
      expect(screen.getByText('No results')).toBeInTheDocument();
    });
  });

  describe('actions', () => {
    it('supports onAction on the list and on items', async () => {
      const user = userEvent.setup();
      const onAction = vi.fn();
      const itemAction = vi.fn();
      render(
        <GridList aria-label="Test" onAction={onAction} selectionMode="none">
          <GridListItem id="cat" onAction={itemAction}>
            Cat
          </GridListItem>
          <GridListItem id="dog">Dog</GridListItem>
        </GridList>,
      );
      await user.click(screen.getByRole('row', { name: 'Cat' }));
      expect(onAction).toHaveBeenCalledWith('cat');
      expect(itemAction).toHaveBeenCalledTimes(1);
      await user.keyboard('{ArrowDown}{Enter}');
      expect(onAction).toHaveBeenLastCalledWith('dog');
    });

    it('ignores presses on interactive children', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(<Pets onSelectionChange={onSelectionChange} selectionMode="multiple" />);
      await user.click(screen.getByRole('button', { name: 'Info Dog' }));
      expect(onSelectionChange).not.toHaveBeenCalled();
      await user.click(screen.getByRole('row', { name: 'Dog' }));
      expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['dog']));
    });
  });

  describe('selection', () => {
    it('toggles rows with checkboxes and clicks in toggle mode', async () => {
      const user = userEvent.setup();
      render(<Pets selectionMode="multiple" withCheckbox />);
      const cat = screen.getByRole('row', { name: 'Cat' });
      await user.click(within(cat).getByRole('checkbox'));
      expect(cat).toHaveAttribute('aria-selected', 'true');
      expect(within(cat).getByRole('checkbox')).toBeChecked();
      await user.click(screen.getByRole('row', { name: 'Dog' }));
      expect(selectedRows()).toEqual(['Cat', 'Dog']);
      await user.click(within(cat).getByRole('checkbox'));
      expect(selectedRows()).toEqual(['Dog']);
    });

    it('prevents Escape from clearing selection with escapeKeyBehavior="none"', async () => {
      const user = userEvent.setup();
      render(
        <Pets
          defaultSelectedKeys={['cat', 'dog']}
          escapeKeyBehavior="none"
          selectionMode="multiple"
        />,
      );
      await focusGrid(user);
      await user.keyboard('{Escape}');
      expect(selectedRows()).toEqual(['Cat', 'Dog']);
    });

    it('selects ranges and all rows with the keyboard', async () => {
      const user = userEvent.setup();
      render(<Pets selectionMode="multiple" />);
      await focusGrid(user);
      await user.keyboard(' {Shift>}{ArrowDown}{/Shift}');
      expect(selectedRows()).toEqual(['Cat', 'Dog']);
      await user.keyboard('{Escape}{Control>}a{/Control}');
      expect(selectedRows()).toEqual(['Cat', 'Dog', 'Kangaroo']);
    });

    it('supports selectionBehavior="replace" with checkboxes', async () => {
      const user = userEvent.setup();
      render(<Pets selectionBehavior="replace" selectionMode="multiple" withCheckbox />);
      const rows = screen.getAllByRole('row');
      await user.click(rows[0]!);
      await user.click(rows[1]!);
      expect(selectedRows()).toEqual(['Dog']);
      await user.click(within(rows[2]!).getByRole('checkbox'));
      expect(selectedRows()).toEqual(['Dog', 'Kangaroo']);
    });

    it('performs replace selection with arrows and toggles with modifier keys', async () => {
      const user = userEvent.setup();
      const onAction = vi.fn();
      render(<Pets onAction={onAction} selectionBehavior="replace" selectionMode="multiple" />);
      const grid = await focusGrid(user);
      expect(selectedRows()).toEqual(['Cat']);
      await user.keyboard('{ArrowDown}');
      expect(selectedRows()).toEqual(['Dog']);
      await user.keyboard('{Control>}{ArrowDown} {/Control}');
      expect(active(grid)).toBe('Kangaroo');
      expect(selectedRows()).toEqual(['Dog', 'Kangaroo']);
      await user.keyboard('{Enter}');
      expect(onAction).toHaveBeenCalledWith('kangaroo');
      await user.dblClick(screen.getByRole('row', { name: 'Cat' }));
      expect(onAction).toHaveBeenLastCalledWith('cat');
      expect(selectedRows()).toEqual(['Cat']);
    });

    it('selects single rows and deselects the selected row', async () => {
      const user = userEvent.setup();
      render(<Pets />);
      await user.click(screen.getByRole('row', { name: 'Cat' }));
      await user.click(screen.getByRole('row', { name: 'Dog' }));
      expect(selectedRows()).toEqual(['Dog']);
      await user.click(screen.getByRole('row', { name: 'Dog' }));
      expect(selectedRows()).toEqual([]);
    });
  });

  describe('keyboard navigation', () => {
    it('wraps focus with shouldFocusWrap and supports Home/End', async () => {
      const user = userEvent.setup();
      render(<Pets shouldFocusWrap />);
      const grid = await focusGrid(user);
      await user.keyboard('{ArrowUp}');
      expect(active(grid)).toBe('Kangaroo');
      await user.keyboard('{ArrowDown}');
      expect(active(grid)).toBe('Cat');
      await user.keyboard('{End}');
      expect(active(grid)).toBe('Kangaroo');
      await user.keyboard('{Home}');
      expect(active(grid)).toBe('Cat');
    });

    it('moves to the next row from a focused child with ArrowDown', async () => {
      const user = userEvent.setup();
      render(<Pets />);
      const grid = await focusGrid(user);
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Info Cat' })).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(grid).toHaveFocus();
      expect(active(grid)).toBe('Dog');
    });

    it('reverses child navigation in RTL', async () => {
      const user = userEvent.setup();
      render(
        <I18nProvider locale="ar-EG">
          <Pets withCheckbox />
        </I18nProvider>,
      );
      const grid = await focusGrid(user);
      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('checkbox', { name: 'Select Cat' })).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Info Cat' })).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(grid).toHaveFocus();
    });

    it('supports grid layout with Tab into row children', async () => {
      const user = userEvent.setup();
      render(
        <>
          <Pets layout="grid" />
          <button>After</button>
        </>,
      );
      const grid = await focusGrid(user);
      await user.keyboard('{ArrowRight}');
      expect(active(grid)).toBe('Dog');
      await user.keyboard('{ArrowRight}');
      expect(active(grid)).toBe('Kangaroo');
      await user.keyboard('{ArrowLeft}');
      expect(active(grid)).toBe('Dog');
      await user.tab();
      expect(screen.getByRole('button', { name: 'Info Dog' })).toHaveFocus();
      await user.tab({ shift: true });
      expect(grid).toHaveFocus();
      await user.tab();
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('supports horizontal orientation', async () => {
      const user = userEvent.setup();
      render(<Pets orientation="horizontal" />);
      const grid = await focusGrid(user);
      await user.keyboard('{ArrowDown}');
      expect(active(grid)).toBe('Dog');
      await user.keyboard('{ArrowRight}');
      expect(active(grid)).toBe('Kangaroo');
      await user.keyboard('{ArrowUp}');
      expect(active(grid)).toBe('Dog');
    });

    it('supports keyboardNavigationBehavior="tab"', async () => {
      const user = userEvent.setup();
      render(<Pets keyboardNavigationBehavior="tab" />);
      const grid = await focusGrid(user);
      const info = screen.getByRole('button', { name: 'Info Cat' });
      expect(info).not.toHaveAttribute('tabindex');
      await user.keyboard('{ArrowRight}');
      expect(grid).toHaveFocus();
      await user.tab();
      expect(info).toHaveFocus();
      await user.tab({ shift: true });
      expect(grid).toHaveFocus();
    });

    it('matches rows with typeahead', async () => {
      const user = userEvent.setup();
      render(<Pets />);
      const grid = await focusGrid(user);
      await user.keyboard('k');
      expect(active(grid)).toBe('Kangaroo');
    });

    it('recovers focus when the focused row is removed', async () => {
      function Removable() {
        const [items, setItems] = useState(['Cat', 'Dog', 'Kangaroo']);
        return (
          <>
            <button onClick={() => setItems((list) => list.slice(0, -1))}>Remove last</button>
            <GridList aria-label="Pets">
              {items.map((item) => (
                <GridListItem id={item} key={item}>
                  {item}
                </GridListItem>
              ))}
            </GridList>
          </>
        );
      }
      const user = userEvent.setup();
      render(<Removable />);
      const grid = screen.getByRole('grid');
      grid.focus();
      await user.keyboard('{End}');
      expect(active(grid)).toBe('Kangaroo');
      fireEvent.click(screen.getByRole('button', { name: 'Remove last' }));
      await waitFor(() => expect(active(grid)).toBe('Dog'));
    });
  });
});
