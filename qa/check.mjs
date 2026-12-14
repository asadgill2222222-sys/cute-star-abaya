import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { dependency } from './dependencies.mjs';
import { inspectContrast } from './contrast-render.mjs';
const { chromium } = (await dependency('playwright-core')).default;
import { root, pages, serve, mobile, executablePath, decodeHero } from './server.mjs';

const widths = [360,390,430];
const files = [...pages,'404.html'];
const robots = await readFile(path.join(root,'robots.txt'), 'utf8');
const home = await readFile(path.join(root, 'index.html'), 'utf8');
const site = new URL(home.match(/<link rel="canonical" href="([^"]+)"/)[1]).origin;
const sitemap = await readFile(path.join(root,'sitemap.xml'), 'utf8');
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
if (!/^https?:/.test(site) || !/^Allow: \/$/m.test(robots) ||
    robots.match(/^Sitemap: (\S+)$/m)?.[1] !== site + '/sitemap.xml' || locations.length !== pages.length ||
    pages.some(file => !locations.includes(site + '/' + (file === 'index.html' ? '' : file)))) {
  throw Error('Inconsistent site origin or sitemap routes');
}
const descriptions = new Set();

const read = file => readFile(path.join(root, file), 'utf8');
const forbidden = [
  /AED|per day|daily rate|monthly rate|same[- ]day|24\/7|licen[cs]e[ds]?|permit|certified|accredited|guarantee|warranty|award|no\.\s*1\b|best in|leading|our work|ve[s]age/i,
  /nida|japanese|korean|embroider|bridal|kids|hand[- ]?made|5[\s.-]*5[\s.-]*4[\s.-]*8[\s.-]*3[\s.-]*8[\s.-]*9[\s.-]*4[\s.-]*5|483\s*8945/i,
  /\d[\d,.]*\s*\+?\s*(?:google\s+)?reviews?\b|\breviews?\s*[:(]?\s*\d|\b(?:reviewCount|ratingCount|aggregateRating|ratingValue)\b/i,
  /openingHours|\b\d{1,2}(?:\s*:\s*\d{2}\b|\s*[ap]\.?m\.?\b)|\b(?:open|closed?|hours)\s+(?:from\s+|at\s+)?\d/i,
  /\p{Script=Arabic}/u
];
function scanCopy(file, value) {
  const copy = value.normalize('NFKC').replace(/[\s\u00a0]+/gu, ' ');
  for (const pattern of forbidden) {
    const match = copy.match(pattern);
    if (match) throw Error(file + ' contains restricted copy (' + match[0] + ')');
  }
}

const assets = new Set();
for (const file of [...files, 'site.js', 'site.css']) {
  const raw = await read(file);
  // Also cover literal destinations in scripts, CSS and non-scripted navigation.
  for (const [target] of raw.matchAll(/\btel:[^\s"'<>)]+|(?:https?:\/\/)?(?:www\.)?(?:wa\.me|instagram\.com)\/[^\s"'<>)]+/gi)) {
    if (target !== 'tel:+971568141075' && target !== 'https://www.instagram.com/cutestar_abaya/' &&
        !/^https:\/\/wa\.me\/971568141075(?:\?text=[^#]+)?$/.test(target)) throw Error('Unverified contact on ' + file);
  }
  // URL destinations are validated independently of the surrounding copy.
  const source = file.endsWith('.html') ? raw.replace(/\s(?:href|src|(?:image)?srcset)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,'') : raw;
  scanCopy(file, source);
  if (/\b4\.9\b/.test(source.replace('<p>4.9 on Google</p>', ''))) throw Error(file + ' contains a misplaced rating');
  for (const match of raw.matchAll(/\bimages\/([\w.-]+\.(?:webp|jpe?g|png|avif|gif|svg))\b/gi)) assets.add(match[1]);
}
const available = await readdir(path.join(root, 'images'));
if (available.length !== assets.size || !available.every(name => assets.has(name))) {
  throw Error('Missing or unused images: ' + [...assets].filter(name => !available.includes(name))
    .concat(available.filter(name => !assets.has(name))).join(', '));
}
if ((await stat(path.join(root, 'images/whatsapp-preview.jpg'))).size >= 300000) throw Error('Oversized share image');
if (((await read('site.css')).match(/font-display\s*:\s*swap\b/g) || []).length !== 2) throw Error('Expected two swapping fonts');

function collectCopy() {
  const text = [document.title];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    if (!node.parentElement.closest('script,style,noscript')) text.push(node.data);
  }
  // Include hidden menu items, folded answers and accessible names.
  for (const element of document.querySelectorAll('*')) {
    for (const {name,value} of element.attributes) {
      if (/^(?:alt|aria-.+|title|data-(?:wide-)?alt)$/.test(name)) text.push(value);
    }
  }
  for (const tag of document.querySelectorAll('meta[content]')) {
    if (!/^(?:og:image:(?:width|height)|viewport)$/.test(tag.name || tag.getAttribute('property')) &&
        !/^https?:\/\//i.test(tag.content)) text.push(tag.content);
  }
  return text.join(' ').replace(/\s+/g, ' ');
}

function verifyCopy(file, text) {
  scanCopy(file, text);
  const dated = text.replaceAll('056 814 1075','');
  const dates = dated.match(/\b\d{4}\b/g) || [];
  if (dates.some(year => year !== '2013') || dates.length !== (dated.match(/\bsince 2013\b/gi) || []).length ||
      dates.length !== (['index.html','about.html'].includes(file) ? 1 : 0)) throw Error('Unexpected year on ' + file);
  if (/\b\d+[.,]\d+\b|[★☆]/.test(text.replace('4.9 on Google',''))) throw Error('Unexpected rating on ' + file);
}

const {server, origin} = await serve();
const issues = [];
let browser;

function inspectLayout() {
  const errors = [];
  const scope = document.querySelector('dialog[open]') || document.body;
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth ||
      scope.scrollWidth > scope.clientWidth) errors.push('Horizontal overflow');
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    if (!node.textContent.trim() || node.parentElement.closest('script,style,svg')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    if (range.getBoundingClientRect().height && node.parentElement.checkVisibility() &&
        parseFloat(getComputedStyle(node.parentElement).fontSize) < 16) {
      errors.push('Small text: ' + node.textContent.trim());
    }
  }
  for (const el of scope.querySelectorAll('a,button,summary,input,select,textarea')) {
    if (!el.checkVisibility({visibilityProperty:true})) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 44 || rect.height < 44) errors.push('Small target: ' + el.outerHTML.slice(0,120));
  }
  const footer = document.querySelector('footer');
  for (const summary of footer.querySelectorAll('summary')) {
    if (summary.getBoundingClientRect().height < 56) errors.push('Small footer summary');
  }
  for (const link of footer.querySelectorAll('a')) {
    if (link.checkVisibility() && (link.scrollWidth>link.offsetWidth+1 || link.getBoundingClientRect().right>innerWidth || link.offsetHeight>55)) errors.push('Wrapped or clipped footer link');
    if (getComputedStyle(link).textDecorationLine.includes('underline')) errors.push('Footer underline at rest');
  }
  if (footer.querySelector('.big').scrollWidth > footer.querySelector('.big').clientWidth + 1) errors.push('Wordmark overflow');
  return errors;
}

async function inspectReferences({collectionPage,site,pages}) {
  const errors = [];
  const urls = new Set();
  const missing = location.pathname === '/404.html';
  const canonical = site + (location.pathname === '/index.html' ? '/' : location.pathname);
  const links = document.querySelectorAll('link[rel=canonical]');
  if (links.length !== 1 || links[0]?.getAttribute('href') !== canonical) errors.push('Invalid canonical URL');
  if (missing !== !!document.querySelector('meta[name=robots][content*=noindex]')) errors.push('Invalid indexing directive');
  if (missing && !document.querySelector('.hero a[href="/"]')) errors.push('Missing return link');
  const preview = site + '/images/whatsapp-preview.jpg';
  function meta(key, expected) {
    const attr = key.startsWith('og:') ? 'property' : 'name';
    const tags = document.querySelectorAll('meta[' + attr + '="' + key + '"]');
    const value = tags[0]?.content;
    if (tags.length !== 1 || !value?.trim() || (expected !== undefined && value !== expected)) errors.push('Invalid ' + key);
    return value;
  }
  const description = meta('description');
  meta('theme-color', getComputedStyle(document.documentElement).getPropertyValue('--alabaster').trim());
  meta('og:type', 'website');
  meta('og:site_name', 'Cute Star Abaya & Shela');
  meta('og:url', canonical);
  meta('og:image:width', '1200');
  meta('og:image:height', '630');
  meta('og:image:alt');
  meta('twitter:card', 'summary_large_image');
  for (const name of ['og:', 'twitter:']) {
    meta(name + 'title', document.title);
    meta(name + 'description', description);
    meta(name + 'image', preview);
  }
  const tel = 'tel:+971568141075';
  const pin = 'https://www.google.com/maps/search/?api=1&query=Cute%20Star%20Abaya%20%26%20Shela%20Al%20Maydour%20St%20Mohamed%20Bin%20Zayed%20City%20Abu%20Dhabi';
  const account = 'https://www.instagram.com/cutestar_abaya/';
  const route = location.pathname.slice(1).replace(/\.html$/, '') || 'index';
  const actions = {
    '404':'ask about a visit',index:'ask about a look on your Home page',collection:'ask about Collection',fitting:'arrange a fitting',
    'style-inspiration':'ask about Style inspiration',about:'ask about the boutique on your About page',
    faq:'follow up on FAQ & enquiries',contact:'ask about the directions on your Contact page'
  };
  const request = collectionPage ? 'ask about ' + document.querySelector('h1').textContent.trim() : actions[route];
  const message = "Hello Cute Star Abaya & Shela, I'd like to " + request + '.';
  const address = "https://wa.me/971568141075?text=" + encodeURIComponent(message).replaceAll("'",'%27');
  for(const a of document.querySelectorAll('a[href*="wa.me"]')) {
    if(a.href!==address || new URL(a.href).searchParams.get('text')!==message) errors.push('WhatsApp number or message on '+route);
  }
  if(document.querySelector('[lang="ar"],[dir="rtl"]') || /[\u0600-\u06ff]/.test(document.documentElement.outerHTML)) errors.push('Expected English only');
  function checkReference(value, base, isLink = false) {
    let url;
    try {
      url = new URL(value, base);
    } catch {
      errors.push('Invalid URL ' + value);
      return;
    }
    if (url.protocol === 'tel:' && value !== tel) errors.push('Invalid call link');
    if (url.hostname === 'wa.me' && value !== address) errors.push('Invalid WhatsApp destination');
    if (url.hostname.endsWith('instagram.com') && value !== account) errors.push('Invalid Instagram destination');
    if (url.origin === site) url = new URL(url.pathname + url.search + url.hash, location.origin);
    if (isLink && url.origin !== location.origin && ![tel,pin,account,address].includes(url.href)) errors.push('Unverified link '+value);
    if (url.origin === location.origin) urls.add(url.href);
    else if (!isLink && !['data:', 'blob:'].includes(url.protocol)) errors.push('Remote asset ' + value);
  }
  for (const el of document.querySelectorAll('[src],[href],[srcset],[imagesrcset],meta[property="og:url"],meta[property="og:image"],meta[name="twitter:image"]')) {
    for (const key of ['src','href','srcset','imagesrcset','content']) {
      const value = el.getAttribute(key);
      if (!value) continue;
      const items = key.endsWith('srcset') ? value.split(',').map(item => item.trim().split(/\s+/)[0]) : [value];
      for (const item of items) {
        if (missing && !/^(?:\/|#|https?:\/\/|tel:)/.test(item)) errors.push('Relative 404 URL ' + item);
        checkReference(item, document.baseURI, el.tagName === 'A');
      }
    }
  }
  const visitedSheets = new Set();
  function inspectSheet(sheet) {
    if (visitedSheets.has(sheet)) return;
    visitedSheets.add(sheet);
    const base = sheet.href || document.baseURI;
    for (const rule of sheet.cssRules) {
      for (const match of rule.cssText.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/gi)) checkReference(match[1], base);
      if (rule.styleSheet) inspectSheet(rule.styleSheet);
    }
  }
  for (const sheet of document.styleSheets) inspectSheet(sheet);
  for(const el of document.querySelectorAll('.hero-copy,.hero-copy *:not(svg,path),header,header a,header button.toggle')){
    if (missing && el.matches('header')) continue;
    const style=getComputedStyle(el);
    const divider = missing && el.matches('nav section') && style.borderStyle === 'solid none none';
    if(style.backgroundColor!=='rgba(0, 0, 0, 0)' || style.backgroundImage!=='none' || style.boxShadow!=='none' || (!divider && style.borderStyle!=='none')) errors.push('Box behind '+el.tagName);
  }
  const floating = document.querySelector('a.float[hidden][inert]');
  if (!floating || floating.tagName!=='A' || document.querySelectorAll('.float').length!==1 || floating.getAttribute('href')!==address ||
      floating.getAttribute('aria-label')!=='Chat with Cute Star Abaya & Shela on WhatsApp' ||
      !floating.querySelector('svg path') || floating.querySelector('button') ||
      floating.href !== document.querySelector('.closing .primary')?.href) errors.push('Floating WhatsApp anchor');
  const accounts=[...document.querySelectorAll('a[href*="instagram.com"]')];
  if(accounts.length!==(route==='contact'?3:2) || accounts.some(a=>a.href!==account || a.textContent!=='Instagram' || !a.closest('footer') && !(route==='contact' && a.closest('.contact')))) errors.push('Unexpected Instagram link');
  if(!document.querySelector('.closing .call') || document.querySelector('.closing .call').href!==tel ||
      !document.querySelector('.closing').innerText.includes('Opening times are confirmed on WhatsApp.')) errors.push('Missing booking information');
  if(!document.querySelector('footer .footbar a[href="tel:+971568141075"]') || document.querySelector('form')) errors.push('Footer number or form');
  const preloads = [...document.querySelectorAll('link[rel=preload][as=image]')];
  const sources = [...document.querySelectorAll('.hero source, .hero img')];
  if (preloads.length !== sources.length || preloads.filter(link => matchMedia(link.media || 'all').matches).length !== (missing ? 0 : 1)) {
    errors.push('Incorrect number of hero preloads');
  }
  for (const source of sources) {
    if (!preloads.some(link => link.fetchPriority === 'high' && link.imageSrcset === source.srcset &&
        link.imageSizes === source.sizes && (!source.media || link.media === source.media))) errors.push('Mismatched hero preload');
  }
  const fonts = [...document.querySelectorAll('link[rel=preload][as=font][type="font/woff2"][crossorigin]')];
  if (fonts.length !== 2 || !['body','display'].every(face =>
    fonts.some(link => link.href === location.origin + '/fonts/' + face + '.woff2'))) errors.push('Incorrect font preloads');
  if (document.styleSheets.length !== 1 || !document.querySelector('link[rel=stylesheet][href$="site.css"]') ||
      !document.querySelector('script[defer][src$="site.js"]')) errors.push('Unexpected CSS or script loading');
  if (document.querySelector('.hero :is(button,.primary,a[href^="tel:"],a[href^="https:"])')) errors.push('Unexpected hero action');
  if (document.querySelectorAll('.hero h1').length!==1 || document.querySelectorAll('.hero p').length!==(route==='index'||missing?1:0)) errors.push('Hero structure');
  if (!document.querySelector('button.toggle[aria-controls="menu"][aria-expanded="false"][aria-label="Open menu"]') || !document.querySelector('dialog#menu')) errors.push('Menu contract');
  if (route==='fitting' && document.querySelectorAll('.step').length!==8) errors.push('Booking sequence');
  if (route==='faq' && document.querySelectorAll('main details').length!==9) errors.push('Missing questions');
  const mark = '4.9 on Google';
  const ratings = [...document.querySelectorAll('.closing p')].filter(p => p.textContent === mark);
  if (ratings.length !== 1 || ratings[0].childElementCount || !ratings[0].checkVisibility() ||
      !document.querySelector('.closing').textContent.includes(mark) ||
      document.body.textContent.split(mark).length!==2 || /\d+\.\d+|[★☆]/.test(document.body.textContent.replace(mark,''))) errors.push('Unexpected rating');
  const primary = document.querySelector('.closing a.primary');
  if(!primary || primary.href!==address || !primary.textContent.includes('WhatsApp')) errors.push('Missing primary chat');
  const mapLinks = [...document.querySelectorAll('.closing a')].filter(link => link.hostname === 'www.google.com');
  if (!primary || !['Open in Google Maps','Read our reviews on Google'].every(label => mapLinks.some(link => link.textContent === label))) errors.push('Missing contact details');

  for(const el of document.querySelectorAll('footer summary')) if(el.getBoundingClientRect().height<44) errors.push('Small footer summary');
  for(const el of document.querySelectorAll('footer a')) if(getComputedStyle(el).textDecorationLine.includes('underline')) errors.push('Footer underline at rest');
  if(!document.querySelector('footer .big[aria-hidden="true"]')) errors.push('Missing decorative wordmark');
  const menuRoutes = [...document.querySelectorAll('#menu nav a')].map(a=>a.pathname);
  const order = pages.map(file => '/' + file);
  if (route==='contact' && !document.querySelector('.contact address')?.textContent.includes('(inside Millennium Express Supermarket)')) errors.push('Missing address');
  if (['index','collection'].includes(route)) {
    const entries = [...document.querySelectorAll('.piece')];
    if (entries.map(a=>a.pathname).join()!==order.slice(2,5).join() || entries.some(a=>!a.querySelector('img'))) errors.push('Collection links');
  }
  if(menuRoutes.join()!==order.join()) errors.push('Menu routes');
  for(const image of document.images){
    const hero=!!image.closest('.hero');
    if(!image.closest('picture') || !image.alt.trim() || !image.src.endsWith('.webp') ||
       !(+image.getAttribute('width') > 0 && +image.getAttribute('height') > 0)) errors.push('Incomplete image metadata');
    if(hero ? image.loading==='lazy'||image.fetchPriority!=='high' : image.loading!=='lazy'||image.decoding!=='async') errors.push('Image loading');
  }
  for (const source of document.querySelectorAll('picture img, picture source')) {
    if (!source.srcset || !source.sizes || /\bauto\b/.test(source.sizes) ||
        !source.srcset.split(',').every(item => /\.webp\s+\d+w$/.test(item.trim()))) errors.push('Invalid responsive image candidates');
  }
  for(const el of document.querySelectorAll('.step picture')) {
    const r=el.getBoundingClientRect();
    if(el.closest('.step').querySelector('.caption').getBoundingClientRect().top < r.bottom-1) errors.push('Portrait must precede step copy');
    if(Math.abs(r.width/r.height-.8)>.015) errors.push('Step image aspect ratio');
  }
  if (collectionPage) {
    for (const selector of ['.story','.included','.journey','.finishing','.audience','.faq-section','.enquiry','.closing']) {
      if (!document.querySelector(selector)) errors.push('Missing ' + selector);
    }
    if (document.querySelectorAll('.step').length !== (route==='collection/custom-sizing'?4:3) || document.querySelectorAll('.faq-section details').length !== 5 || document.querySelectorAll('.included li').length !== 3 || document.querySelectorAll('.reel li').length!==3) errors.push('Incomplete collection sections');
    if (![...document.querySelectorAll('h2')].some(h => h.textContent === 'Who it’s for')) errors.push('Missing audience');
    const action = document.querySelector('.enquiry a');
    if (action?.href!==address || !action.textContent.includes('WhatsApp')) errors.push('Collection enquiry link');
  }
  await Promise.all([...urls].map(async href => {
    const url = new URL(href);
    try {
      if (/\.(?:webp|jpg)$/.test(url.pathname)) {
        const image = new Image();
        image.src = href;
        await image.decode();
        if (url.pathname.endsWith('.jpg') && (image.naturalWidth !== 1200 || image.naturalHeight !== 630)) errors.push('Preview size');
        return;
      }
      const response = await fetch(url, {method:url.hash ? 'GET' : 'HEAD'});
      if (!response.ok) {
        errors.push('Missing ' + href);
      } else if (url.hash) {
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        if (!html.getElementById(decodeURIComponent(url.hash.slice(1)))) errors.push('Missing fragment ' + href);
      }
    } catch (error) {
      errors.push('Cannot check ' + href + ' (' + error.message + ')');
    }
  }));
  return errors;
}

async function inspectDetails(page, report, collectionPage) {
  const details = await page.locator('details').all();
  if (collectionPage && !details.length) report('Missing collection FAQs');
  for (const item of details) {
    const summary = item.locator(':scope > summary');
    const name = await summary.textContent();
    const wasOpen = await item.evaluate(el => el.open);
    await summary.focus();
    await page.keyboard.press('Enter');
    if (await item.evaluate(el => el.open) === wasOpen) report('Enter failed on ' + name);
    await page.keyboard.press('Space');
    if (await item.evaluate(el => el.open) !== wasOpen) report('Space failed on ' + name);
  }
}

try {
  for (const [route,file,code] of [['/', 'index.html', 200], ['/missing/nested/page/', '404.html', 404]]) {
    const response = await fetch(origin + route);
    if (response.status !== code || await response.text() !== await readFile(path.join(root,file), 'utf8')) {
      issues.push('Wrong response for ' + route);
    }
  }
  browser = await chromium.launch({executablePath,args:['--no-sandbox']});
  const nested = await browser.newPage(mobile(390));
  nested.on('pageerror', error => issues.push('Nested 404: ' + error.message));
  nested.on('response', response => {
    if (!response.request().isNavigationRequest() && !response.ok()) issues.push('Missing 404 asset ' + response.url());
  });
  const errorPage = await nested.goto(origin + '/missing/nested/page/');
  await nested.evaluate(() => document.fonts.ready);
  if (errorPage.status() !== 404 || !await nested.locator('.missing .hero a[href="/"]').isVisible() ||
      !await nested.evaluate(() => document.fonts.size === 2 && [...document.fonts].every(face => face.status === 'loaded'))) {
    issues.push('Nested 404 failed to render');
  }
  await nested.locator('header .toggle').click();
  if (!await nested.locator('#menu').isVisible()) issues.push('Nested 404 menu failed');
  await nested.close();
  for (const file of files) {
    const route = '/' + file;
    const collectionPage = file.startsWith('collection/');
    for (const width of widths) {
      const page = await browser.newPage(mobile(width));
      const report = message => issues.push(route + ' ' + width + ': ' + message);
      page.on('pageerror', error => report(error.message));
      page.on('console', msg => { if (msg.type() === 'error') report(msg.text()); });
      page.on('requestfailed', request => report('Failed request ' + request.url() + ' ' + request.failure()?.errorText));
      page.on('response', response => { if (response.status() >= 400) report(response.status() + ' ' + response.url()); });
      page.on('request', request => { if (new URL(request.url()).origin !== origin) report('Remote request ' + request.url()); });
      await page.goto(origin + route);
      await page.evaluate(() => document.fonts.ready);
      (await page.evaluate(inspectLayout)).forEach(report);
      if (file !== '404.html') await page.evaluate(decodeHero);
      (await page.evaluate(inspectReferences, {collectionPage,site,pages})).forEach(report);
      verifyCopy(file, await page.evaluate(collectCopy));
      if (width === widths[0]) {
        const description = await page.locator('meta[name=description]').getAttribute('content');
        if (descriptions.has(description)) report('Duplicate meta description');
        descriptions.add(description);
      }
      (await page.evaluate(inspectContrast)).forEach(report);
      {
        for(const disclosure of await page.locator('details').all()) {
          const original = await disclosure.evaluate(el=>{const open=el.open;el.open=true;return open;});
          (await page.evaluate(inspectLayout)).forEach(report);
          (await page.evaluate(inspectContrast)).forEach(report);
          await disclosure.evaluate((el,open)=>el.open=open, original);
        }
      }
      const floating = page.locator('.float');
      if (await floating.isVisible() || !await floating.evaluate(el => el.inert)) report('Floating link active at the hero');
      if (file==='index.html') {
        await page.locator('.hero a[href="#story"]').click();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        if (!(await floating.isVisible()) || !await page.locator('header.past-hero').count()) report('Story link left hero in view');
      }
      await page.evaluate(() => scrollTo(0, document.querySelector('.hero').offsetHeight - 18));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      if (await floating.isVisible() || !await floating.evaluate(el => el.inert)) report('Link active before hero fully out');
      await page.evaluate(() => scrollTo(0, document.querySelector('.hero').offsetHeight + 10));
      await floating.waitFor({state:'visible'});
      if (await floating.evaluate(el => el.inert || el.tagName!=='A' || el.offsetWidth < 44 || el.offsetHeight < 44 || !document.querySelector('header.past-hero') || !el.href.startsWith('https://wa.me/971568141075?text=') || el.href!==document.querySelector('.closing .primary').href || el.getBoundingClientRect().bottom>innerHeight-12 || el.getBoundingClientRect().right>innerWidth-12)) report('Invalid floating link or header after hero');
      if (width===390) {
        await page.emulateMedia({reducedMotion:'reduce'});
        if (file==='index.html') {
          const list=page.locator('.rail');
          await page.getByRole('button',{name:'Next collection'}).click();
          await page.waitForFunction(()=>document.querySelector('.rail').scrollLeft>100);
          await page.getByRole('button',{name:'Previous collection'}).click();
          await page.waitForFunction(()=>document.querySelector('.rail').scrollLeft<2);
          if(await list.locator('a').count()!==3) report('Collection length');
        }
        if(file==='index.html' || file==='fitting.html') {
          const tabs=page.getByRole('tab');
          await tabs.first().focus();
          for(const [key,index] of [['ArrowRight',1],['End',2],['Home',0],['ArrowLeft',2]]){
            await page.keyboard.press(key);
            if(!await tabs.nth(index).evaluate(t=>t.getAttribute('aria-selected')==='true' && t===document.activeElement && document.getElementById(t.getAttribute('aria-controls')).offsetHeight>0)) report('Fitting guide '+key);
            (await page.evaluate(inspectLayout)).forEach(report);
            (await page.evaluate(inspectContrast)).forEach(report);
          }
        }
        if (file==='style-inspiration.html') {
          const zoom=page.getByRole('button',{name:'Enlarge image 1'});
          await zoom.click();
          (await page.evaluate(inspectLayout)).forEach(report);
          (await page.evaluate(inspectContrast)).forEach(report);
          await page.keyboard.press('ArrowRight');
          if (await page.locator('#album picture').getAttribute('data-image')!=='gallery-3') report('Album arrow');
          await page.getByRole('button',{name:'Previous image'}).click();
          if (await page.locator('#album picture').getAttribute('data-image')!=='gallery-2') report('Album button');
          await page.keyboard.press('Escape');
          await page.waitForFunction(()=>document.querySelectorAll('.gallery picture').length===4 && document.activeElement===document.querySelector('.zoom'));
        }
      }
      if (collectionPage && width===390) {
        await page.getByRole('button',{name:'Next detail'}).click();
        await page.waitForFunction(()=>document.querySelector('.reel').scrollLeft>100);
        await page.getByRole('button',{name:'Previous detail'}).click();
        await page.waitForFunction(()=>document.querySelector('.reel').scrollLeft<2);
      }
      await page.evaluate(()=>scrollTo(0,0));
      await floating.waitFor({state:'hidden'});
      if (!await floating.evaluate(el=>el.inert)) report('Floating link not inert on return');
      await page.locator('.closing .primary').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
      await floating.waitFor({state:'visible'});
      await inspectDetails(page, report, collectionPage);
      await page.evaluate(()=>scrollTo(0,0));
      await floating.waitFor({state:'hidden'});
      const toggle = page.getByRole('button',{name:'Open menu'});
      await toggle.click();
      if (!await page.getByRole('dialog').isVisible() || await toggle.getAttribute('aria-expanded') !== 'true') report('Menu failed to open');
      (await page.evaluate(inspectLayout)).forEach(report);
      (await page.evaluate(inspectContrast)).forEach(report);
      if (await page.locator('#menu').evaluate(e=>e.scrollWidth>e.clientWidth+1)) report('Menu overflow');
      const menuItems=page.locator('#menu a,#menu button');
      await menuItems.last().focus();
      await page.keyboard.press('Tab');
      if(!await menuItems.first().evaluate(el=>el===document.activeElement)) report('Tab escaped menu');
      await page.keyboard.press('Shift+Tab');
      if(!await menuItems.last().evaluate(el=>el===document.activeElement)) report('Shift+Tab escaped menu');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('dialog[open]') && document.activeElement === document.querySelector('.toggle'));
      await page.close();
    }
    for(const width of [768,1280]) {
      const page = await browser.newPage({viewport:{width,height:900}});
      page.setDefaultTimeout(90000);
      await page.goto(origin + route);
      await page.evaluate(()=>document.fonts.ready);
      if (file !== '404.html') await page.evaluate(decodeHero);
      verifyCopy(file, await page.evaluate(collectCopy));
      const errors = await page.evaluate(()=>{
        const failures=[];
        if (document.documentElement.scrollWidth>innerWidth) failures.push('Overflow');
        const visible = document.querySelector('footer .columns');
        if (document.querySelector('footer .big').scrollWidth>document.querySelector('footer .big').clientWidth+1) failures.push('Desktop wordmark width');
        if (visible.querySelectorAll(':scope > div').length!==3 || !visible.offsetHeight || document.querySelector('footer .compact').offsetHeight) failures.push('Desktop footer');
        for(const p of visible.querySelectorAll('p')) {
          const style=getComputedStyle(p);
          if(style.textTransform!=='uppercase' || style.letterSpacing!=='normal' || parseFloat(style.fontSize)<16) failures.push('Footer column headings');
        }
        for(const a of visible.querySelectorAll('a')) if(a.offsetHeight<44 || a.offsetWidth<44 || a.getBoundingClientRect().right>innerWidth+1 || getComputedStyle(a).textDecorationLine!=='none' || a.scrollWidth>a.offsetWidth+1) failures.push('Footer links');
        for(const [i,step] of [...document.querySelectorAll('.step')].entries()) {
          const img = step.querySelector('picture').getBoundingClientRect();
          const label = step.querySelector('.caption').getBoundingClientRect();
          if (Math.abs(img.width/img.height-.8)>.015 || (img.left<label.left)!==(i%2===0)) failures.push('Step layout');
        }
        return failures;
      });
      if(file==='index.html'||file==='collection.html') {
        const entries=await page.locator('.piece').all();
        if(entries.length!==3) errors.push('Collection entry count');
        for(const entry of entries){
          await entry.focus();
          if (!await entry.evaluate(a=>a===document.activeElement && a.querySelector('img').checkVisibility() && a.pathname.startsWith('/collection/') && a.getBoundingClientRect().right<=innerWidth)) errors.push('Collection navigation');
        }
      }
      issues.push(...errors.map(e=>route+' '+width+': '+e));
      await page.close();
    }
    if (collectionPage) {
      const page = await browser.newPage({...mobile(390), javaScriptEnabled:false});
      await page.goto(origin + route);
      await inspectDetails(page, message => issues.push(route + ' without JavaScript: ' + message), true);
      await page.close();
    }
    console.log(route, widths.join('/'));
  }
} finally {
  await browser?.close();
  server.close();
}
console.log(issues.length ? issues.join('\n') : 'ALL OK at 360/390/430 on all ' + files.length +
  ' pages including 404. Verified origins, metadata, copy, contacts, assets, layout, text size, taps, contrast, navigation, keyboard and console.');
process.exitCode = issues.length ? 1 : 0;
