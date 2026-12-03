const test = require('node:test');
const assert = require('node:assert/strict');
const { assertDocxPackageSize } = require('../src/file-service');

function archiveWithSizes(...sizes) {
  return { files: Object.fromEntries(sizes.map((size, index) => [
    `part-${index}.xml`,
    { name: `part-${index}.xml`, dir: false, _data: { uncompressedSize: size } }
  ])) };
}

test('DOCX package size guard accepts packages within the uncompressed limit', () => {
  assert.doesNotThrow(() => assertDocxPackageSize(archiveWithSizes(1024, 2048)));
});

test('DOCX package size guard rejects packages above the uncompressed limit', () => {
  assert.throws(
    () => assertDocxPackageSize(archiveWithSizes(200 * 1024 * 1024 + 1)),
    /uncompressed size limit/
  );
});

test('DOCX package size guard rejects invalid ZIP entry size metadata', () => {
  const archive = archiveWithSizes(1024);
  archive.files['part-0.xml']._data.uncompressedSize = -1;
  assert.throws(() => assertDocxPackageSize(archive), /invalid uncompressed size/);
});
