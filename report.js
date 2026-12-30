"use strict";

const reportMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function reportDocx(paragraphs) {
  const xml = value => String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/[&<>]/g, char => ({"&":"&amp;", "<":"&lt;", ">":"&gt;"})[char]);
  const body = paragraphs.map(([value, level]) => {
    const size = [22, 38, 29, 24][level ?? 0];
    const heading = level ? '<w:pPr><w:keepNext/><w:spacing w:before="210" w:after="80"/></w:pPr>' : "";
    const lines = String(value).split(/\r\n|\n|\r/).map(line =>
      '<w:t xml:space="preserve">' + xml(line) + '</w:t>').join("<w:br/>");
    return `<w:p>${heading}<w:r><w:rPr>${level ? '<w:b/><w:color w:val="14655E"/>' : ""}<w:sz w:val="${size}"/></w:rPr>${lines}</w:r></w:p>`;
  }).join("");
  return zipDocument({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>`
  });
}

function zipDocument(parts) {
  const encoder = new TextEncoder();
  const local = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, content] of Object.entries(parts)) {
    const name = encoder.encode(path);
    const bytes = encoder.encode('<?xml version="1.0" encoding="UTF-8"?>' + content);
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, 33, true);
    header.setUint32(14, ~crc, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, name.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(header.buffer, 4, 26));
    entry.setUint32(42, offset, true);
    local.push(header.buffer, name, bytes);
    directory.push(entry.buffer, name);
    offset += 30 + name.length + bytes.length;
    directorySize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, directory.length / 2, true);
  end.setUint16(10, directory.length / 2, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...directory, end.buffer], {type:reportMime});
}
