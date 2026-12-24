import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { build } from 'esbuild';

const root = process.cwd();
const baselineRef = process.argv[2] ?? 'origin/main';
const samples = 7;
const warmups = 2;

function revision(ref) {
  return execFileSync('git', ['rev-parse', '--verify', ref + '^{commit}'], { cwd: root, encoding: 'utf8' }).trim();
}

async function loadParser(sourceRoot, outputFile) {
  await build({
    stdin: {
      contents: "export { TodoParser } from './model/TodoParser'; export { DateParser } from './util/DateParser';",
      resolveDir: sourceRoot,
      loader: 'ts',
    },
    outfile: outputFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    nodePaths: [join(root, 'node_modules')],
    plugins: [{
      name: 'daily-notes-benchmark',
      setup(builder) {
        // Use the real parser and date handling without requiring Obsidian's global app.
        builder.onResolve({ filter: /^obsidian-daily-notes-interface$/ }, () => ({
          path: 'daily-notes',
          namespace: 'benchmark',
        }));
        builder.onResolve({ filter: /^obsidian$/ }, () => ({
          path: 'obsidian',
          namespace: 'benchmark',
        }));
        builder.onLoad({ filter: /^obsidian$/, namespace: 'benchmark' }, () => ({
          contents: 'export { default as moment } from "moment";',
          resolveDir: root,
          loader: 'js',
        }));
        builder.onLoad({ filter: /^daily-notes$/, namespace: 'benchmark' }, () => ({
          contents: 'export const getDailyNoteSettings = () => undefined; export const getDateFromPath = () => null; export const appHasDailyNotesPluginLoaded = () => false;',
          loader: 'js',
        }));
      },
    }],
  });
  // eslint-disable-next-line no-unsanitized/method -- outputFile is generated in our temporary directory.
  const { TodoParser, DateParser } = await import(pathToFileURL(outputFile).href);
  return new TodoParser(new DateParser('#%date%', 'yyyy-MM-dd'));
}

function notes(count, contents) {
  return Array.from({ length: count }, (_, i) => ({
    path: 'Notes/note-' + i + '.md',
    contents: contents(i),
  }));
}

const prose = (
  'Ordinary Markdown prose with a [[linked note]], **emphasis**, and a #topic tag.\n' +
  'A paragraph of text describing a project, its background, and related work.\n'
).repeat(40);
const datedTasks = Array.from({ length: 20 }, (_, i) =>
  '- [' + (i % 3 === 0 ? 'x' : ' ') + '] Task ' + i + ' #2026-12-23',
).join('\n');

const mixedMarkdown = [
  '- [ ] Ordinary task',
  '1. [ ] Numbered task',
  '+ [ ] Plus-bullet task',
  '  - [ ] Nested task',
  '~~~markdown',
  '- [ ] Example one',
  '- [ ] Example two',
  '~~~',
  '%%',
  '- [ ] Commented task',
  '%%',
  '- [x] Completed task #2026-12-23',
].join('\n');

const scenarios = [
  { name: 'No tasks', notes: notes(4000, () => prose), expected: 0 },
  { name: 'Sparse tasks', notes: notes(4000, (i) => prose + (i < 30 ? '- [ ] Task #2026-12-23\n' : '')), expected: 30 },
  { name: 'Prose with tasks', notes: notes(400, () => prose + '- [ ] Task #2026-12-23\n'), expected: 400 },
  { name: 'Task-heavy notes', notes: notes(400, () => datedTasks), expected: 8000 },
  { name: 'Mixed Markdown', notes: notes(400, () => prose + mixedMarkdown), expected: 2000 },
];

async function measure(parser, files) {
  let tasks = 0;
  const start = performance.now();
  for (const file of files) {
    tasks += (await parser.parseTasks(file.path, file.contents)).length;
  }
  return { ms: performance.now() - start, tasks };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function benchmark(scenario, before, after) {
  const timings = [[], []];
  const counts = [0, 0];
  const parsers = [before, after];
  // Alternate which revision runs first so warmup and shared runner variability affect both.
  for (let round = 0; round < warmups + samples; round++) {
    for (const index of round % 2 === 0 ? [0, 1] : [1, 0]) {
      const result = await measure(parsers[index], scenario.notes);
      counts[index] = result.tasks;
      if (round >= warmups) timings[index].push(result.ms);
    }
  }
  if (counts[1] !== scenario.expected) {
    throw new Error(scenario.name + ': expected ' + scenario.expected + ' tasks, got ' + counts[1]);
  }
  const baseMs = median(timings[0]);
  const headMs = median(timings[1]);
  return {
    scenario: scenario.name,
    notes: scenario.notes.length,
    'base tasks': counts[0],
    'head tasks': counts[1],
    'base ms': baseMs.toFixed(2),
    'head ms': headMs.toFixed(2),
    'head/base': (headMs / baseMs).toFixed(2) + 'x',
  };
}

const baseline = revision(baselineRef);
const head = revision('HEAD');
const temp = mkdtempSync(join(tmpdir(), 'todo-parser-benchmark-'));
try {
  const baseRoot = join(temp, 'base');
  mkdirSync(baseRoot);
  // Archive the base revision so its parser and related source files are benchmarked together.
  const archive = execFileSync('git', ['archive', baseline], { cwd: root, maxBuffer: 25 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', baseRoot], { input: archive });
  const before = await loadParser(baseRoot, join(temp, 'base.mjs'));
  const after = await loadParser(resolve(root), join(temp, 'head.mjs'));
  const results = [];
  for (const scenario of scenarios) {
    results.push(await benchmark(scenario, before, after));
  }
  const headers = Object.keys(results[0]);
  const table = [
    '## Parser benchmark',
    '',
    'Base ' + baseline.slice(0, 7) + ' → HEAD ' + head.slice(0, 7) + '. Median milliseconds over ' + samples + ' measured runs after ' + warmups + ' warmups.',
    '',
    '| ' + headers.join(' | ') + ' |',
    '| ' + headers.map(() => '---').join(' | ') + ' |',
    ...results.map((result) => '| ' + Object.values(result).join(' | ') + ' |'),
    '',
    'Includes parser and date handling; excludes vault I/O. Timings are informational to avoid a flaky CI gate.',
    '',
  ].join('\n');
  process.stdout.write(table + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, table);
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, 'report<<VAULT_TODOS_BENCHMARK\n' + table + '\nVAULT_TODOS_BENCHMARK\n');
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
