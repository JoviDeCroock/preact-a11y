import { render, screen } from '@testing-library/preact';
import type { ComponentChildren } from 'preact';
import { describe, expect, it } from 'vitest';
import {
  BuiltCollection,
  Collection,
  CollectionBuilder,
  createBranchComponent,
  createLeafComponent,
  type BuiltCollectionNode,
} from '../src';

interface Item {
  id: string;
  name: string;
}

interface ItemProps {
  id?: string;
  value?: Item;
  textValue?: string;
  children?: ComponentChildren;
}

const ItemNode = createLeafComponent<Item, ItemProps, HTMLLIElement>(
  'item',
  (props, elementRef, node) => (
    <li ref={elementRef} data-key={node.key}>
      {props.children}
    </li>
  ),
);

const SectionNode = createBranchComponent<Item, ItemProps, HTMLElement>(
  'section',
  (props, elementRef) => <section ref={elementRef}>{props.children}</section>,
);

describe('collection construction', () => {
  it('builds keyed immutable snapshots from dynamic Preact children', () => {
    const items: Item[] = [
      { id: 'alpha', name: 'Alpha' },
      { id: 'bravo', name: 'Bravo' },
    ];

    render(
      <CollectionBuilder
        content={
          <Collection items={items} idScope="suggestions">
            {(item) => <ItemNode textValue={item.name}>{item.name}</ItemNode>}
          </Collection>
        }
      >
        {(collection) => (
          <output data-testid="snapshot">
            {[...collection]
              .map((node) => `${node.key}:${node.textValue}:${(node.value as Item | null)?.name}`)
              .join('|')}
          </output>
        )}
      </CollectionBuilder>,
    );

    expect(screen.getByTestId('snapshot')).toHaveTextContent(
      'suggestions-alpha:Alpha:Alpha|suggestions-bravo:Bravo:Bravo',
    );
  });

  it('tracks branch relationships separately from flattened navigation', () => {
    let section: BuiltCollectionNode | undefined;
    let child: BuiltCollectionNode | undefined;
    let after: BuiltCollectionNode | undefined;

    render(
      <CollectionBuilder
        content={
          <>
            <SectionNode id="group">
              <ItemNode id="nested">Nested</ItemNode>
            </SectionNode>
            <ItemNode id="after">After</ItemNode>
          </>
        }
      >
        {(collection) => {
          section = collection.getItem('group');
          child = collection.getItem('nested');
          after = collection.getItem('after');
          return <span>ready</span>;
        }}
      </CollectionBuilder>,
    );

    expect(section?.firstChildKey).toBe('nested');
    expect(child?.parentKey).toBe('group');
    expect(child?.nextKey).toBeNull();
    expect(after?.prevKey).toBe('group');
    expect(section && [...section.childNodes].map((node) => node.key)).toEqual(['nested']);
  });

  it('renders leaf components directly with Preact element refs', () => {
    const { container } = render(<ItemNode id="direct">Direct</ItemNode>);
    expect(container.querySelector('[data-key="direct"]')).toHaveTextContent('Direct');
  });

  it('exposes collection queries and filtering on the built snapshot', () => {
    let snapshot: BuiltCollection | undefined;
    function Wrapper(props: { children: ComponentChildren }) {
      return <div>{props.children}</div>;
    }
    render(
      <CollectionBuilder
        content={
          <Wrapper>
            <SectionNode id="fruit">
              <ItemNode id="apple">Apple</ItemNode>
              <ItemNode id="pear">Pear</ItemNode>
            </SectionNode>
            <ItemNode id="kale" textValue="Kale (vegetable)">
              <b>Kale</b>
            </ItemNode>
          </Wrapper>
        }
      >
        {(collection) => {
          snapshot = collection;
          return <ul>{[...collection].map((node) => node.render?.(node))}</ul>;
        }}
      </CollectionBuilder>,
    );
    expect(snapshot!.size).toBe(4);
    expect([...snapshot!.getKeys()]).toEqual(['fruit', 'apple', 'pear', 'kale']);
    expect(snapshot!.at(-1)?.key).toBe('kale');
    expect(snapshot!.getFirstKey()).toBe('fruit');
    expect(snapshot!.getLastKey()).toBe('kale');
    expect(snapshot!.getKeyAfter('apple')).toBe('pear');
    expect(snapshot!.getKeyBefore('apple')).toBe('fruit');
    expect(snapshot!.getKeyAfter('missing')).toBeNull();
    expect(snapshot!.getKeyBefore('missing')).toBeNull();
    expect([...snapshot!.getChildren('fruit')].map((node) => node.key)).toEqual(['apple', 'pear']);
    expect([...snapshot!.getChildren('missing')]).toEqual([]);
    expect(snapshot!.getTextValue('kale')).toBe('Kale (vegetable)');
    expect(snapshot!.getTextValue('missing')).toBe('');
    expect(snapshot!.getItem('apple')?.level).toBe(1);
    const filtered = snapshot!.filter((text) => text.startsWith('P'));
    expect([...filtered].map((node) => node.key)).toEqual(['pear']);
    expect(screen.getByText('Kale').tagName).toBe('B');
  });

  it('feeds nodes into custom collections and supports addIdAndValue={false}', () => {
    const added: string[] = [];
    let committed: Array<string | number | null> = [];
    class Custom extends BuiltCollection {
      addNode(node: BuiltCollectionNode) {
        added.push(String(node.key));
      }
      commit(first: string | number | null, last: string | number | null) {
        committed = [first, last];
      }
    }
    const items = [{ key: 'one', name: 'One' }, { name: 'Two' }];
    let plain: BuiltCollection | undefined;
    render(
      <>
        <CollectionBuilder
          content={
            <Collection items={items}>{(item) => <ItemNode>{item.name}</ItemNode>}</Collection>
          }
          createCollection={() => new Custom()}
        >
          {() => null}
        </CollectionBuilder>
        <CollectionBuilder
          content={
            <Collection addIdAndValue={false} items={items}>
              {(item) => <ItemNode>{item.name}</ItemNode>}
            </Collection>
          }
          createCollection={() => new BuiltCollection()}
        >
          {(collection) => {
            plain = collection;
            return null;
          }}
        </CollectionBuilder>
      </>,
    );
    expect(added).toEqual(['one', '1']);
    expect(committed).toEqual(['one', 1]);
    expect([...plain!].map((node) => node.value)).toEqual([null, null]);
  });

  it('renders Collection on its own', () => {
    render(
      <ul>
        <Collection items={[{ id: 'a', name: 'A' }]}>
          {(item) => <ItemNode>{item.name}</ItemNode>}
        </Collection>
        <Collection>
          <ItemNode id="static">Static</ItemNode>
        </Collection>
      </ul>,
    );
    expect(screen.getByText('A')).toHaveAttribute('data-key', 'a');
    expect(screen.getByText('Static')).toHaveAttribute('data-key', 'static');
  });
});
