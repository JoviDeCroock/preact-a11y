#!/usr/bin/env node
// Verifies that the published ESM entries are tree-shakeable:
// 1. Importing an entry for its side effects alone (with `sideEffects` ignored) leaves no code,
//    so the package does nothing at import time.
// 2. A single small export doesn't pull in unrelated module-level code, checked with both rollup
//    (which trusts `@__PURE__` annotations) and esbuild (which is stricter about calls and spreads).
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { rollup } from 'rollup';

const root = fileURLToPath(new URL('..', import.meta.url));
const entries = { hooks: `${root}dist/index.js`, components: `${root}dist/components.js` };
const isExternal = (id) => id === 'preact' || id.startsWith('preact/');

// Gzipped byte budgets for tiny imports. They catch module-level code that bundlers have to keep.
const budgets = [
  { name: 'useId', entry: 'hooks', limit: 500 },
  { name: 'mergeProps', entry: 'hooks', limit: 900 },
  { name: 'filterDOMProps', entry: 'hooks', limit: 800 },
  { name: 'useLabel', entry: 'hooks', limit: 700 },
];

async function rollupBundle(source, moduleSideEffects) {
  const bundle = await rollup({
    input: 'entry',
    external: isExternal,
    treeshake: { moduleSideEffects },
    onwarn() {},
    plugins: [
      {
        name: 'virtual-entry',
        resolveId: (id) => (id === 'entry' ? id : null),
        load: (id) => (id === 'entry' ? source : null),
      },
    ],
  });
  const { output } = await bundle.generate({ format: 'es' });
  await bundle.close();
  return output.map((chunk) => chunk.code ?? '').join('\n');
}

async function esbuildBundle(source) {
  const result = await build({
    stdin: { contents: source, resolveDir: root, loader: 'js' },
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    external: ['preact', 'preact/*'],
    logLevel: 'silent',
  });
  return result.outputFiles[0].text;
}

const failures = [];

const bare = await Promise.all(
  Object.entries(entries).map(async ([name, file]) => [
    name,
    await rollupBundle(`import ${JSON.stringify(file)};`, true),
  ]),
);
for (const [name, code] of bare) {
  const leftover = code
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('import '))
    .join('\n');
  if (leftover) {
    failures.push(
      `importing the ${name} entry runs module-level code:\n${leftover.slice(0, 1500)}`,
    );
  }
}

const sized = await Promise.all(
  budgets.flatMap(({ name, entry, limit }) => {
    const source = `export { ${name} } from ${JSON.stringify(entries[entry])};`;
    return [
      ['rollup', rollupBundle(source, false)],
      ['esbuild', esbuildBundle(source)],
    ].map(async ([tool, code]) => ({ tool, name, limit, size: gzipSync(await code).length }));
  }),
);
for (const { tool, name, limit, size } of sized) {
  if (size > limit) {
    failures.push(`${tool}: \`${name}\` alone is ${size} B gzipped (budget ${limit} B)`);
  }
}

if (failures.length > 0) {
  console.error(`tree-shaking check failed:\n\n${failures.join('\n\n')}`);
  process.exit(1);
}

console.log(
  `tree-shaking: both entries are side-effect free; ${budgets.map((b) => b.name).join(', ')} stay within budget`,
);
