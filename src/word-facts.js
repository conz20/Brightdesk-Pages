// The facts about a Word file (author, subject and so on) and how much of it may be changed.
'use strict';

const { readFacts, readGuard } = require('./pages-parts');

const escape = words => String(words).replace(/[&<>]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign]);
const plain = words =>
  words
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, number, hex, name) =>
      name
        ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name.toLowerCase()]
        : String.fromCodePoint(Math.min(0x10ffff, number ? Number(number) : parseInt(hex, 16)))
    );

const CORE = {
  author: 'dc:creator',
  subject: 'dc:subject',
  keywords: 'cp:keywords',
  comments: 'dc:description',
  category: 'cp:category'
};
const APP = { company: 'Company', manager: 'Manager' };
const EDIT = {
  read: 'readOnly',
  comments: 'comments',
  forms: 'forms',
  changes: 'trackedChanges'
};
// Names that a program writes when nobody gave one.
const NOBODY = ['Brightdesk Pages', 'Un-named', 'python-docx'];

async function factsFromWord(read) {
  const [core, app, settings] = await Promise.all(['docProps/core.xml', 'docProps/app.xml', 'word/settings.xml'].map(read));
  const found = (xml, names) =>
    Object.entries(names).map(([fact, tag]) => {
      const words = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`).exec(xml || '')?.[1];
      return [fact, words ? plain(words) : ''];
    });
  const facts = readFacts(Object.fromEntries([...found(core, CORE), ...found(app, APP)].filter(([, words]) => !NOBODY.includes(words))));
  const protection = /<w:documentProtection\s[^>]*>/.exec(settings || '')?.[0] || '';
  const isOn = /w:enforcement="(?:1|true|on)"/.test(protection);
  const edit = /w:edit="(\w+)"/.exec(protection)?.[1];
  const guard = isOn ? readGuard({ mode: Object.keys(EDIT).find(mode => EDIT[mode] === edit) }) : null;
  return facts || guard ? { ...(facts ? { facts } : {}), ...(guard ? { guard } : {}) } : null;
}

// Puts facts and protection into a finished Word file.
async function putFactsInWord(contents, { facts, guard }) {
  if (!facts && !guard) return contents;
  const zip = await require('jszip').loadAsync(contents);
  const change = async (name, use) => zip.file(name, use(await zip.file(name).async('string')));
  const put = (xml, tag, words, end) => {
    const old = new RegExp(`<${tag}(?:\\s[^>]*)?(?:/>|>[^<]*</${tag}>)`);
    const made = `<${tag}>${escape(words)}</${tag}>`;
    return old.test(xml) ? xml.replace(old, () => made) : xml.replace(end, () => made + end);
  };
  if (facts) {
    await change('docProps/core.xml', xml =>
      Object.entries(CORE).reduce((out, [fact, tag]) => (facts[fact] ? put(out, tag, facts[fact], '</cp:coreProperties>') : out), xml)
    );
    await change('docProps/app.xml', xml => {
      const open = xml.replace(/<Properties([^>]*)\/>/, '<Properties$1></Properties>');
      return Object.entries(APP).reduce((out, [fact, tag]) => (facts[fact] ? put(out, tag, facts[fact], '</Properties>') : out), open);
    });
  }
  if (guard)
    await change('word/settings.xml', xml => xml.replace(/(?=<w:defaultTabStop)/, `<w:documentProtection w:edit="${EDIT[guard.mode]}" w:enforcement="1"/>`));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { factsFromWord, putFactsInWord };
