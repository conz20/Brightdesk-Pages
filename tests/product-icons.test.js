'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { PRODUCT_ICON_PATHS, getProductIconPath } = require('../src/app-icons.js');

const PRODUCT_IDS = [
  'pages', 'sheets', 'slides', 'notes', 'database',
  'forms', 'lists', 'planner', 'todo', 'loop'
];

test('maps exactly the ten Brightdesk customer products to local SVG assets', () => {
  assert.deepEqual(Object.keys(PRODUCT_ICON_PATHS), PRODUCT_IDS);
  for (const productId of PRODUCT_IDS) {
    const iconPath = getProductIconPath(productId);
    assert.match(iconPath, /^assets\/product-icons\/[a-z-]+\.svg$/);
    const absolutePath = path.join(__dirname, '..', 'src', iconPath);
    assert.ok(fs.existsSync(absolutePath), `Missing packaged icon for ${productId}: ${iconPath}`);
    const svg = fs.readFileSync(absolutePath, 'utf8');
    assert.match(svg, /<svg\b/, `${productId} icon must be an SVG`);
    assert.doesNotMatch(svg, /(?:href|src)=["']https?:\/\//i, `${productId} icon must not load external assets`);
  }
});

test('maps the internal slides and loop IDs to Decks and Workspace artwork', () => {
  assert.equal(getProductIconPath('slides'), 'assets/product-icons/decks.svg');
  assert.equal(getProductIconPath('loop'), 'assets/product-icons/workspace.svg');
});

test('rejects unknown product IDs instead of falling back to text glyphs', () => {
  assert.throws(() => getProductIconPath('brightdesk-ai'), RangeError);
  assert.throws(() => getProductIconPath(''), RangeError);
});

test('App Centre and cross-product navigation both use the shared icon lookup', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const managerStart = appSource.indexOf('function renderAppManager');
  const managerEnd = appSource.indexOf('function toggleAppInstall', managerStart);
  const navigationStart = appSource.indexOf('function syncAppNavigation');
  const navigationEnd = appSource.indexOf('async function refreshLanguageData', navigationStart);
  assert.ok(managerStart >= 0 && managerEnd > managerStart, 'App Centre renderer must exist');
  assert.ok(navigationStart >= 0 && navigationEnd > navigationStart, 'Product navigation renderer must exist');
  const managerSource = appSource.slice(managerStart, managerEnd);
  const navigationSource = appSource.slice(navigationStart, navigationEnd);
  assert.match(managerSource, /createProductIcon\(item\.id, 'card'\)/);
  assert.doesNotMatch(managerSource, /item\.icon/);
  assert.match(navigationSource, /createProductIcon\\(item\\.id,\\s*'navigation'\\)/);
  assert.doesNotMatch(navigationSource, /icon\.textContent\s*=\s*item\.icon/);

  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.ok(html.indexOf('<script src="app-icons.js"></script>') < html.indexOf('<script src="app.js"></script>'));
  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(packageJson.build.files.includes('src/**/*'), 'Desktop package must include the local icon assets');
});
