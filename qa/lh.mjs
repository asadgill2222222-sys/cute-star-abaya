import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dependency } from './dependencies.mjs';
import { root, reports, pages, serve, executablePath, artifactName } from './server.mjs';

const { default: lighthouse } = await dependency('lighthouse');
const { launch } = await dependency('chrome-launcher');
const categories = ['performance', 'accessibility', 'best-practices', 'seo'];
const metrics = ['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time'];
const live = process.argv.includes('--live');
const routes = process.argv.slice(2).filter(arg => arg !== '--live').map(route => route === '/' ? 'index.html' : route.replace(/^\//, ''));
if (routes.some(route => !pages.includes(route))) throw Error('Unknown Lighthouse route');

async function audit(origin, page) {
  const chrome = await launch({
    chromePath: executablePath,
    chromeFlags: ['--headless', '--no-sandbox', '--disable-dev-shm-usage']
  });
  try {
    const url = origin + '/' + (page === 'index.html' ? '' : page);
    const { lhr } = await lighthouse(url, {
      port: chrome.port, logLevel: 'error', formFactor: 'mobile', onlyCategories: categories
    });
    if (lhr.runtimeError) throw Error(lhr.runtimeError.message);
    if (lhr.finalDisplayedUrl !== url) throw Error('Unexpected destination ' + lhr.finalDisplayedUrl);
    await writeFile(path.join(details, artifactName(page) + '.json'), JSON.stringify(lhr));
    const findings = Object.fromEntries(categories.map(key => [
      key, lhr.categories[key].auditRefs.filter(ref => ref.weight > 0 || key === 'accessibility').map(ref => lhr.audits[ref.id])
        .filter(audit => typeof audit.score === 'number' && audit.score < 0.9)
        .map(audit => ({id:audit.id, title:audit.title, score:audit.score, details:audit.details?.items}))
    ]));
    return {
      page,
      url,
      diagnostics: Object.values(lhr.audits)
        .filter(audit => typeof audit.score === 'number' && audit.score < 0.9 && !categories.some(key => findings[key].some(item => item.id === audit.id)))
        .map(({id, title, score, displayValue, details}) => ({id, title, score, displayValue, items:details?.items})),
      categories: Object.fromEntries(categories.map(key => [key, Math.round(lhr.categories[key].score * 100)])),
      metrics: Object.fromEntries(metrics.map(key => [key, lhr.audits[key].numericValue])),
      findings
    };
  } finally {
    await chrome.kill();
  }
}

const out = path.join(root, 'lighthouse', live ? 'live' : '');
const details = path.join(reports, live ? 'lighthouse-live' : 'lighthouse');
await mkdir(out, { recursive: true });
await mkdir(details, { recursive: true });
const table = ['# Mobile Lighthouse', '', '| Page | Performance | Accessibility | Best practices | SEO | CLS |', '|---|---:|---:|---:|---:|---:|'];
const { origin, server } = live
  ? new URL((await readFile(path.join(root, 'index.html'), 'utf8')).match(/<link rel="canonical" href="([^"]+)"/)[1])
  : await serve();
try {
  for (const page of pages) {
    const file = path.join(out, artifactName(page) + '.json');
    if (routes.length && !routes.includes(page)) continue;
    const report = await audit(origin, page);
    await writeFile(file, JSON.stringify(report, null, 2) + '\n');
    const scores = categories.map(key => report.categories[key]);
    const cls = report.metrics['cumulative-layout-shift'];
    if (report.page !== page || !scores.every(Number.isInteger) || !Number.isFinite(cls)) {
      throw Error('Invalid report for ' + page);
    }
    if (scores[0] < 95 || scores.slice(1).some(score => score < 100) || cls !== 0 ||
        Object.values(report.findings).some(items => items.length)) process.exitCode = 1;
    for (const {id,score} of Object.values(report.findings).flat()) console.error(page, id, score);
    table.push('| ' + [page, ...scores, cls].join(' | ') + ' |');
    console.log(page, scores.join(' / '), 'CLS', cls);
  }
  if (!routes.length) await writeFile(path.join(live ? out : root, 'lighthouse-summary.md'), table.join('\n') + '\n');
} finally {
  server?.close();
}
