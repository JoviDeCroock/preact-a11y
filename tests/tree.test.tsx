import { render, screen, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { Tree, TreeItem, type TreeProps } from '../src/components';

function active(tree: HTMLElement) {
  const id = tree.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.getAttribute('aria-label') : undefined;
}

function selectedRows() {
  return screen
    .getAllByRole('row')
    .filter((row) => row.getAttribute('aria-selected') === 'true')
    .map((row) => row.getAttribute('aria-label'));
}

function Files(props: Partial<TreeProps>) {
  return (
    <Tree aria-label="Files" {...props}>
      <TreeItem id="docs" title="Docs">
        <TreeItem id="guide" title="Guide" />
        <TreeItem id="api" title="API">
          <TreeItem id="hooks" title="Hooks" />
        </TreeItem>
      </TreeItem>
      <TreeItem id="src" title="Source" />
      <TreeItem id="tests" title="Tests" />
    </Tree>
  );
}

describe('Tree', () => {
  it('expands, enters children, returns to parents, and exposes hierarchy metadata', async () => {
    const onExpandedChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Tree aria-label="Files" onExpandedChange={onExpandedChange}>
        <TreeItem id="documents" title="Documents">
          <TreeItem id="reports" title="Reports" />
          <TreeItem id="drafts" isDisabled title="Drafts" />
        </TreeItem>
        <TreeItem id="settings" title="Settings" />
      </Tree>,
    );
    const tree = screen.getByRole('treegrid', { name: 'Files' });
    await user.click(tree);
    const documents = screen.getByRole('row', { name: /Documents/ });
    expect(documents).toHaveAttribute('aria-level', '1');
    expect(documents).toHaveAttribute('aria-posinset', '1');
    expect(documents).toHaveAttribute('aria-setsize', '2');
    expect(documents).toHaveAttribute('aria-expanded', 'false');

    await user.keyboard('{ArrowRight}');
    expect(documents).toHaveAttribute('aria-expanded', 'true');
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['documents']));
    const reports = screen.getByRole('row', { name: 'Reports' });
    expect(reports).toHaveAttribute('aria-level', '2');

    await user.keyboard('{ArrowRight}');
    expect(tree).toHaveAttribute('aria-activedescendant', expect.stringMatching(/reports/));
    await user.keyboard('{ArrowLeft}');
    expect(tree).toHaveAttribute('aria-activedescendant', expect.stringMatching(/documents/));
    await user.keyboard('{ArrowLeft}');
    expect(documents).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('row', { name: 'Reports' })).not.toBeInTheDocument();
  });

  it('skips disabled visible nodes and supports selection and typeahead', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Tree
        aria-label="Pages"
        defaultExpandedKeys={['content']}
        onSelectionChange={onSelectionChange}
        selectionMode="multiple"
      >
        <TreeItem id="content" title="Content">
          <TreeItem id="archived" isDisabled title="Archived" />
          <TreeItem id="blog" title="Blog" />
        </TreeItem>
        <TreeItem id="settings" title="Settings" />
      </Tree>,
    );
    const tree = screen.getByRole('treegrid');
    await user.click(tree);
    await user.keyboard('{ArrowDown}');
    expect(tree).toHaveAttribute('aria-activedescendant', expect.stringMatching(/blog/));
    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['blog']));
    await user.keyboard('s');
    expect(tree).toHaveAttribute('aria-activedescendant', expect.stringMatching(/settings/));
  });

  it('uses F2 and Escape to enter and leave controls within a row', async () => {
    const user = userEvent.setup();
    render(
      <Tree aria-label="Actions">
        <TreeItem id="report" title={<button>Rename report</button>} />
      </Tree>,
    );
    const tree = screen.getByRole('treegrid');
    await user.click(tree);
    await user.keyboard('{F2}');
    const rename = screen.getByRole('button', { name: 'Rename report' });
    expect(rename).toHaveFocus();
    expect(rename).toHaveAttribute('tabindex', '-1');
    await user.keyboard('{Escape}');
    expect(tree).toHaveFocus();
  });

  it('exposes nested set size, position and level metadata', () => {
    render(<Files defaultExpandedKeys={['docs', 'api']} />);
    const api = screen.getByRole('row', { name: 'API' });
    expect(api).toHaveAttribute('aria-level', '2');
    expect(api).toHaveAttribute('aria-posinset', '2');
    expect(api).toHaveAttribute('aria-setsize', '2');
    expect(api).toHaveAttribute('aria-expanded', 'true');
    const hooks = screen.getByRole('row', { name: 'Hooks' });
    expect(hooks).toHaveAttribute('aria-level', '3');
    expect(hooks).not.toHaveAttribute('aria-expanded');
    expect(screen.getByRole('row', { name: 'Tests' })).toHaveAttribute('aria-posinset', '3');
  });

  it('swaps the expand and collapse arrows in RTL', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="he-IL">
        <Files />
      </I18nProvider>,
    );
    const tree = screen.getByRole('treegrid');
    await user.click(tree);
    const docs = screen.getByRole('row', { name: 'Docs' });
    await user.keyboard('{ArrowRight}');
    expect(docs).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{ArrowLeft}');
    expect(docs).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{ArrowLeft}');
    expect(active(tree)).toBe('Guide');
    await user.keyboard('{ArrowRight}');
    expect(active(tree)).toBe('Docs');
    await user.keyboard('{ArrowRight}');
    expect(docs).toHaveAttribute('aria-expanded', 'false');
  });

  it('toggles expansion with Enter and click when selection is off', async () => {
    const user = userEvent.setup();
    render(<Files selectionMode="none" />);
    const tree = screen.getByRole('treegrid');
    const docs = screen.getByRole('row', { name: 'Docs' });
    expect(docs).not.toHaveAttribute('aria-selected');
    await user.click(docs);
    expect(docs).toHaveAttribute('aria-expanded', 'true');
    expect(tree).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(docs).toHaveAttribute('aria-expanded', 'false');
    // Leaf rows have nothing to toggle.
    await user.keyboard('{ArrowDown}{Enter}');
    expect(active(tree)).toBe('Source');
  });

  it('labels the expand button and keeps it out of the tab order', async () => {
    const user = userEvent.setup();
    render(<Files />);
    const tree = screen.getByRole('treegrid');
    const docs = screen.getByRole('row', { name: 'Docs' });
    const button = within(docs).getByRole('button', { name: 'Expand Docs' });
    expect(button).toHaveAttribute('tabindex', '-1');
    await user.click(button);
    expect(docs).toHaveAttribute('aria-expanded', 'true');
    expect(within(docs).getByRole('button', { name: 'Collapse Docs' })).toBeInTheDocument();
    expect(active(tree)).toBe('Docs');
    // Expanding with the button does not select the row.
    expect(selectedRows()).toEqual([]);
    // F2 has no other controls to enter in this row.
    tree.focus();
    await user.keyboard('{F2}');
    expect(tree).toHaveFocus();
  });

  it('supports range selection, select all and Escape in multiple selection mode', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <Files
        defaultExpandedKeys={['docs']}
        onSelectionChange={onSelectionChange}
        selectionMode="multiple"
      />,
    );
    const tree = screen.getByRole('treegrid');
    expect(tree).toHaveAttribute('aria-multiselectable', 'true');
    await user.click(tree);
    await user.keyboard(' {Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(selectedRows()).toEqual(['Docs', 'Guide', 'API']);
    await user.keyboard('{Control>}a{/Control}');
    expect(selectedRows()).toEqual(['Docs', 'Guide', 'API', 'Source', 'Tests']);
    await user.keyboard('{Escape}');
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set());
  });

  it('supports disabled keys and onAction', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<Files disabledKeys={['src']} onAction={onAction} selectionMode="none" />);
    const tree = screen.getByRole('treegrid');
    expect(screen.getByRole('row', { name: 'Source' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(tree);
    await user.keyboard('{ArrowDown}');
    expect(active(tree)).toBe('Tests');
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledWith('tests');
    await user.click(screen.getByRole('row', { name: 'Source' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does nothing on ArrowLeft for a collapsed root row', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(<Files onExpandedChange={onExpandedChange} />);
    const tree = screen.getByRole('treegrid');
    await user.click(tree);
    await user.keyboard('{ArrowLeft}');
    expect(active(tree)).toBe('Docs');
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('supports controlled expanded keys', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(<Files expandedKeys={[]} onExpandedChange={onExpandedChange} />);
    await user.click(screen.getByRole('treegrid'));
    await user.keyboard('{ArrowRight}');
    expect(onExpandedChange).toHaveBeenCalledWith(new Set(['docs']));
    expect(screen.getByRole('row', { name: 'Docs' })).toHaveAttribute('aria-expanded', 'false');
  });
});
