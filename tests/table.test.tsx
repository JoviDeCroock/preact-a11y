import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  TableSelectAllCheckbox,
  TableSelectionCheckbox,
  type TableProps,
} from '../src/components';
import { useTableColumnHeader, useTableSelectAllCheckbox } from '../src/table/useTable';

type ExampleProps = Partial<TableProps> & { locale?: string; withEmpty?: boolean };

const people = [
  { id: 'ada', name: 'Ada Lovelace', role: 'Mathematician' },
  { id: 'grace', name: 'Grace Hopper', role: 'Admiral' },
  { id: 'margaret', name: 'Margaret Hamilton', role: 'Engineer' },
  { id: 'katherine', name: 'Katherine Johnson', role: 'Physicist' },
];

function ExampleTable({ locale, ...props }: ExampleProps) {
  const table = (
    <Table aria-label="Team members" defaultColumnWidths={new Map([['name', 100]])} {...props}>
      <TableHeader>
        <TableColumn id="selection">
          <TableSelectAllCheckbox />
        </TableColumn>
        <TableColumn allowsResizing allowsSorting id="name" maxWidth={200} minWidth={80}>
          Name
        </TableColumn>
        <TableColumn id="role">Role</TableColumn>
      </TableHeader>
      <TableBody>
        {people.map((person) => (
          <TableRow
            id={person.id}
            isDisabled={person.id === 'grace'}
            key={person.id}
            textValue={person.name}
          >
            <TableCell columnId="selection">
              <TableSelectionCheckbox />
            </TableCell>
            <TableCell columnId="name" isRowHeader>
              {person.name}
            </TableCell>
            <TableCell columnId="role">
              {person.id === 'grace' ? person.role : <button>Open {person.name}</button>}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
  return locale ? <I18nProvider locale={locale}>{table}</I18nProvider> : table;
}

const grid = () => screen.getByRole('grid');
const active = () => {
  const id = grid().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
};
const cell = (row: string, column: string) =>
  document.querySelector(`[data-row-key="${row}"][data-column-key="${column}"]`);
const header = (column: string) =>
  document.querySelector(`[role="columnheader"][data-column-key="${column}"]`);
const row = (key: string) => document.querySelector(`tr[data-row-key="${key}"]`);

async function focusGrid(user: ReturnType<typeof userEvent.setup>) {
  await user.tab();
  expect(grid()).toHaveFocus();
}

afterEach(() => {
  document.querySelector('[data-preact-a11y-table-announcer]')?.remove();
  vi.useRealTimers();
});

describe('Table semantics', () => {
  it('exposes grid, row, and column counts and indices', () => {
    render(<ExampleTable selectionMode="multiple" />);
    expect(grid()).toHaveAttribute('aria-rowcount', '5');
    expect(grid()).toHaveAttribute('aria-colcount', '3');
    expect(grid()).toHaveAttribute('aria-multiselectable', 'true');
    expect(screen.getAllByRole('row')[0]).toHaveAttribute('aria-rowindex', '1');
    expect(row('ada')).toHaveAttribute('aria-rowindex', '2');
    expect(row('katherine')).toHaveAttribute('aria-rowindex', '5');
    expect(row('ada')).toHaveAttribute('aria-selected', 'false');
    expect(row('grace')).toHaveAttribute('aria-disabled', 'true');
    expect(header('name')).toHaveAttribute('aria-colindex', '2');
    expect(cell('ada', 'role')).toHaveAttribute('aria-colindex', '3');
    expect(cell('ada', 'name')).toHaveAttribute('role', 'rowheader');
    expect(screen.getByRole('button', { name: 'Open Ada Lovelace' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
  });

  it('omits aria-selected without selection and aria-multiselectable for single selection', () => {
    const { rerender } = render(<ExampleTable />);
    expect(row('ada')).not.toHaveAttribute('aria-selected');
    expect(grid()).not.toHaveAttribute('aria-multiselectable');
    rerender(<ExampleTable selectionMode="single" />);
    expect(grid()).not.toHaveAttribute('aria-multiselectable');
  });

  it('disables the whole table', () => {
    render(<ExampleTable isDisabled selectionMode="multiple" />);
    expect(grid()).toHaveAttribute('aria-disabled', 'true');
    expect(grid()).not.toHaveAttribute('tabindex');
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeDisabled();
  });

  it('renders an empty state and disables select all', () => {
    render(
      <Table aria-label="Empty" selectionMode="multiple">
        <TableHeader>
          <TableColumn id="selection">
            <TableSelectAllCheckbox />
          </TableColumn>
          <TableColumn id="name">Name</TableColumn>
        </TableHeader>
        <TableBody renderEmptyState={() => 'No results'}>{[]}</TableBody>
      </Table>,
    );
    const empty = screen.getByRole('gridcell', { name: 'No results' });
    expect(empty).toHaveAttribute('colspan', '2');
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });
});

describe('Table keyboard navigation (cell focus)', () => {
  it('focuses the first body cell and moves with the arrow keys, skipping disabled rows', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await focusGrid(user);
    expect(active()).toBe(cell('ada', 'selection'));
    expect(active()).toHaveAttribute('data-focused', 'true');
    await user.keyboard('{ArrowRight}');
    expect(active()).toBe(cell('ada', 'name'));
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe(cell('margaret', 'name'));
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe(cell('ada', 'name'));
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe(header('name'));
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe(header('name'));
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe(cell('ada', 'name'));
  });

  it('wraps across column headers and stops at row edges', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await focusGrid(user);
    await user.keyboard('{ArrowLeft}');
    expect(active()).toBe(cell('ada', 'selection'));
    await user.keyboard('{End}{ArrowRight}');
    expect(active()).toBe(cell('ada', 'role'));
    await user.keyboard('{ArrowUp}{ArrowRight}');
    expect(active()).toBe(header('selection'));
    await user.keyboard('{ArrowLeft}');
    expect(active()).toBe(header('role'));
    await user.keyboard('{Home}');
    expect(active()).toBe(header('selection'));
    await user.keyboard('{End}');
    expect(active()).toBe(header('role'));
  });

  it('reverses horizontal arrows in RTL', async () => {
    const user = userEvent.setup();
    render(<ExampleTable locale="ar-AE" />);
    await focusGrid(user);
    await user.keyboard('{ArrowLeft}');
    expect(active()).toBe(cell('ada', 'name'));
    await user.keyboard('{ArrowRight}');
    expect(active()).toBe(cell('ada', 'selection'));
  });

  it('supports Home/End within a row and Ctrl+Home/End across the table', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await focusGrid(user);
    await user.keyboard('{ArrowRight}{ArrowDown}');
    await user.keyboard('{End}');
    expect(active()).toBe(cell('margaret', 'role'));
    await user.keyboard('{Home}');
    expect(active()).toBe(cell('margaret', 'selection'));
    await user.keyboard('{Control>}{End}{/Control}');
    expect(active()).toBe(cell('katherine', 'role'));
    await user.keyboard('{Control>}{Home}{/Control}');
    expect(active()).toBe(cell('ada', 'selection'));
  });

  it('moves by page with PageUp and PageDown', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await focusGrid(user);
    await user.keyboard('{ArrowRight}');
    // Without layout information a page spans the whole table.
    await user.keyboard('{PageDown}');
    expect(active()).toBe(cell('katherine', 'name'));
    await user.keyboard('{PageUp}');
    expect(active()).toBe(cell('ada', 'name'));
  });

  it('moves by the visible page height when layout is available', async () => {
    const user = userEvent.setup();
    render(
      <div style={{ overflowY: 'auto' }}>
        <ExampleTable />
      </div>,
    );
    const container = grid().parentElement!;
    vi.spyOn(container, 'clientHeight', 'get').mockReturnValue(40);
    const rows = ['ada', 'margaret', 'katherine'];
    rows.forEach((key, index) => {
      vi.spyOn(row(key)!, 'getBoundingClientRect').mockReturnValue({
        top: index * 20,
        bottom: index * 20 + 20,
        height: 20,
      } as DOMRect);
    });
    await focusGrid(user);
    await user.keyboard('{PageDown}');
    expect(active()).toBe(cell('margaret', 'selection'));
    await user.keyboard('{PageDown}');
    expect(active()).toBe(cell('katherine', 'selection'));
    await user.keyboard('{PageUp}');
    expect(active()).toBe(cell('margaret', 'selection'));
  });

  it('focuses rows by typeahead on the row text', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await focusGrid(user);
    await user.keyboard('ka');
    expect(active()).toBe(cell('katherine', 'name'));
    // Disabled rows are not typeahead targets.
    await user.keyboard('{Escape}');
  });

  it('moves focus to the pressed cell', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await user.click(screen.getByText('Margaret Hamilton'));
    expect(grid()).toHaveFocus();
    expect(active()).toBe(cell('margaret', 'name'));
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe(cell('ada', 'name'));
  });

  it('recovers when the focused row is removed', async () => {
    const user = userEvent.setup();
    function Removable() {
      const [rows, setRows] = useState(['a', 'b']);
      return (
        <>
          <button onClick={() => setRows(['b'])}>Remove</button>
          <Table aria-label="Rows">
            <TableHeader>
              <TableColumn id="name">Name</TableColumn>
            </TableHeader>
            <TableBody>
              {rows.map((key) => (
                <TableRow id={key} key={key}>
                  <TableCell columnId="name">{key}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      );
    }
    render(<Removable />);
    await user.tab();
    await user.tab();
    expect(active()).toBe(cell('a', 'name'));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    act(() => grid().focus());
    expect(active()).toBe(cell('b', 'name'));
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe(cell('b', 'name'));
  });

  it('enters nested controls with F2 and leaves them with Escape', async () => {
    const user = userEvent.setup();
    render(<ExampleTable />);
    await focusGrid(user);
    await user.keyboard('{End}{F2}');
    const action = screen.getByRole('button', { name: 'Open Ada Lovelace' });
    expect(action).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(action).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(grid()).toHaveFocus();
    expect(active()).toBe(cell('ada', 'role'));
  });
});

describe('Table keyboard navigation (row focus)', () => {
  it('focuses rows and moves between rows and cells', async () => {
    const user = userEvent.setup();
    render(<ExampleTable focusMode="row" />);
    await focusGrid(user);
    expect(active()).toBe(row('ada'));
    expect(row('ada')).toHaveAttribute('data-focused', 'true');
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe(row('margaret'));
    await user.keyboard('{ArrowRight}');
    expect(active()).toBe(cell('margaret', 'selection'));
    await user.keyboard('{ArrowLeft}');
    expect(active()).toBe(row('margaret'));
    await user.keyboard('{ArrowLeft}');
    expect(active()).toBe(cell('margaret', 'role'));
    await user.keyboard('{ArrowRight}');
    expect(active()).toBe(row('margaret'));
    await user.keyboard('{End}');
    expect(active()).toBe(row('katherine'));
    await user.keyboard('{Home}');
    expect(active()).toBe(row('ada'));
    await user.keyboard('{ArrowUp}');
    expect(active()).toBe(header('selection'));
  });

  it('enters the opposite end of a row in RTL', async () => {
    const user = userEvent.setup();
    render(<ExampleTable focusMode="row" locale="he-IL" />);
    await focusGrid(user);
    await user.keyboard('{ArrowLeft}');
    expect(active()).toBe(cell('ada', 'selection'));
    await user.keyboard('{ArrowRight}');
    expect(active()).toBe(row('ada'));
  });

  it('typeahead focuses the row', async () => {
    const user = userEvent.setup();
    render(<ExampleTable focusMode="row" />);
    await focusGrid(user);
    await user.keyboard('m');
    expect(active()).toBe(row('margaret'));
  });
});

describe('Table sorting', () => {
  it('sorts by pressing a column header and toggles the direction', async () => {
    const onSortChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSortChange={onSortChange} />);
    const name = header('name')!;
    expect(name).toHaveAttribute('aria-sort', 'none');
    expect(header('role')).not.toHaveAttribute('aria-sort');
    const description = document.getElementById(name.getAttribute('aria-describedby')!);
    expect(description).toHaveTextContent('sortable column');
    expect(description).not.toBeVisible();

    await user.click(name);
    expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'ascending' });
    expect(name).toHaveAttribute('aria-sort', 'ascending');
    expect(name).toHaveAttribute('data-sort-direction', 'ascending');
    await user.click(name);
    expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'descending' });
    expect(name).toHaveAttribute('aria-sort', 'descending');
  });

  it('sorts from the keyboard with Enter and Space on a header', async () => {
    const onSortChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSortChange={onSortChange} />);
    await focusGrid(user);
    await user.keyboard('{ArrowRight}{ArrowUp}{Enter}');
    expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'ascending' });
    await user.keyboard(' ');
    expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'descending' });
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onSortChange).toHaveBeenCalledTimes(2);
  });

  it('announces sort changes but not the initial sort', async () => {
    const user = userEvent.setup();
    render(<ExampleTable defaultSortDescriptor={{ column: 'name', direction: 'ascending' }} />);
    expect(document.querySelector('[data-preact-a11y-table-announcer]')).toBeNull();
    await user.click(header('name')!);
    const region = document.querySelector('[data-preact-a11y-table-announcer]');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('sorted by column Name in descending order');
  });

  it('respects a controlled sort descriptor', async () => {
    const onSortChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ExampleTable
        onSortChange={onSortChange}
        sortDescriptor={{ column: 'name', direction: 'descending' }}
      />,
    );
    await user.click(header('name')!);
    expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'ascending' });
    expect(header('name')).toHaveAttribute('aria-sort', 'descending');
  });
});

