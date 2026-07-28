const {expect} = require('chai');
const {PassThrough, Readable} = require('stream');
const JSZip = require('jszip');
const ExcelJS = require('../../excel');

const collect = stream => {
  const chunks = [];
  stream.on('data', chunk => chunks.push(Buffer.from(chunk)));
  return chunks;
};

const reorderZipEntries = async (bytes, firstEntries) => {
  const source = await JSZip.loadAsync(bytes);
  const reordered = new JSZip();
  const files = Object.values(source.files).filter(file => !file.dir);
  const byName = new Map(files.map(file => [file.name, file]));
  const ordered = [
    ...firstEntries.map(name => byName.get(name)),
    ...files.filter(file => !firstEntries.includes(file.name)),
  ];
  const contents = await Promise.all(
    ordered.map(async file => [file.name, await file.async('nodebuffer')])
  );

  for (const [name, content] of contents) {
    reordered.file(name, content);
  }
  return reordered.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'});
};

describe('XLSX reviewed archive contracts', () => {
  it('round-trips document workbook facts', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Contract');
    sheet.mergeCells('A1:B1');
    sheet.getCell('A1').value = 'Header';
    sheet.getCell('A1').font = {bold: true};
    sheet.getCell('A2').value = new Date('2026-07-28T00:00:00.000Z');
    sheet.getCell('B2').value = {formula: '1+1', result: 2};
    sheet.getCell('C2').value = 1;
    sheet.addConditionalFormatting({
      ref: 'C2:C2',
      rules: [{
        type: 'dataBar',
        minLength: 10,
        cfvo: [{type: 'min'}, {type: 'max'}],
        color: {argb: 'FFFF5050'},
      }],
    });
    workbook.addWorksheet('Second').getCell('A1').value = 'Second sheet';
    const bytes = await workbook.xlsx.writeBuffer();
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(bytes);
    const loadedSheet = loaded.getWorksheet('Contract');
    expect(loaded.worksheets.map(worksheet => worksheet.name))
      .to.deep.equal(['Contract', 'Second']);
    expect(loadedSheet.getCell('A1').value).to.equal('Header');
    expect(loadedSheet.getCell('B1').isMerged).to.equal(true);
    expect(loadedSheet.getCell('A1').font.bold).to.equal(true);
    expect(loadedSheet.getCell('A2').value).to.be.instanceOf(Date);
    expect(loadedSheet.getCell('A2').value.toISOString())
      .to.equal('2026-07-28T00:00:00.000Z');
    expect(loadedSheet.getCell('B2').value)
      .to.deep.equal({formula: '1+1', result: 2});
    expect(loadedSheet.conditionalFormattings).to.have.length(1);
    expect(loadedSheet.conditionalFormattings[0].ref).to.equal('C2:C2');
    expect(loadedSheet.conditionalFormattings[0].rules[0].type)
      .to.equal('dataBar');
    expect(loaded.getWorksheet('Second').getCell('A1').value)
      .to.equal('Second sheet');
  });

  it('writes a streaming workbook readable in document mode', async () => {
    const output = new PassThrough();
    const chunks = collect(output);
    const writer = new ExcelJS.stream.xlsx.WorkbookWriter({stream: output});
    writer.addWorksheet('Stream').addRow(['safe']).commit();
    await writer.commit();
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(Buffer.concat(chunks));
    expect(loaded.getWorksheet('Stream').getCell('A1').value).to.equal('safe');
  });

  it('reads one-buffer document output through the streaming reader', async () => {
    const source = new ExcelJS.Workbook();
    source.addWorksheet('One Buffer').addRow(['safe']);
    const bytes = await source.xlsx.writeBuffer({
      zip: {compression: 'STORE'},
    });
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(
      Readable.from(Buffer.from(bytes))
    );
    const facts = [];
    for await (const worksheet of reader) {
      for await (const row of worksheet) {
        facts.push({name: worksheet.name, value: row.getCell(1).value});
      }
    }
    expect(facts).to.deep.equal([{name: 'One Buffer', value: 'safe'}]);
  });

  it('defers reordered worksheets until workbook metadata is ready', async () => {
    const source = new ExcelJS.Workbook();
    source.addWorksheet('Reordered').addRow(['safe']);
    const bytes = await source.xlsx.writeBuffer();
    const reordered = await reorderZipEntries(bytes, [
      'xl/sharedStrings.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/worksheets/sheet1.xml',
      'xl/workbook.xml',
    ]);
    const chunks = [];
    for (let offset = 0; offset < reordered.length; offset += 64) {
      chunks.push(reordered.subarray(offset, offset + 64));
    }
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(
      Readable.from(chunks)
    );
    const facts = [];
    for await (const worksheet of reader) {
      for await (const row of worksheet) {
        facts.push({name: worksheet.name, value: row.getCell(1).value});
      }
    }
    expect(facts).to.deep.equal([{name: 'Reordered', value: 'safe'}]);
  });
});
