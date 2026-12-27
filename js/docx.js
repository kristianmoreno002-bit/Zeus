/* ==========================================================================
   Zeus · libro como documento de Word (.docx), sin librerías ni servidor

   Un .docx es un ZIP con varios archivos XML. Aquí se arma a mano:
     · un ZIP mínimo (sin comprimir, método «store», con CRC32);
     · portada, un capítulo por página nueva (Título 1), número de página abajo;
     · cada tramo de texto con su negrita, cursiva, subrayado, color, tamaño (en medios puntos) y letra.
   Las fuentes de Word son las equivalentes de las de Zeus (Georgia, Arial, Trebuchet MS, Courier New, Comic Sans MS).
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  /* ---------- ZIP ---------- */

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /** ZIP sin comprimir. `files`: [{ name, data: string | Uint8Array }]. Devuelve los bytes del archivo. */
  function zip(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const entries = files.map((f) => {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      return { name, data, crc: crc32(data) };
    });
    let size = 22;
    entries.forEach((e) => (size += 30 + e.name.length + e.data.length + 46 + e.name.length));
    const out = new Uint8Array(size);
    const view = new DataView(out.buffer);
    let pos = 0;
    const u16 = (v) => {
      view.setUint16(pos, v, true);
      pos += 2;
    };
    const u32 = (v) => {
      view.setUint32(pos, v >>> 0, true);
      pos += 4;
    };
    const bytes = (b) => {
      out.set(b, pos);
      pos += b.length;
    };
    entries.forEach((e) => {
      e.offset = pos;
      u32(0x04034b50);
      u16(20); // versión necesaria
      u16(0x0800); // nombres en UTF-8
      u16(0); // sin comprimir
      u16(dosTime);
      u16(dosDate);
      u32(e.crc);
      u32(e.data.length);
      u32(e.data.length);
      u16(e.name.length);
      u16(0);
      bytes(e.name);
      bytes(e.data);
    });
    const centralStart = pos;
    entries.forEach((e) => {
      u32(0x02014b50);
      u16(20);
      u16(20);
      u16(0x0800);
      u16(0);
      u16(dosTime);
      u16(dosDate);
      u32(e.crc);
      u32(e.data.length);
      u32(e.data.length);
      u16(e.name.length);
      u16(0);
      u16(0);
      u16(0);
      u16(0);
      u32(0);
      u32(e.offset);
      bytes(e.name);
    });
    const centralSize = pos - centralStart;
    u32(0x06054b50);
    u16(0);
    u16(0);
    u16(entries.length);
    u16(entries.length);
    u32(centralSize);
    u32(centralStart);
    u16(0);
    return out;
  }

  /* ---------- XML de Word ---------- */

  // Caracteres que XML no admite (controles y sustitutos sueltos) se quitan; el resto se escapa
  const xmlText = (t) =>
    String(t)
      .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const fontName = (id) => {
    const f = Z.richText.FONTS.find((x) => x.id === id);
    return f ? f.docx : null;
  };

  function runProps(r) {
    let x = '';
    const font = r.f ? fontName(r.f) : null;
    if (font) x += '<w:rFonts w:ascii="' + xmlText(font) + '" w:hAnsi="' + xmlText(font) + '" w:cs="' + xmlText(font) + '"/>';
    if (r.b) x += '<w:b/><w:bCs/>';
    if (r.i) x += '<w:i/><w:iCs/>';
    if (r.c && /^#[0-9a-f]{6}$/i.test(r.c)) x += '<w:color w:val="' + r.c.slice(1).toUpperCase() + '"/>';
    if (r.s) {
      const half = Math.round(r.s * 2);
      x += '<w:sz w:val="' + half + '"/><w:szCs w:val="' + half + '"/>';
    }
    if (r.u) x += '<w:u w:val="single"/>';
    return x ? '<w:rPr>' + x + '</w:rPr>' : '';
  }

  function runXml(r) {
    const props = runProps(r);
    const parts = r.t.split('\n').map((line) => '<w:t xml:space="preserve">' + xmlText(line) + '</w:t>');
    return '<w:r>' + props + parts.join('<w:br/>') + '</w:r>';
  }

  const paragraphXml = (p) => (p.r.length ? '<w:p>' + p.r.map(runXml).join('') + '</w:p>' : '<w:p/>');

  function documentXml(book) {
    const body = [];
    body.push('<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">' + xmlText(book.title) + '</w:t></w:r></w:p>');
    if (book.author) body.push('<w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr><w:r><w:t xml:space="preserve">' + xmlText(book.author) + '</w:t></w:r></w:p>');
    book.chapters.forEach((c) => {
      body.push('<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:pageBreakBefore/></w:pPr><w:r><w:t xml:space="preserve">' + xmlText(c.title) + '</w:t></w:r></w:p>');
      c.doc.p.forEach((p) => body.push(paragraphXml(p)));
    });
    body.push(
      '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="12240" w:h="15840"/>' +
        '<w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/><w:titlePg/></w:sectPr>'
    );
    return XML + '<w:document xmlns:w="' + W_NS + '" xmlns:r="' + R_NS + '"><w:body>' + body.join('') + '</w:body></w:document>';
  }

  const stylesXml = () =>
    XML +
    '<w:styles xmlns:w="' + W_NS + '">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Georgia"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:before="4200" w:after="240" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="60"/><w:szCs w:val="60"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:keepNext/><w:spacing w:before="0" w:after="360" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '</w:styles>';

  const footerXml = () =>
    XML +
    '<w:ftr xmlns:w="' + W_NS + '" xmlns:r="' + R_NS + '"><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>' +
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';

  const contentTypes = () =>
    XML +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '</Types>';

  const rootRels = () =>
    XML +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '</Relationships>';

  const documentRels = () =>
    XML +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
    '</Relationships>';

  const coreXml = (book) =>
    XML +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:title>' + xmlText(book.title) + '</dc:title><dc:creator>' + xmlText(book.author || 'Zeus') + '</dc:creator>' +
    '<dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</dcterms:created></cp:coreProperties>';

  /**
   * Arma el .docx de un libro.
   * book: { title, author, chapters: [{ title, doc }] } con `doc` en el modelo de Z.richText ({ p: [{ r: [...] }] }).
   * Devuelve los bytes del archivo.
   */
  function build(book) {
    return zip([
      { name: '[Content_Types].xml', data: contentTypes() },
      { name: '_rels/.rels', data: rootRels() },
      { name: 'word/document.xml', data: documentXml(book) },
      { name: 'word/_rels/document.xml.rels', data: documentRels() },
      { name: 'word/styles.xml', data: stylesXml() },
      { name: 'word/footer1.xml', data: footerXml() },
      { name: 'docProps/core.xml', data: coreXml(book) },
    ]);
  }

  Z.docx = { build, zip, crc32, documentXml };
})();