describe('Table selection', () => {
  it('toggles rows with Space and clicks, skipping disabled rows', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    await focusGrid(user);
    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada']));
    expect(row('ada')).toHaveAttribute('aria-selected', 'true');
    expect(row('ada')).toHaveAttribute('data-selected', 'true');
    await user.click(screen.getByText('Margaret Hamilton'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret']));
    await user.click(screen.getByText('Grace Hopper'));
    expect(onSelectionChange).toHaveBeenCalledTimes(2);
    await user.click(screen.getByText('Ada Lovelace'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret']));
  });

  it('reflects select-all checkbox states, including indeterminate', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    const selectAll = screen.getByRole('checkbox', { name: 'Select all rows' }) as HTMLInputElement;
    expect(selectAll.checked).toBe(false);
    expect(selectAll.indeterminate).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: 'Select Ada Lovelace' }));
    expect(selectAll.indeterminate).toBe(true);
    expect(selectAll.checked).toBe(false);
    await user.click(selectAll);
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret', 'katherine']));
    expect(selectAll.checked).toBe(true);
    expect(selectAll.indeterminate).toBe(false);
    await user.click(selectAll);
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set());
    expect(screen.getByRole('checkbox', { name: 'Select Grace Hopper' })).toBeDisabled();
  });

  it('toggles select all with Space on the selection column header', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    await focusGrid(user);
    await user.keyboard('{ArrowUp} ');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret', 'katherine']));
  });

  it('selects all with Ctrl/Cmd+A and clears with Escape', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    await focusGrid(user);
    await user.keyboard('{Control>}a{/Control}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret', 'katherine']));
    await user.keyboard('{Escape}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set());
    await user.keyboard('{Meta>}a{/Meta}');
    expect(onSelectionChange).toHaveBeenCalledTimes(3);
  });

  it('does not clear with Escape when escapeKeyBehavior is none or select all in single mode', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(
      <ExampleTable
        defaultSelectedKeys={['ada']}
        escapeKeyBehavior="none"
        onSelectionChange={onSelectionChange}
        selectionMode="multiple"
      />,
    );
    await focusGrid(user);
    await user.keyboard('{Escape}');
    expect(onSelectionChange).not.toHaveBeenCalled();
    unmount();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="single" />);
    await focusGrid(user);
    await user.keyboard('{Control>}a{/Control}');
    expect(onSelectionChange).not.toHaveBeenCalled();
    const select = screen.getByRole('checkbox', { name: 'Select' });
    expect(select).toBeDisabled();
  });

  it('extends the selection with Shift+Arrow and Shift+click', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    await focusGrid(user);
    await user.keyboard(' {Shift>}{ArrowDown}{/Shift}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret']));
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret', 'katherine']));
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada', 'margaret']));
    await user.keyboard('{Escape}');
    await user.click(screen.getByText('Katherine Johnson'));
    await user.keyboard('{Shift>}');
    await user.click(screen.getByText('Ada Lovelace'));
    await user.keyboard('{/Shift}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['katherine', 'margaret', 'ada']));
  });

  it('replaces the selection on press and arrow keys with selectionBehavior="replace"', async () => {
    const onSelectionChange = vi.fn();
    const onRowAction = vi.fn();
    const user = userEvent.setup();
    render(
      <ExampleTable
        onRowAction={onRowAction}
        onSelectionChange={onSelectionChange}
        selectionBehavior="replace"
        selectionMode="multiple"
      />,
    );
    await user.click(screen.getByText('Ada Lovelace'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada']));
    await user.click(screen.getByText('Margaret Hamilton'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret']));
    await user.keyboard('{Control>}');
    await user.click(screen.getByText('Ada Lovelace'));
    await user.keyboard('{/Control}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret', 'ada']));
    await user.keyboard('{ArrowDown}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret']));
    await user.keyboard('{Control>}{ArrowDown}{/Control}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret']));
    expect(active()).toBe(cell('katherine', 'name'));
    await user.dblClick(screen.getByText('Katherine Johnson'));
    expect(onRowAction).toHaveBeenCalledWith('katherine');
  });

  it('supports single selection and disallowEmptySelection', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ExampleTable
        disallowEmptySelection
        onSelectionChange={onSelectionChange}
        selectionMode="single"
      />,
    );
    await user.click(screen.getByText('Ada Lovelace'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada']));
    await user.click(screen.getByText('Margaret Hamilton'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret']));
    await user.click(screen.getByText('Margaret Hamilton'));
    expect(onSelectionChange).toHaveBeenCalledTimes(2);
    expect(row('margaret')).toHaveAttribute('aria-selected', 'true');
  });

  it('honors disabledKeys and controlled selection', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [keys, setKeys] = useState<Set<string>>(new Set(['ada']));
      return (
        <ExampleTable
          disabledKeys={['katherine']}
          onSelectionChange={setKeys}
          selectedKeys={keys}
          selectionMode="multiple"
        />
      );
    }
    render(<Controlled />);
    expect(row('katherine')).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(row('margaret')).toHaveAttribute('aria-selected', 'true');
    expect(row('katherine')).toHaveAttribute('aria-selected', 'false');
  });
});

