import { render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { Tag, TagGroup, type TagGroupProps } from '../src/components';

function active(group: HTMLElement) {
  const id = group.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.getAttribute('aria-label') : undefined;
}

function selectedTags() {
  return screen
    .getAllByRole('row')
    .filter((row) => row.getAttribute('aria-selected') === 'true')
    .map((row) => row.getAttribute('aria-label'));
}

function Animals(props: Partial<TagGroupProps>) {
  return (
    <TagGroup aria-label="Animals" {...props}>
      <Tag id="cat">Cat</Tag>
      <Tag id="dog">Dog</Tag>
      <Tag id="kangaroo">Kangaroo</Tag>
    </TagGroup>
  );
}

function RemovableAnimals(props: Partial<TagGroupProps> & { initial?: string[] }) {
  const { initial = ['Cat', 'Dog', 'Kangaroo'], ...groupProps } = props;
  const [items, setItems] = useState(initial);
  return (
    <>
      <TagGroup
        aria-label="Animals"
        {...groupProps}
        onRemove={(keys) => {
          groupProps.onRemove?.(keys);
          setItems((list) => list.filter((item) => !keys.has(item)));
        }}
      >
        {items.map((item) => (
          <Tag id={item} key={item}>
            {item}
          </Tag>
        ))}
      </TagGroup>
      <button>After</button>
    </>
  );
}

describe('TagGroup', () => {
  it('navigates, selects, removes selected tags, and recovers focus', async () => {
    const onRemove = vi.fn();
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();

    function Fixture() {
      const [items, setItems] = useState(['alpha', 'beta', 'gamma']);
      return (
        <TagGroup
          aria-label="Filters"
          defaultSelectedKeys={['alpha', 'beta']}
          onRemove={(keys) => {
            onRemove(keys);
            setItems((current) => current.filter((item) => !keys.has(item)));
          }}
          onSelectionChange={onSelectionChange}
          selectionMode="multiple"
        >
          {items.map((item) => (
            <Tag id={item} key={item}>
              {item[0]!.toUpperCase() + item.slice(1)}
            </Tag>
          ))}
        </TagGroup>
      );
    }

    render(<Fixture />);
    const group = screen.getByRole('grid', { name: 'Filters' });
    await user.click(group);
    await user.keyboard('{ArrowRight}');
    expect(group).toHaveAttribute('aria-activedescendant', expect.stringMatching(/beta/));
    await user.keyboard('{Delete}');
    expect(onRemove).toHaveBeenLastCalledWith(new Set(['alpha', 'beta']));
    expect(group).toHaveAttribute('aria-activedescendant', expect.stringMatching(/gamma/));
    expect(screen.queryByRole('row', { name: /Alpha/ })).not.toBeInTheDocument();

    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['alpha', 'beta', 'gamma']));
    await user.keyboard('{Backspace}');
    expect(screen.getByRole('group', { name: 'Filters' })).toHaveFocus();
    expect(screen.getByText('No tags')).toBeInTheDocument();
  });

  it('provides removal buttons and field descriptions', async () => {
    const onRemove = vi.fn();
    const user = userEvent.setup();
    render(
      <TagGroup description="Applied to search results" label="Topics" onRemove={onRemove}>
        <Tag id="preact">Preact</Tag>
      </TagGroup>,
    );
    const group = screen.getByRole('grid', { name: 'Topics' });
    expect(group).toHaveAccessibleDescription('Applied to search results');
    expect(screen.getByRole('row', { name: 'Preact' })).toHaveAttribute(
      'data-allows-removing',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Remove Preact' }));
    expect(onRemove).toHaveBeenLastCalledWith(new Set(['preact']));
  });

  it('reverses horizontal navigation in RTL and skips disabled tags', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="ar-EG">
        <TagGroup aria-label="RTL tags">
          <Tag id="one">One</Tag>
          <Tag id="two" isDisabled>
            Two
          </Tag>
          <Tag id="three">Three</Tag>
        </TagGroup>
      </I18nProvider>,
    );
    const group = screen.getByRole('grid');
    await user.click(group);
    await user.keyboard('{ArrowLeft}');
    expect(group).toHaveAttribute('aria-activedescendant', expect.stringMatching(/three/));
  });

  it('wraps focus, supports Up/Down, Home/End and typeahead', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    await user.tab();
    const group = screen.getByRole('grid');
    expect(active(group)).toBe('Cat');
    await user.keyboard('{ArrowLeft}');
    expect(active(group)).toBe('Kangaroo');
    await user.keyboard('{ArrowRight}');
    expect(active(group)).toBe('Cat');
    await user.keyboard('{ArrowDown}');
    expect(active(group)).toBe('Dog');
    await user.keyboard('{ArrowUp}');
    expect(active(group)).toBe('Cat');
    await user.keyboard('{End}');
    expect(active(group)).toBe('Kangaroo');
    await user.keyboard('{Home}');
    expect(active(group)).toBe('Cat');
    await user.keyboard('d');
    expect(active(group)).toBe('Dog');
  });

  it('exposes selection state and supports range and select-all shortcuts', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(<Animals onSelectionChange={onSelectionChange} selectionMode="multiple" />);
    const group = screen.getByRole('grid');
    expect(group).toHaveAttribute('aria-multiselectable', 'true');
    await user.click(screen.getByRole('row', { name: 'Cat' }));
    expect(selectedTags()).toEqual(['Cat']);
    expect(screen.getByRole('row', { name: 'Cat' })).toHaveAttribute('data-selected', 'true');
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(selectedTags()).toEqual(['Cat', 'Dog']);
    await user.keyboard('{Control>}a{/Control}');
    expect(selectedTags()).toEqual(['Cat', 'Dog', 'Kangaroo']);
    await user.keyboard('{Escape}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set());
  });

  it('does not expose selection without a selection mode', () => {
    render(<Animals />);
    for (const row of screen.getAllByRole('row')) expect(row).not.toHaveAttribute('aria-selected');
  });

  it('supports disabled keys, which cannot be selected or removed', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(
      <RemovableAnimals
        disabledKeys={['Cat', 'Dog', 'Kangaroo']}
        onRemove={onRemove}
        selectionMode="multiple"
      />,
    );
    const rows = screen.getAllByRole('row');
    expect(rows[0]).toHaveAttribute('aria-disabled', 'true');
    for (const button of screen.getAllByRole('button', { name: /Remove/ })) {
      expect(button).toBeDisabled();
    }
    await user.click(rows[0]!);
    expect(selectedTags()).toEqual([]);
    const group = screen.getByRole('grid');
    group.focus();
    await user.keyboard('{Backspace}');
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('moves focus to the previous tag when the last tag is removed', async () => {
    const user = userEvent.setup();
    render(<RemovableAnimals />);
    const group = screen.getByRole('grid');
    await user.click(group);
    await user.keyboard('{End}{Delete}');
    await waitFor(() => expect(active(group)).toBe('Dog'));
  });

  it('supports tabbing to the focused tag remove button', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<RemovableAnimals onRemove={onRemove} />);
    const group = screen.getByRole('grid');
    await user.tab();
    expect(group).toHaveFocus();
    await user.tab();
    const removeCat = screen.getByRole('button', { name: 'Remove Cat' });
    expect(removeCat).toHaveFocus();
    // Delete on the remove button removes its tag.
    await user.keyboard('{Delete}');
    expect(onRemove).toHaveBeenLastCalledWith(new Set(['Cat']));
    await waitFor(() => expect(active(group)).toBe('Dog'));
    expect(group).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Remove Dog' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(group).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(active(group)).toBe('Kangaroo');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Remove Kangaroo' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('supports onAction with selectionMode="single" and selectionBehavior="replace"', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<Animals onAction={onAction} selectionBehavior="replace" selectionMode="single" />);
    const rows = screen.getAllByRole('row');
    await user.dblClick(rows[0]!);
    expect(onAction).toHaveBeenCalledTimes(1);
    onAction.mockReset();
    await user.click(rows[1]!);
    expect(onAction).not.toHaveBeenCalled();
    expect(rows[1]).toHaveAttribute('aria-selected', 'true');
    await user.dblClick(rows[0]!);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(rows[0]).toHaveAttribute('aria-selected', 'false');
    expect(rows[1]).toHaveAttribute('aria-selected', 'false');
    onAction.mockReset();
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('supports onAction with selectionMode="multiple" and selectionBehavior="replace"', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<Animals onAction={onAction} selectionBehavior="replace" selectionMode="multiple" />);
    const rows = screen.getAllByRole('row');
    await user.dblClick(rows[0]!);
    expect(onAction).toHaveBeenCalledTimes(1);
    onAction.mockReset();
    await user.click(rows[1]!);
    expect(onAction).not.toHaveBeenCalled();
    expect(rows[1]).toHaveAttribute('aria-selected', 'true');
    await user.dblClick(rows[0]!);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(rows[0]).toHaveAttribute('aria-selected', 'true');
    expect(rows[1]).toHaveAttribute('aria-selected', 'false');
  });

  it('supports onAction on tags', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <TagGroup aria-label="Links">
        <Tag id="docs" onAction={onAction}>
          Docs
        </Tag>
      </TagGroup>,
    );
    await user.click(screen.getByRole('row', { name: 'Docs' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('renders the label and error message slots', () => {
    render(
      <TagGroup errorMessage="Pick fewer" isInvalid label="Topics">
        <Tag id="a">A</Tag>
      </TagGroup>,
    );
    const group = screen.getByRole('grid', { name: 'Topics' });
    expect(group).toHaveAccessibleDescription('Pick fewer');
    expect(within(group).getByRole('row', { name: 'A' })).toBeInTheDocument();
  });
});
