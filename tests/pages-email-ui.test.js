'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('src/index.html');
const moduleSource = read('src/pages-email.mjs');
const emailComponent = read('src/vendor/brightdesk-design-system/email.js');
const emailStyles = read('src/vendor/brightdesk-design-system/email.css');

test('Pages exposes a labelled Email action and accessible composer dialog only from its own product window', () => {
  assert.match(html, /id="pages-email-open"/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /id="pages-email-dialog"/);
  assert.match(html, /aria-labelledby="pages-email-title"/);
  assert.match(moduleSource, /window\.brightdesk\?\.launchAppId\s*===\s*'pages'/);
  assert.match(moduleSource, /pagesEmailButton\.hidden\s*=\s*false/);
});

test('Email dialog clearly says the current document is not attached', () => {
  assert.match(html, /The current document is not attached/i);
  assert.match(html, /Export.*save a copy.*attach.*manually/i);
});

test('Pages imports the locally vendored Email component and local styles only', () => {
  assert.match(html, /vendor\/brightdesk-design-system\/email\.css/);
  assert.match(html, /pages-email\.css/);
  assert.match(html, /type="module"\s+src="pages-email\.mjs"/);
  assert.match(moduleSource, /from '\.\/vendor\/brightdesk-design-system\/email\.js'/);
  assert.doesNotMatch(moduleSource, /https?:\/\//i);
});

test('renderer delegates only the draft fields approved by the main-process mailto contract', () => {
  assert.match(moduleSource, /openDefaultMailApp\(/);
  assert.match(moduleSource, /to:\s*draft\.to/);
  assert.match(moduleSource, /cc:\s*draft\.cc/);
  assert.match(moduleSource, /bcc:\s*draft\.bcc/);
  assert.match(moduleSource, /subject:\s*draft\.subject/);
  assert.match(moduleSource, /textBody:\s*draft\.textBody/);
  assert.match(moduleSource, /attachments:\s*draft\.attachments/);
  assert.doesNotMatch(moduleSource, /FileReader|readFile|fetch\s*\(|XMLHttpRequest|accessToken|refreshToken/);
});

test('composer opens only after an explicit button click and does not send automatically', () => {
  assert.match(moduleSource, /pagesEmailButton\.addEventListener\('click'/);
  assert.match(moduleSource, /pagesEmailDialog\.showModal\(\)/);
  assert.match(moduleSource, /openDefaultMailApp/);
  assert.doesNotMatch(moduleSource, /\.send\(\)|sendMail|shell\.openExternal/);
});
test('no-account mail fallback requires preview and explicit confirmation before OS handoff', () => {
  const fallbackClick = emailComponent.slice(
    emailComponent.indexOf("defaultMailButton.addEventListener"),
    emailComponent.indexOf("function renderSenders")
  );
  const previewFlow = emailComponent.slice(
    emailComponent.indexOf("function showPreview"),
    emailComponent.indexOf("function composedTextBody")
  );
  assert.match(fallbackClick, /showPreview\(\)/);
  assert.match(previewFlow, /confirmCheckbox\.checked === true/);
  assert.match(previewFlow, /!previewed \|\| !confirmed/);
  assert.match(previewFlow, /openDefaultMail\(current\)/);
});
test('Pages fallback explains no provider is connected and does not invent a To capability error', () => {
  assert.match(emailComponent, /No email provider is connected inside Brightdesk/);
  assert.match(emailComponent, /draft in your default mail app below/);
  assert.doesNotMatch(emailComponent, /does not support To/);
  assert.match(emailStyles, /\.bd-email-composer__preview/);
});