describe('Table actions', () => {
  it('performs row actions on press without selection', async () => {
    const onRowAction = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onRowAction={onRowAction} />);
    await user.click(screen.getByText('Margaret Hamilton'));
    expect(onRowAction).toHaveBeenLastCalledWith('margaret');
    await user.keyboard('{Enter}');
    expect(onRowAction).toHaveBeenCalledTimes(2);
    await user.click(screen.getByText('Grace Hopper'));
    expect(onRowAction).toHaveBeenCalledTimes(2);
  });

  it('acts on press until something is selected in toggle mode', async () => {
    const onRowAction = vi.fn();
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ExampleTable
        onRowAction={onRowAction}
        onSelectionChange={onSelectionChange}
        selectionMode="multiple"
      />,
    );
    await user.click(screen.getByText('Ada Lovelace'));
    expect(onRowAction).toHaveBeenCalledWith('ada');
    expect(onSelectionChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('checkbox', { name: 'Select Margaret Hamilton' }));
    await user.click(screen.getByText('Ada Lovelace'));
    expect(onRowAction).toHaveBeenCalledTimes(1);
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['margaret', 'ada']));
    await user.keyboard('{Enter}');
    expect(onRowAction).toHaveBeenCalledTimes(2);
  });

  it('invokes cell actions with Enter', async () => {
    const onCellAction = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onCellAction={onCellAction} />);
    await focusGrid(user);
    await user.keyboard('{ArrowDown}{End}{Enter}');
    expect(onCellAction).toHaveBeenLastCalledWith('margaret', 'role');
  });

  it('selects with Enter when there is no action', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    await focusGrid(user);
    await user.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['ada']));
  });
});

