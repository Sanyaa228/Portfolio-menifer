import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import CleanCSS from 'clean-css';
import { minify as minifyHTML } from 'html-minifier-terser';
import { transform } from 'esbuild';
import chokidar from 'chokidar';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');
const WATCH = process.argv.includes('--watch');
const cleanCSS = new CleanCSS({ level: 2 });

const bytes = (value) => Buffer.byteLength(value);
const formatBytes = (value) => `${(value / 1024).toFixed(2)} KB`;
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex').slice(0, 8);
const withHash = (filename, digest) => {
  const ext = path.extname(filename);
  return `${path.basename(filename, ext)}.${digest}${ext}`;
};

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else files.push(fullPath);
  }
  return files;
}

async function build() {
  const started = Date.now();
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  const report = [];
  const htmlPath = path.join(SRC, 'index.html');
  const cssPath = path.join(SRC, 'style.css');
  const jsPath = path.join(SRC, 'script.js');

  const originalCSS = await fs.readFile(cssPath, 'utf8');
  const minifiedCSS = cleanCSS.minify(originalCSS);
  if (minifiedCSS.errors.length) throw new Error(minifiedCSS.errors.join('\n'));
  const cssName = withHash('style.css', hash(minifiedCSS.styles));
  await fs.writeFile(path.join(DIST, cssName), minifiedCSS.styles);
  report.push({ file: 'style.css', output: cssName, before: bytes(originalCSS), after: bytes(minifiedCSS.styles) });

  const originalJS = await fs.readFile(jsPath, 'utf8');
  const minifiedJS = await transform(originalJS, {
    loader: 'js',
    minify: true,
    target: 'es2018',
    legalComments: 'none'
  });
  const jsName = withHash('script.js', hash(minifiedJS.code));
  await fs.writeFile(path.join(DIST, jsName), minifiedJS.code);
  report.push({ file: 'script.js', output: jsName, before: bytes(originalJS), after: bytes(minifiedJS.code) });

  let originalHTML = await fs.readFile(htmlPath, 'utf8');
  originalHTML = originalHTML
    .replace(/href=(['"])style\.css\1/g, `href="$${'{' }CSS_FILE${'}'}"`)
    .replace(/src=(['"])script\.js\1/g, `src="$${'{' }JS_FILE${'}'}"`)
    .replace(/\$\{CSS_FILE\}/g, cssName)
    .replace(/\$\{JS_FILE\}/g, jsName);

  const minifiedHTML = await minifyHTML(originalHTML, {
    collapseWhitespace: true,
    removeComments: true,
    removeRedundantAttributes: true,
    removeEmptyAttributes: true,
    minifyCSS: true,
    minifyJS: false,
    sortAttributes: true,
    sortClassName: true
  });
  await fs.writeFile(path.join(DIST, 'index.html'), minifiedHTML);
  report.push({ file: 'index.html', output: 'index.html', before: bytes(await fs.readFile(htmlPath)), after: bytes(minifiedHTML) });

  // Остальные файлы (например, изображения и шрифты) копируются в dist.
  const allFiles = await walk(SRC);
  for (const file of allFiles) {
    const relative = path.relative(SRC, file);
    if (['index.html', 'style.css', 'script.js'].includes(relative)) continue;
    const destination = path.join(DIST, relative);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(file, destination);
    const stat = await fs.stat(file);
    report.push({ file: relative, output: relative, before: stat.size, after: stat.size, copied: true });
  }

  const totalBefore = report.reduce((sum, item) => sum + item.before, 0);
  const totalAfter = report.reduce((sum, item) => sum + item.after, 0);
  const lines = [
    '# Build report', '',
    `Generated: ${new Date().toLocaleString('ru-RU')}`, '',
    '| Файл | Результат | До | После | Экономия |',
    '|---|---|---:|---:|---:|',
    ...report.map((item) => {
      const saved = item.before - item.after;
      const percent = item.before ? ((saved / item.before) * 100).toFixed(1) : '0.0';
      return `| ${item.file} | ${item.output} | ${formatBytes(item.before)} | ${formatBytes(item.after)} | ${formatBytes(saved)} (${percent}%) |`;
    }),
    '',
    `**Всего:** ${formatBytes(totalBefore)} → ${formatBytes(totalAfter)}; экономия ${formatBytes(totalBefore - totalAfter)} (${totalBefore ? (((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1) : '0.0'}%).`, ''
  ];
  await fs.writeFile(path.join(DIST, 'report.md'), lines.join('\n'));
  await fs.writeFile(path.join(DIST, 'report.json'), JSON.stringify({ files: report, totalBefore, totalAfter }, null, 2));

  console.log(`\nСборка завершена за ${Date.now() - started} мс`);
  console.table(report.map((item) => ({
    Файл: item.file,
    Результат: item.output,
    'До, KB': (item.before / 1024).toFixed(2),
    'После, KB': (item.after / 1024).toFixed(2),
    'Экономия, %': item.before ? (((item.before - item.after) / item.before) * 100).toFixed(1) : '0.0'
  })));
  console.log(`Итого: ${formatBytes(totalBefore)} → ${formatBytes(totalAfter)}. Папка: dist/`);
}

let building = false;
let queued = false;
async function safeBuild() {
  if (building) { queued = true; return; }
  building = true;
  try { await build(); }
  catch (error) { console.error('Ошибка сборки:', error); }
  finally {
    building = false;
    if (queued) { queued = false; await safeBuild(); }
  }
}

await safeBuild();
if (WATCH) {
  console.log('\nРежим наблюдения включён. Изменяй файлы в src/ — dist/ пересоберётся автоматически.');
  chokidar.watch(SRC, { ignoreInitial: true }).on('all', async (event, file) => {
    console.log(`\nИзменение: ${event} ${path.relative(SRC, file)}`);
    await safeBuild();
  });
}