describe('Table column resizing', () => {
  it('exposes the resizer as a labelled slider with a pixel value', () => {
    render(<ExampleTable />);
    const resizer = screen.getByRole('slider', { name: 'Resize Name column' });
    expect(resizer).toHaveAttribute('aria-valuetext', '100 pixels');
    expect(resizer).toHaveAttribute('aria-orientation', 'horizontal');
    expect(resizer).toHaveAttribute('min', '80');
    expect(resizer).toHaveAttribute('max', '200');
  });

  it('resizes through the native input', () => {
    const onColumnWidthsChange = vi.fn();
    render(<ExampleTable onColumnWidthsChange={onColumnWidthsChange} />);
    const resizer = screen.getByRole('slider', { name: 'Resize Name column' });
    fireEvent.input(resizer, { target: { value: '150' } });
    expect(onColumnWidthsChange.mock.calls.at(-1)?.[0].get('name')).toBe(150);
    expect(header('name')).toHaveStyle({ width: '150px' });
  });

  it('resizes with the keyboard after F2, clamps, and returns focus with Enter', async () => {
    const onResizeStart = vi.fn();
    const onResizeEnd = vi.fn();
    const user = userEvent.setup();
    render(<ExampleTable onResizeEnd={onResizeEnd} onResizeStart={onResizeStart} />);
    await focusGrid(user);
    await user.keyboard('{ArrowRight}{ArrowUp}{F2}');
    const resizer = screen.getByRole('slider', { name: 'Resize Name column' });
    expect(resizer).toHaveFocus();
    expect(onResizeStart.mock.calls[0]![0].get('name')).toBe(100);
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(resizer).toHaveAttribute('aria-valuetext', '120 pixels');
    await user.keyboard('{ArrowLeft}{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(header('name')).toHaveStyle({ width: '80px' });
    await user.keyboard('{End}');
    expect(header('name')).toHaveStyle({ width: '200px' });
    await user.keyboard('{Enter}');
    expect(grid()).toHaveFocus();
    expect(onResizeEnd.mock.calls.at(-1)![0].get('name')).toBe(200);
  });

  it('flips keyboard resizing in RTL', async () => {
    const user = userEvent.setup();
    render(<ExampleTable locale="ar-AE" />);
    const resizer = screen.getByRole('slider');
    act(() => resizer.focus());
    await user.keyboard('{ArrowLeft}');
    expect(header('name')).toHaveStyle({ width: '110px' });
    await user.keyboard('{Escape}');
    expect(grid()).toHaveFocus();
  });

  it('resizes with a pointer drag without sorting the column', () => {
    const onResizeStart = vi.fn();
    const onResizeEnd = vi.fn();
    const onSortChange = vi.fn();
    render(
      <ExampleTable
        onResizeEnd={onResizeEnd}
        onResizeStart={onResizeStart}
        onSortChange={onSortChange}
      />,
    );
    const handle = header('name')!.querySelector('[aria-hidden="true"]') as HTMLElement;
    fireEvent.pointerDown(handle, { button: 0, clientX: 0, pointerId: 1, pointerType: 'mouse' });
    expect(handle).toHaveAttribute('data-resizing', 'true');
    expect(handle).toHaveAttribute('data-mouse-resizing', 'true');
    fireEvent.pointerMove(handle, { clientX: 35, pointerId: 1 });
    expect(header('name')).toHaveStyle({ width: '135px' });
    fireEvent.pointerMove(handle, { clientX: 500, pointerId: 1 });
    expect(header('name')).toHaveStyle({ width: '200px' });
    fireEvent.pointerUp(handle, { clientX: 500, pointerId: 1 });
    fireEvent.click(handle);
    expect(handle).not.toHaveAttribute('data-resizing');
    expect(onResizeStart).toHaveBeenCalledTimes(1);
    expect(onResizeEnd.mock.calls[0]![0].get('name')).toBe(200);
    expect(onSortChange).not.toHaveBeenCalled();
  });

  it('inverts pointer movement in RTL and ignores modified or secondary presses', () => {
    render(<ExampleTable locale="he-IL" />);
    const handle = header('name')!.querySelector('[aria-hidden="true"]') as HTMLElement;
    fireEvent.pointerDown(handle, { button: 2, clientX: 0, pointerId: 1 });
    fireEvent.pointerDown(handle, { button: 0, clientX: 0, pointerId: 1, shiftKey: true });
    expect(handle).not.toHaveAttribute('data-resizing');
    fireEvent.pointerDown(handle, { button: 0, clientX: 100, pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerMove(handle, { clientX: 80, pointerId: 2 });
    expect(header('name')).toHaveStyle({ width: '120px' });
    fireEvent.pointerCancel(handle, { pointerId: 2 });
    expect(handle).not.toHaveAttribute('data-resizing');
  });
});

describe('table hooks', () => {
  it('describes sortable column headers', () => {
    const { result } = renderHook(() =>
      useTableColumnHeader({ id: 'h', columnKey: 'name', columnIndex: 1, allowsSorting: true }),
    );
    expect(result.current.columnHeaderProps['aria-sort']).toBe('none');
    expect(result.current.columnHeaderProps['aria-describedby']).toBe(
      result.current.sortDescriptionProps.id,
    );
    expect(result.current.sortDescriptionProps.children).toBe('sortable column');
  });

  it('labels select-all checkboxes by selection mode', () => {
    const multiple = renderHook(() =>
      useTableSelectAllCheckbox({ selectedCount: 0, rowCount: 2, onChange: () => {} }),
    ).result.current.checkboxProps;
    expect(multiple['aria-label']).toBe('Select all rows');
    const single = renderHook(() =>
      useTableSelectAllCheckbox({
        selectedCount: 0,
        rowCount: 2,
        selectionMode: 'single',
        onChange: () => {},
      }),
    ).result.current.checkboxProps;
    expect(single['aria-label']).toBe('Select');
    expect(single.disabled).toBe(true);
  });

  it('localizes table strings', () => {
    const { result } = renderHook(
      () => useTableColumnHeader({ id: 'h', columnKey: 'n', columnIndex: 1, allowsSorting: true }),
      { wrapper: ({ children }) => <I18nProvider locale="de-DE">{children}</I18nProvider> },
    );
    expect(result.current.sortDescriptionProps.children).not.toBe('sortable column');
  });

  it('keeps data attributes on hook-rendered cells for navigation', () => {
    render(<ExampleTable />);
    expect(within(row('ada') as HTMLElement).getAllByRole('gridcell')[0]).toHaveAttribute(
      'data-table-cell',
    );
  });
});
