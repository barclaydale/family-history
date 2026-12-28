/* "Name photos": look at one archive photo at a time, fix its name and details, and keep the
   archive's two workbooks in step. Everything happens on the user's own drive through the File
   System Access API (Chrome and Edge); nothing is sent anywhere.
   Parts, in order: small helpers, zip, workbook reading and editing, names, files and saving, the page. */
(function () {
  var FH = (window.FH = window.FH || {});
  var START = "01_Start-Here", CATALOG = "Archive-Catalog.xlsx", LOG = "Name-Change-Log.xlsx";
  var LOG_SHEET = "Changes from the website", BACKUPS = "Catalog-Backups", PREVIEWS = "Photo-Previews";
  var PHOTO_TYPES = ["Photo", "Studio portrait", "Postcard", "Artwork"];
  var LOG_HEAD = ["Date and time", "File number", "Old name", "New name", "Folder", "What changed", "Before", "After"];
  /* page field -> catalog column, and how several values are joined in one cell */
  var FIELDS = { date: "Date", how: "How the date is known", people: "People", places: "Places", topics: "Topics", desc: "What it shows", check: "Check this" };
  var JOIN = { people: "; ", places: "; ", topics: ", " };
  var INDEXES = [["People", "people"], ["Places", "places"], ["Topics", "topics"]];
  var MAX_NAME = 120, MAX_PATH = 200; /* folder + name; leaves room for the drive and parent folders in Windows' 260 */

  /* ---------- small helpers ---------- */

  /* An error whose message is written for the person at the keyboard. */
  function plain(message, extra) {
    var e = new Error(message);
    e.plain = true;
    Object.assign(e, extra || {});
    return e;
  }
  function uniq(list) { return Array.from(new Set(list)); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }
  function sameBytes(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function splitList(key, text) {
    return uniq(String(text || "").split(key === "topics" ? /\s*,\s*/ : /\s*;\s*/).map(function (s) { return s.trim(); }).filter(Boolean));
  }
  function extOf(name) { var m = /\.[A-Za-z0-9]{1,5}$/.exec(name); return m ? m[0] : ""; }

  /* ---------- zip ---------- */
  var CRC = new Uint32Array(256).map(function (_, n) {
    for (var k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(u8) {
    var c = 0xffffffff;
    for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  async function pump(u8, stream) {
    return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
  }

  /* Returns { list: [entry], get(name) }. Entries keep their packed bytes, so parts we do not edit go back unchanged. */
  function readZip(u8) {
    var bad = function () { return plain("One of the Excel files in " + START + " could not be read. It may be damaged or locked with a password."); };
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), end = -1;
    for (var i = u8.length - 22; i >= 0 && i > u8.length - 65600; i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw bad();
    var count = dv.getUint16(end + 10, true), p = dv.getUint32(end + 16, true), list = [], td = new TextDecoder();
    if (count === 0xffff || p === 0xffffffff) throw bad();
    for (var k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw bad();
      var nl = dv.getUint16(p + 28, true), at = dv.getUint32(p + 42, true), size = dv.getUint32(p + 20, true);
      var from = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true);
      var e = {
        rawName: u8.slice(p + 46, p + 46 + nl), flags: dv.getUint16(p + 8, true), method: dv.getUint16(p + 10, true),
        time: dv.getUint32(p + 12, true), crc: dv.getUint32(p + 16, true), size: dv.getUint32(p + 24, true),
        packed: u8.subarray(from, from + size), attrs: dv.getUint32(p + 38, true), made: dv.getUint16(p + 4, true)
      };
      if (e.flags & 1 || (e.method !== 0 && e.method !== 8) || e.packed.length !== size) throw bad();
      e.name = td.decode(e.rawName);
      list.push(e);
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    return { list: list, get: function (n) { return list.filter(function (x) { return x.name === n; })[0]; } };
  }
  async function unpack(e) {
    var out = e.method ? await pump(e.packed, new DecompressionStream("deflate-raw")) : e.packed;
    if (out.length !== e.size || crc32(out) !== e.crc) throw plain("One of the Excel files is damaged, so nothing was changed.");
    return out;
  }
  async function textOf(zip, name) {
    var e = zip.get(name);
    return e ? new TextDecoder().decode(await unpack(e)) : null;
  }
  /* edits: { partName: newText } */
  async function writeZip(zip, edits) {
    var parts = [], dir = [], at = 0, now = new Date();
    var dos = (((now.getFullYear() - 1980) << 25) | ((now.getMonth() + 1) << 21) | (now.getDate() << 16) | (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) >>> 0;
    for (var i = 0; i < zip.list.length; i++) {
      var o = zip.list[i], e = Object.assign({}, o);
      if (Object.prototype.hasOwnProperty.call(edits, o.name)) {
        var body = new TextEncoder().encode(edits[o.name]);
        e.crc = crc32(body); e.size = body.length; e.method = 8; e.time = dos;
        e.packed = await pump(body, new CompressionStream("deflate-raw"));
      }
      e.flags &= ~8; /* sizes go in the header, so no trailing descriptor */
      var h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, e.made, true);
      [[h, 4], [c, 6]].forEach(function (x) {
        var v = x[0], b = x[1];
        v.setUint16(b, 20, true); v.setUint16(b + 2, e.flags, true); v.setUint16(b + 4, e.method, true); v.setUint32(b + 6, e.time, true);
        v.setUint32(b + 10, e.crc, true); v.setUint32(b + 14, e.packed.length, true); v.setUint32(b + 18, e.size, true); v.setUint16(b + 22, e.rawName.length, true);
      });
      c.setUint32(38, e.attrs, true); c.setUint32(42, at, true);
      parts.push(new Uint8Array(h.buffer), e.rawName, e.packed);
      dir.push(new Uint8Array(c.buffer), e.rawName);
      at += 30 + e.rawName.length + e.packed.length;
    }
    var dirSize = dir.reduce(function (n, x) { return n + x.length; }, 0), z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, zip.list.length, true); z.setUint16(10, zip.list.length, true);
    z.setUint32(12, dirSize, true); z.setUint32(16, at, true);
    return new Uint8Array(await new Blob(parts.concat(dir, [new Uint8Array(z.buffer)])).arrayBuffer());
  }

  /* ---------- workbook XML ---------- */
  function unesc(s) {
    if (s.indexOf("&") < 0) return s;
    return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, function (m, c) {
      if (c[0] === "#") return String.fromCodePoint(c[1].toLowerCase() === "x" ? parseInt(c.slice(2), 16) : +c.slice(1));
      return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[c] || m;
    });
  }
  function clean(s) { /* characters XML does not allow, including half of a surrogate pair */
    return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, "$1");
  }
  function esc(s) {
    return clean(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r/g, "&#13;");
  }
  function attr(tag, name) {
    var m = new RegExp("\\s" + name + "=(?:\"([^\"]*)\"|'([^']*)')").exec(tag);
    return m ? unesc(m[1] != null ? m[1] : m[2]) : null;
  }
  function setAttr(tag, name, value) {
    return tag.replace(new RegExp("(\\s" + name + "=)(?:\"[^\"]*\"|'[^']*')"), function (m, a) { return a + '"' + esc(value) + '"'; });
  }
  function colNum(ref) {
    var n = 0;
    for (var i = 0; i < ref.length; i++) { var c = ref.charCodeAt(i) - 64; if (c < 1 || c > 26) break; n = n * 26 + c; }
    return n;
  }
  function colName(n) { var s = ""; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }
  function tText(xml) {
    var out = "", re = /<t(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/t>)/g, m;
    xml = xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "");
    while ((m = re.exec(xml))) out += unesc(m[1] || "");
    return out;
  }
  /* The cells of one row: [{ c: column number, s: start, e: end, tag, v }], offsets inside rowXml. */
  function cellsOf(rowXml, shared) {
    var re = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g, m, out = [], last = 0;
    while ((m = re.exec(rowXml))) {
      var tag = m[1] || "", ref = attr(tag, "r"), t = attr(tag, "t"), v = null, x;
      last = ref ? colNum(ref) : last + 1;
      if (m[2]) {
        if (t === "inlineStr") v = tText(m[2]);
        else if ((x = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(m[2]))) {
          v = unesc(x[1]);
          if (t === "s") v = shared[+v];
          else if (!t || t === "n") v = Number(v);
        }
      }
      if (v === "" || v === undefined) v = null;
      out.push({ c: last, s: m.index, e: re.lastIndex, tag: tag, v: v });
    }
    return out;
  }
  function parseSheet(xml, shared) {
    var open = /<sheetData(?:\s[^>]*)?(\/)?>/.exec(xml);
    if (!open) throw plain("One of the Excel files has a sheet this page cannot read, so nothing was changed.");
    var from = open.index + open[0].length, to = open[1] ? from : xml.indexOf("</sheetData>", from), rows = [], last = 0, m;
    var re = /<row(\s[^>]*?)?(?:\/>|>[\s\S]*?<\/row>)/g;
    re.lastIndex = from;
    while ((m = re.exec(xml)) && m.index < to) {
      last = Number(attr(m[1] || "", "r")) || last + 1;
      rows.push({ r: last, s: m.index, e: re.lastIndex, cells: cellsOf(m[0], shared) });
    }
    return { xml: xml, head: open, from: from, to: to, rows: rows };
  }
  function valuesOf(row) { var o = {}; row.cells.forEach(function (c) { if (c.v != null) o[c.c] = c.v; }); return o; }

  function cellXml(col, r, value, style) {
    var a = ' r="' + colName(col) + r + '"' + (style ? ' s="' + style + '"' : "");
    if (typeof value === "number") return "<c" + a + "><v>" + value + "</v></c>";
    value = clean(value == null ? "" : value);
    if (!value) return "<c" + a + "/>";
    if (/^[=+@]/.test(value)) value = " " + value; /* never let Excel take it for a formula */
    return "<c" + a + ' t="inlineStr"><is><t' + (/^\s|\s$|\s\s|\n/.test(value) ? ' xml:space="preserve"' : "") + ">" + esc(value) + "</t></is></c>";
  }
  function setCell(rowXml, r, col, value) {
    var cells = cellsOf(rowXml, []), i, c;
    for (i = 0; i < cells.length; i++) {
      c = cells[i];
      if (c.c === col) return rowXml.slice(0, c.s) + cellXml(col, r, value, attr(c.tag, "s")) + rowXml.slice(c.e);
      if (c.c > col) return rowXml.slice(0, c.s) + cellXml(col, r, value) + rowXml.slice(c.s);
    }
    if (/\/>$/.test(rowXml) && !cells.length) return rowXml.replace(/\s*\/>$/, ">" + cellXml(col, r, value) + "</row>");
    return rowXml.replace(/<\/row>$/, function () { return cellXml(col, r, value) + "</row>"; });
  }
  function joinPath(base, target) {
    if (target[0] === "/") return target.slice(1);
    var out = base.split("/").slice(0, -1);
    target.split("/").forEach(function (p) { if (p === "..") out.pop(); else if (p !== ".") out.push(p); });
    return out.join("/");
  }
  function relsPath(part) { return part.replace(/([^/]*)$/, "_rels/$1.rels"); }
  function relList(xml) {
    return (String(xml || "").match(/<Relationship\s[^>]*>/g) || []).map(function (t) { return { id: attr(t, "Id"), type: attr(t, "Type") || "", target: attr(t, "Target") || "", tag: t }; });
  }

  async function openBook(bytes) {
    var zip = readZip(bytes), top = relList(await textOf(zip, "_rels/.rels")).filter(function (r) { return /\/officeDocument$/.test(r.type); })[0];
    var main = top ? joinPath("", top.target) : "xl/workbook.xml", xml = await textOf(zip, main), rels = relList(await textOf(zip, relsPath(main)));
    if (!xml) throw plain("One of the Excel files in " + START + " is not a normal Excel workbook.");
    var byId = {}, shared = [], ss = null;
    rels.forEach(function (r) { byId[r.id] = joinPath(main, r.target); if (/\/sharedStrings$/.test(r.type)) ss = byId[r.id]; });
    if (ss) shared = ((await textOf(zip, ss)) || "").match(/<si(?:\s[^>]*)?(?:\/>|>[\s\S]*?<\/si>)/g) || [];
    var pr = /<workbookPr\s[^>]*>/.exec(xml);
    return {
      zip: zip, main: main, xml: xml, shared: shared.map(tText), base1904: !!pr && /^(1|true)$/.test(attr(pr[0], "date1904") || ""),
      sheets: (xml.match(/<sheet\s[^>]*>/g) || []).map(function (t) { return { name: attr(t, "name"), part: byId[attr(t, "\\w+:id")] }; })
    };
  }
  async function loadSheet(book, name) {
    var s = book.sheets.filter(function (x) { return x.name === name; })[0], xml = s && s.part && (await textOf(book.zip, s.part));
    if (!xml) return null;
    var sh = parseSheet(xml, book.shared);
    sh.part = s.part; sh.name = name; sh.cols = {};
    if (sh.rows[0]) sh.rows[0].cells.forEach(function (c) { if (typeof c.v === "string" && !(c.v.trim() in sh.cols)) sh.cols[c.v.trim()] = c.c; });
    return sh;
  }
  function needCols(sheet, names, file) {
    var missing = names.filter(function (n) { return !sheet.cols[n]; });
    if (missing.length) throw plain("In " + file + ", the sheet “" + sheet.name + "” is missing the column “" + missing[0] + "”. Please put that heading back in the first row and try again.");
  }

  /* Excel turns a typed 1939 into a number and 1939-08-02 into a day count; bring both back to our text form. */
  function dateText(v, base1904) {
    if (typeof v !== "number") return v == null ? "" : String(v).trim();
    if (v >= 1500 && v <= 2100 && v % 1 === 0) return String(v);
    return new Date(Math.round((v + (base1904 ? 1462 : 0) - 25569) * 864e5)).toISOString().slice(0, 10);
  }
  function cellText(v) { v = v == null ? "" : String(v); return /^ [=+@]/.test(v) ? v.slice(1) : v; }

  function rowFrom(v, cols, base1904, r) {
    var g = function (h) { return cellText(v[cols[h]]); };
    return {
      r: r, n: Number(v[cols["File number"]]), name: g("File (click to open)"), folder: g("Folder"), type: g("Type"), orig: g("Original name"),
      date: dateText(v[cols.Date], base1904), how: g(FIELDS.how), desc: g(FIELDS.desc), check: g(FIELDS.check),
      people: splitList("people", g("People")), places: splitList("places", g("Places")), topics: splitList("topics", g("Topics"))
    };
  }
  async function readCatalog(bytes) {
    var book = await openBook(bytes), sheet = await loadSheet(book, "All files");
    if (!sheet) throw plain("The catalog has no sheet called “All files”, so this page cannot use it.");
    needCols(sheet, ["File (click to open)", "Folder", "Type", "Original name", "File number"].concat(Object.keys(FIELDS).map(function (k) { return FIELDS[k]; })), CATALOG);
    var rows = [];
    sheet.rows.slice(1).forEach(function (row) {
      var v = valuesOf(row);
      if (v[sheet.cols["File (click to open)"]] != null) rows.push(rowFrom(v, sheet.cols, book.base1904, row.r));
    });
    return { book: book, sheet: sheet, rows: rows };
  }
  function textFor(row, key) { return JOIN[key] ? row[key].join(JOIN[key]) : row[key]; }

  /* Same rows the catalog was first made with: count high to low, then name, with the six busiest folders. */
  function indexRows(rows, key) {
    var by = new Map();
    rows.forEach(function (o) {
      o[key].forEach(function (x) {
        if (!by.has(x)) by.set(x, { n: 0, f: new Map() });
        var e = by.get(x);
        e.n++; e.f.set(o.folder, (e.f.get(o.folder) || 0) + 1);
      });
    });
    return Array.from(by).sort(function (a, b) {
      var x = a[0].toLowerCase(), y = b[0].toLowerCase();
      return b[1].n - a[1].n || (x < y ? -1 : x > y ? 1 : 0);
    }).map(function (e) {
      var f = Array.from(e[1].f).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
      return [e[0], e[1].n, f.map(function (x) { return x[0] + " (" + x[1] + ")"; }).join("; ")];
    });
  }

  /* Point a sheet's size, filter and the workbook's hidden filter name at its new last row. */
  function setLastRow(xml, edits, book, sheet, lastRow, dropFilter) {
    var fix = function (ref) { return ref.replace(/^(\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?)\d+$/, "$1" + lastRow); };
    xml = xml.replace(/<dimension\s[^>]*>/, function (t) {
      var r = attr(t, "ref") || "A1";
      if (r.indexOf(":") < 0) r = "A1:" + colName(Math.max.apply(null, Object.keys(sheet.cols).map(function (k) { return sheet.cols[k]; }))) + "1";
      return setAttr(t, "ref", fix(r));
    });
    xml = xml.replace(/<autoFilter\s[^>]*?(\/>|>[\s\S]*?<\/autoFilter>)/, function (t) {
      t = setAttr(t, "ref", fix(attr(t, "ref") || ""));
      return dropFilter ? t.replace(/^(<autoFilter\s[^>]*?)\/?>[\s\S]*$/, "$1/>") : t;
    });
    var i = book.sheets.map(function (s) { return s.name; }).indexOf(sheet.name);
    edits[book.main] = (edits[book.main] || book.xml).replace(/<definedName\s[^>]*>[^<]*<\/definedName>/g, function (t) {
      if (attr(t, "name") !== "_xlnm._FilterDatabase" || attr(t, "localSheetId") !== String(i)) return t;
      return t.replace(/(\$[A-Z]+\$\d+:\$[A-Z]+\$)\d+(<\/definedName>)$/, "$1" + lastRow + "$2");
    });
    return xml;
  }

  function urlPart(s) { return encodeURIComponent(s).replace(/[!'()*]/g, function (c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase(); }); }

  async function setLink(cat, edits, xml, row, newName) {
    var cell = colName(cat.sheet.cols["File (click to open)"]) + row.r, found = null;
    (xml.slice(cat.sheetEnd || 0).match(/<hyperlink\s[^>]*>/g) || []).forEach(function (t) { if (attr(t, "ref") === cell) found = t; });
    if (!found) return xml;
    var id = attr(found, "\\w+:id"), part = relsPath(cat.sheet.part), rels = await textOf(cat.book.zip, part);
    var rel = relList(rels).filter(function (r) { return r.id === id; })[0];
    if (!rel) return xml;
    var last = /[^/\\]*$/.exec(rel.target)[0], plainLast = last;
    try { plainLast = decodeURIComponent(last); } catch (e) { /* already plain */ }
    var target = plainLast === row.name ? rel.target.slice(0, rel.target.length - last.length) + urlPart(newName)
      : "../" + row.folder.split(" > ").concat(newName).map(urlPart).join("/");
    var uses = xml.split('"' + id + '"').length - 1, tag = found;
    if (uses > 1) { /* one link entry shared by several rows: give this row its own */
      var fresh = "rId" + (1 + Math.max.apply(null, relList(rels).map(function (r) { return +(/\d+$/.exec(r.id) || [0])[0]; })));
      edits[part] = rels.replace("</Relationships>", function () { return setAttr(setAttr(rel.tag, "Id", fresh), "Target", target) + "</Relationships>"; });
      tag = tag.replace(/(\s\w+:id=)(?:"[^"]*"|'[^']*')/, '$1"' + fresh + '"');
    } else edits[part] = rels.replace(rel.tag, function () { return setAttr(rel.tag, "Target", target); });
    if (attr(tag, "display") === row.name) tag = setAttr(tag, "display", newName);
    return tag === found ? xml : xml.replace(found, function () { return tag; });
  }

  /* New catalog bytes with one row changed. set: { field: cell text } */
  async function buildCatalog(cat, row, newName, set) {
    var edits = {}, sheet = cat.sheet, xml = sheet.xml, raw = sheet.rows.filter(function (x) { return x.r === row.r; })[0];
    var rowXml = xml.slice(raw.s, raw.e);
    if (newName !== row.name) rowXml = setCell(rowXml, row.r, sheet.cols["File (click to open)"], newName);
    Object.keys(set).forEach(function (k) { rowXml = setCell(rowXml, row.r, sheet.cols[FIELDS[k]], set[k]); });
    xml = xml.slice(0, raw.s) + rowXml + xml.slice(raw.e);
    cat.sheetEnd = xml.indexOf("</sheetData>");
    if (newName !== row.name) xml = await setLink(cat, edits, xml, row, newName);
    edits[sheet.part] = xml;

    var want = cat.rows.map(function (o) {
      if (o !== row) return o;
      var c = Object.assign({}, o, { name: newName });
      Object.keys(set).forEach(function (k) { c[k] = JOIN[k] ? splitList(k, set[k]) : clean(set[k]); });
      return c;
    });
    var wantIndex = {};
    for (var i = 0; i < INDEXES.length; i++) {
      var ix = await loadSheet(cat.book, INDEXES[i][0]), list = indexRows(want, INDEXES[i][1]);
      wantIndex[INDEXES[i][0]] = list;
      if (!ix) throw plain("The catalog has no sheet called “" + INDEXES[i][0] + "”, so this page cannot keep it up to date.");
      var old = ix.rows.slice(1).map(valuesOf).filter(function (v) { return v[1] != null; });
      if (old.length === list.length && list.every(function (l, j) { return cellText(old[j][1]) === l[0] && old[j][2] === l[1] && cellText(old[j][3]) === l[2]; })) continue;
      var style = {}, body = "";
      if (ix.rows[1]) ix.rows[1].cells.forEach(function (c) { style[c.c] = attr(c.tag, "s"); });
      list.forEach(function (l, j) {
        body += '<row r="' + (j + 2) + '">' + l.map(function (v, c) { return cellXml(c + 1, j + 2, v, style[c + 1]); }).join("") + "</row>";
      });
      var cut = ix.rows[0].e;
      edits[ix.part] = setLastRow(ix.xml.slice(0, cut) + body + ix.xml.slice(ix.to), edits, cat.book, ix, list.length + 1, true);
    }

    var bytes = await writeZip(cat.book.zip, edits);
    await wellFormed(bytes, edits);
    var back = await readCatalog(bytes), broken = function () { return plain("The new catalog did not pass its check, so nothing was changed."); };
    var strip = function (o) { return JSON.stringify(Object.assign({}, o, { r: 0 })); };
    if (back.rows.length !== want.length || back.sheet.rows.length !== sheet.rows.length) throw broken();
    for (i = 0; i < want.length; i++) if (strip(back.rows[i]) !== strip(want[i])) throw broken();
    for (i = 0; i < INDEXES.length; i++) {
      var got = (await loadSheet(back.book, INDEXES[i][0])).rows.slice(1).map(valuesOf).filter(function (v) { return v[1] != null; });
      if (JSON.stringify(got.map(function (v) { return [cellText(v[1]), v[2], cellText(v[3])]; })) !== JSON.stringify(wantIndex[INDEXES[i][0]])) throw broken();
    }
    return bytes;
  }

  async function readLog(bytes) {
    var book = await openBook(bytes), sheet = await loadSheet(book, LOG_SHEET);
    if (!sheet) throw plain("The file " + LOG + " has no sheet called “" + LOG_SHEET + "”. Every change must be written down there, so nothing was saved.", { noLog: true });
    needCols(sheet, LOG_HEAD, LOG);
    return { book: book, sheet: sheet };
  }
  async function buildLog(log, values) {
    var sheet = log.sheet, xml = sheet.xml, edits = {}, last = 1, at, count = function (s) { return s.rows.filter(function (x) { return Object.keys(valuesOf(x)).length; }).length; };
    sheet.rows.forEach(function (x) { if (Object.keys(valuesOf(x)).length) last = Math.max(last, x.r); });
    var r = last + 1, body = '<row r="' + r + '">' + LOG_HEAD.map(function (h, i) { return [sheet.cols[h], values[i]]; }).sort(function (a, b) { return a[0] - b[0]; })
      .map(function (p) { return cellXml(p[0], r, p[1]); }).join("") + "</row>";
    var same = sheet.rows.filter(function (x) { return x.r === r; })[0], next = sheet.rows.filter(function (x) { return x.r > r; })[0];
    at = same ? same.s : next ? next.s : sheet.to;
    xml = setLastRow(xml.slice(0, at) + body + xml.slice(same ? same.e : at), edits, log.book, sheet, r, false);
    edits[sheet.part] = xml;
    var bytes = await writeZip(log.book.zip, edits);
    await wellFormed(bytes, edits);
    var back = (await readLog(bytes)).sheet, got = back.rows.filter(function (x) { return x.r === r; }).map(valuesOf)[0] || {};
    if (count(back) !== count(sheet) + 1 || !LOG_HEAD.every(function (h, i) { return cellText(got[back.cols[h]]) === clean(values[i]); })) throw plain("The new change log did not pass its check, so nothing was changed.");
    return bytes;
  }
  async function wellFormed(bytes, edits) {
    var zip = readZip(bytes);
    for (var i = 0; i < zip.list.length; i++) {
      var body = await unpack(zip.list[i]);
      if (!(zip.list[i].name in edits)) continue;
      if (new DOMParser().parseFromString(new TextDecoder().decode(body), "application/xml").getElementsByTagName("parsererror").length) throw plain("The new workbook did not pass its check, so nothing was changed.");
    }
  }

  /* ---------- names ---------- */
  var DATE = /^(\d{4}(-\d\d){0,2}|\d{4}[cs]|\d{4}(to|or)\d{4}|undated)$/;
  var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  /* "Aug 2, 1939", "about 1939", "1930's" -> the archive's form; "" for undated; null if we cannot tell. */
  function readDate(text) {
    var s = text.trim().toLowerCase().replace(/\s+/g, " "), m, iso;
    if (!s || /^(undated|unknown|not known|no date)$/.test(s)) return "";
    iso = function (y, mo, d) {
      var t = new Date(Date.UTC(y, mo - 1, d || 1));
      return t.getUTCMonth() === mo - 1 && +mo ? y + "-" + pad(+mo) + (d ? "-" + pad(+d) : "") : null;
    };
    if (/^\d{4}$/.test(s)) return s;
    if ((m = /^(?:about|around|abt\.?|ca\.?|circa|c\.?) ?(\d{4})$/.exec(s)) || (m = /^(\d{4}) ?(?:c\.?|\?)$/.exec(s))) return m[1] + "c";
    if ((m = /^(?:the )?(\d{3})0 ?['’]?s$/.exec(s))) return m[1] + "0s";
    if ((m = /^(\d{4}) ?(to|or|-|–) ?(\d{4})$/.exec(s))) return +m[3] > +m[1] ? m[1] + (m[2] === "or" ? "or" : "to") + m[3] : null;
    if ((m = /^(\d{4})-(\d\d?)(?:-(\d\d?))?$/.exec(s))) return iso(m[1], m[2], m[3]);
    if ((m = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(s))) return iso(m[3], m[1], m[2]);
    var mon = function (w) { return MONTHS.indexOf(w.slice(0, 3)) + 1; };
    if ((m = /^([a-z]{3,9})\.? (?:(\d\d?)(?:st|nd|rd|th)?,? )?(\d{4})$/.exec(s)) && mon(m[1])) return iso(m[3], mon(m[1]), m[2]);
    if ((m = /^(\d\d?)(?:st|nd|rd|th)? ([a-z]{3,9})\.?,? (\d{4})$/.exec(s)) && mon(m[2])) return iso(m[3], mon(m[2]), m[1]);
    return null;
  }
  function sayDate(d) {
    var m = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?$/.exec(d), L = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    if (!d) return "no date";
    if (m) return m[2] ? L[m[2] - 1] + " " + (m[3] ? +m[3] + ", " : "") + m[1] : "the year " + d;
    if (/c$/.test(d)) return "about " + d.slice(0, 4);
    if (/s$/.test(d)) return "the " + d;
    return d.replace(/(to|or)/, " $1 ");
  }

  function ascii(s) {
    return s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
      .replace(/[øØ]/g, "o").replace(/[łŁ]/g, "l").replace(/[æÆ]/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function slug(s) { return ascii(s).toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  /* A name typed by hand, made safe for Windows and Mac. */
  function safeBase(s) {
    return ascii(s).replace(/['’"“”]/g, "").replace(/&/g, "-and-").replace(/[^A-Za-z0-9_.-]+/g, "-")
      .replace(/-*_-*/g, "_").replace(/-{2,}/g, "-").replace(/_{2,}/g, "_").replace(/\.{2,}/g, ".").replace(/^[-_.]+|[-_.]+$/g, "");
  }
  function nameProblem(base, ext, folder) {
    if (!base) return "Please type a name.";
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base.split(".")[0])) return "Windows does not allow that name. Please add a word to it.";
    if ((base + ext).length > MAX_NAME) return "That name is too long. Please make it shorter, by about " + ((base + ext).length - MAX_NAME) + " letters.";
    if ((folder + "/" + base + ext).length > MAX_PATH) return "That name is too long for this folder. Please make it shorter.";
    return "";
  }

  function bornIn(tag) { var m = /\((?:born |b\. ?)?(\d{4})/.exec(tag); return m ? m[1] : ""; }
  /* The archive writes people in file names as FirstLastYear. Learn each person's from the names already there. */
  function learnLabels(rows) {
    var seen = {}, best = {}, folders = [], lasts = {}, common = "";
    rows.forEach(function (o) {
      var words = o.name.match(/[A-Z][a-z]+[A-Z][A-Za-z]*?\d{4}/g) || [];
      o.people.forEach(function (p) {
        var y = bornIn(p);
        if (y) words.forEach(function (w) { if (w.slice(-4) === y && p.indexOf(/^[A-Z][a-z]+/.exec(w)[0]) >= 0) { var s = (seen[p] = seen[p] || {}); s[w] = (s[w] || 0) + 1; } });
      });
      var m = /^02_People > ([A-Za-z]+)_([A-Za-z]+)(?:-([A-Za-z-]+))?_(\d{4})(?: >|$)/.exec(o.folder);
      if (m && !lasts[m[0]]) { lasts[m[0]] = 1; folders.push(m); }
    });
    Object.keys(seen).forEach(function (p) { best[p] = Object.keys(seen[p]).sort(function (a, b) { return seen[p][b] - seen[p][a]; })[0]; });
    var tally = {};
    folders.forEach(function (m) { tally[m[1]] = (tally[m[1]] || 0) + 1; if (!common || tally[m[1]] > tally[common]) common = m[1]; });
    return { known: best, folders: folders, common: common };
  }
  function labelFor(tag, L) {
    if (L.known[tag]) return L.known[tag];
    var y = bornIn(tag), f = y && L.folders.filter(function (m) { return m[4] === y && tag.indexOf(m[2]) >= 0 && tag.indexOf(m[1]) >= 0; })[0];
    if (f) return f[2] + ((f[3] || "").split("-").indexOf(L.common) >= 0 ? L.common : f[1]) + y;
    var s = tag.replace(/\([^)]*\)/g, " ").replace(/["“][^"“”]*["”]/g, " "), suf = /\b(Sr|Jr|II|III)\b/.exec(s);
    s = ascii(s.replace(/\b(Sr|Jr|II|III)\b\.?/, " ").replace(/,.*$/, " ").replace(/^\s*(Dr|Mr|Mrs|Miss|Ms|Capt|Captain|Rev|Fr|Prof)\b\.?\s+/i, ""));
    var w = s.split(/\s+/).map(function (x) { return x.replace(/[^A-Za-z]/g, ""); }).filter(Boolean), full = w.filter(function (x) { return x.length > 1; });
    if (full.length) w = full;
    if (w.length > 2) w = [w[0]].concat(w.slice(1, -1).filter(function (x) { return /^(van|von|der|den|de|la|le|di|st)$/i.test(x); }), w[w.length - 1]);
    return w.map(function (x) { return x[0].toUpperCase() + x.slice(1); }).join("") + (suf ? suf[1] : "") + y;
  }

  function parseName(name, labels) {
    var base = name.slice(0, name.length - extOf(name).length), parts = base.split("_"), o = { album: "", date: "", ai: [], people: [], mixed: false, other: [], code: [] }, i = 0;
    if (/^[A-Za-z]+Album-\d+[a-z]?$/.test(parts[0])) o.album = parts[i++];
    if (parts[i] && DATE.test(parts[i])) o.date = parts[i++];
    for (; i < parts.length; i++) {
      var p = parts[i], hit = labels.some(function (l) { return l && p.indexOf(l) >= 0; });
      if (/^AI-(bw|color)\d*$/.test(p)) o.ai.push(p);
      else if (/^(IMG|DSC|DSCN|DSCF|MVC|PXL|VID)$/i.test(p) && /^\d/.test(parts[i + 1] || "")) o.code.push(p + "_" + parts[++i]);
      else if (hit) {
        var rest = p;
        labels.forEach(function (l) { if (l) rest = rest.split(l).join(""); });
        if (!/^(-|and\b|\d{1,2}\b|[A-Z][a-z]+\b)*$/.test(rest)) o.mixed = true;
        o.people.push(p);
      } else if (/^(P[A-Z]?\d{5,}|[A-Za-z]{2,5}\d{3,}[A-Za-z]?|\d+[A-Za-z]?)$/.test(p)) o.code.push(p);
      else o.other.push(p);
    }
    return o;
  }
  /* form: { date, people, desc } in archive form. Changes only the parts of the name whose details changed. */
  function suggestBase(row, form, L) {
    var ext = extOf(row.name), base = row.name.slice(0, row.name.length - ext.length);
    var labels = uniq(Object.keys(L.known).map(function (k) { return L.known[k]; }).concat(row.people.map(function (p) { return labelFor(p, L); })));
    labels.sort(function (a, b) { return b.length - a.length; });
    var p = parseName(row.name, labels);
    var dDate = form.date !== row.date || !!(form.date && p.date && !p.album && form.date !== p.date), dPeople = form.people.join(";") !== row.people.join(";"), dDesc = form.desc !== row.desc, date = form.date || "undated";
    if (!dDate && !dPeople && !dDesc && (p.date || p.album)) return base;
    if (dDate && !dPeople && !dDesc && !p.album && p.date) return date + base.slice(p.date.length);
    var who = p.people;
    if (dPeople) {
      who = uniq(form.people.map(function (x) { return labelFor(x, L); }).filter(Boolean));
      var said = form.people.join(" ").split(/[^A-Za-z]+/); /* a part that is only one of these people's names would say it twice */
      p.other = p.other.filter(function (x) { return said.indexOf(x) < 0; });
      who = who.length ? [who.slice(0, 3).join("-") + (who.length > 3 ? "-and-others" : "")] : [];
    }
    var what = dDesc || !p.other.length ? (p.mixed && !dPeople && !dDesc ? "" : slug(form.desc)) : p.other.join("_");
    var head = p.album ? [p.album].concat(p.date ? [dDate ? date : p.date] : []) : [dDate || !p.date ? date : p.date];
    var room = MAX_NAME - 20 - ext.length - head.concat(p.ai, who, p.code).join("_").length;
    while (what.length > room && /[-_]/.test(what)) what = what.replace(/[-_][^-_]*$/, "");
    what = what.replace(/-(a|an|and|at|by|in|of|on|the|to|with)$/, "");
    if (!what && !who.length && !p.code.length) what = "photo";
    return safeBase(head.concat(p.ai, who, what || [], p.code).join("_"));
  }
  /* taken: Set of lower-case names in the folder, without this photo's own name */
  function freeName(base, ext, taken) {
    var name = base + ext, i = 2;
    while (taken.has(name.toLowerCase())) name = base + "_" + pad(i++) + ext;
    return name;
  }

  /* ---------- remembering the folder ---------- */
  function idb(mode, fn) {
    return new Promise(function (ok, no) {
      var q = indexedDB.open("fh-name-photos", 1);
      q.onupgradeneeded = function () { q.result.createObjectStore("kv"); };
      q.onerror = function () { no(q.error); };
      q.onsuccess = function () {
        var db = q.result, tx = db.transaction("kv", mode), r = fn(tx.objectStore("kv"));
        tx.oncomplete = function () { db.close(); ok(r.result); };
        tx.onerror = tx.onabort = function () { db.close(); no(tx.error); };
      };
    });
  }
  function recall(k) { return idb("readonly", function (s) { return s.get(k); }).catch(function () { return null; }); }
  function remember(k, v) { return idb("readwrite", function (s) { return v == null ? s.delete(k) : s.put(v, k); }); }

  /* ---------- files ---------- */
  async function fileIn(dir, name) {
    try { return await dir.getFileHandle(name); }
    catch (e) { if (e.name === "NotFoundError" || e.name === "TypeError" || e.name === "TypeMismatchError") return null; throw e; }
  }
  async function folderAt(root, folder) {
    var d = root, parts = folder.split(" > ");
    for (var i = 0; i < parts.length; i++) d = await d.getDirectoryHandle(parts[i]);
    return d;
  }
  async function namesIn(dir) { var s = new Set(); for await (var k of dir.keys()) s.add(k); return s; }
  async function bytesOf(handle) { return new Uint8Array(await (await handle.getFile()).arrayBuffer()); }
  async function sha(handle) {
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await (await handle.getFile()).arrayBuffer()))).join();
  }
  async function writeBytes(handle, data) {
    var w = await handle.createWritable();
    try { await w.write(data); await w.close(); }
    catch (e) { try { await w.abort(); } catch (x) { /* already closed */ } throw e; }
  }
  /* Write a workbook and read it back. If that fails, the old bytes are put back before the error goes on. */
  async function writeBook(handle, data, old) {
    var err = null;
    try {
      await writeBytes(handle, data);
      if (sameBytes(await bytesOf(handle), data)) return;
      err = new Error("read-back differs");
    } catch (e) { err = e; }
    try { if (!sameBytes(await bytesOf(handle), old)) { await writeBytes(handle, old); err.unsure = !sameBytes(await bytesOf(handle), old); } }
    catch (e) { err.unsure = true; }
    throw err;
  }

  /* Rename inside one folder. Never replaces a file that is already there. onCopy is told before a copy is made. */
  async function renameFile(dir, from, to, onCopy) {
    var names = await namesIn(dir), h = await fileIn(dir, from);
    if (!h) throw plain("We cannot find this photo in its folder, so it was not renamed.");
    if (from.toLowerCase() === to.toLowerCase()) { /* only capitals differ: many drives see one name, so go by way of a third */
      var mid = freeName(to.slice(0, to.length - extOf(to).length) + "_renaming", extOf(to), new Set(Array.from(names, function (n) { return n.toLowerCase(); })));
      await renameFile(dir, from, mid, onCopy);
      try { await renameFile(dir, mid, to, onCopy); } catch (e) { await renameFile(dir, mid, from, onCopy); throw e; }
      return;
    }
    if (Array.from(names).some(function (n) { return n.toLowerCase() === to.toLowerCase(); }) || (await fileIn(dir, to))) throw plain("There is already a file with that name in this folder, so nothing was renamed.", { clash: true });
    var size = (await h.getFile()).size;
    if (typeof h.move === "function") {
      try { await h.move(to); } catch (e) { /* not offered for this drive; checked just below */ }
      var a = await fileIn(dir, from), b = await fileIn(dir, to);
      if (b && !a && (await b.getFile()).size === size) return;
      if (b || !a) throw new Error("rename left the folder in an unexpected state");
      h = a;
    }
    await onCopy();
    var made = await dir.getFileHandle(to, { create: true });
    try {
      await writeBytes(made, await h.getFile());
      if ((await sha(h)) !== (await sha(made))) throw new Error("copy differs");
      await dir.removeEntry(from);
    } catch (e) { if (await fileIn(dir, from)) await dir.removeEntry(to); throw e; } /* the first file is whole, so only our copy goes */
  }

  /* Excel and LibreOffice leave a small marker file next to a workbook they have open. */
  async function openElsewhere(dir) {
    for (var f of [CATALOG, LOG]) if ((await fileIn(dir, "~$" + f)) || (await fileIn(dir, "~$" + f.slice(2))) || (await fileIn(dir, ".~lock." + f + "#"))) return f;
    return null;
  }

  var backedUp = null; /* the folder handle this session has already backed up */
  async function backUp(root, start, catBytes, logBytes) {
    if (backedUp === root) return;
    var dir = await start.getDirectoryHandle(BACKUPS, { create: true }), when = stamp().replace(" ", "_").replace(/:/g, "");
    for (var x of [[CATALOG, catBytes], [LOG, logBytes]]) {
      var name = freeName(x[0].replace(".xlsx", "_" + when), ".xlsx", new Set(Array.from(await namesIn(dir), function (n) { return n.toLowerCase(); })));
      var h = await dir.getFileHandle(name, { create: true });
      await writeBytes(h, x[1]);
      if (!sameBytes(await bytesOf(h), x[1])) throw plain("We could not make a safety copy of the catalog, so nothing was changed. Is the drive full?");
    }
    backedUp = root;
  }

  /* One save. job: { n, name, newName, set: { field: { from, to } }, undo, force }.
     Everything that can be checked is checked before the first change; after that, any failure is walked back. */
  async function commit(root, job) {
    var start = await root.getDirectoryHandle(START), hCat = await start.getFileHandle(CATALOG), hLog = await start.getFileHandle(LOG);
    var busy = !job.force && (await openElsewhere(start));
    if (busy) throw plain("It looks as if " + busy + " is open in Excel. Please close it and try again. Nothing was changed.", { excel: true });
    var fCat = await hCat.getFile(), fLog = await hLog.getFile();
    var oldCat = new Uint8Array(await fCat.arrayBuffer()), oldLog = new Uint8Array(await fLog.arrayBuffer());
    var cat = await readCatalog(oldCat), log = await readLog(oldLog);
    var hits = cat.rows.filter(function (o) { return o.n === job.n && o.name === job.name; }), row = hits[0], keys = Object.keys(job.set);
    if (hits.length !== 1) throw plain("The catalog has changed since you opened this photo, so nothing was saved. We have loaded the newest catalog. Please try again.", { stale: true });
    if (keys.some(function (k) { return textFor(row, k) !== job.set[k].from; })) throw plain("Someone changed this photo’s details since you opened it, so nothing was saved. Here are the newest details. Please make your change again.", { stale: true });

    var rename = job.newName !== job.name, dir = null;
    if (rename) {
      dir = await folderAt(root, row.folder);
      var low = job.newName.toLowerCase(), self = job.name.toLowerCase(), names = await namesIn(dir);
      if (!names.has(job.name)) throw plain("We cannot find this photo in its folder, so it cannot be renamed. You can still save its details if you keep the name it has now.", { missing: true });
      var taken = Array.from(names).some(function (n) { return n.toLowerCase() === low && n !== job.name; }) || cat.rows.some(function (o) { return o !== row && o.folder === row.folder && o.name.toLowerCase() === low; });
      if (taken && low !== self) throw plain("Another file in this folder already has that name, so nothing was saved. Please look at the name again.", { clash: true });
    }

    var set = {}, say = function (side) {
      return (rename ? ["File name: " + (side === "from" ? job.name : job.newName)] : []).concat(keys.map(function (k) { return FIELDS[k] + ": " + (job.set[k][side] || "(empty)"); })).join(" | ");
    };
    keys.forEach(function (k) { set[k] = job.set[k].to; });
    var when = stamp(), what = (job.undo ? "Undo: " : "") + (rename ? ["File name"] : []).concat(keys.map(function (k) { return FIELDS[k]; })).join(", ");
    var newLog = await buildLog(log, [when, job.n, job.name, job.newName, row.folder, what, say("from"), say("to")]);
    var newCat = await buildCatalog(cat, row, job.newName, set);
    await backUp(root, start, oldCat, oldLog);
    var a = await hCat.getFile(), b = await hLog.getFile();
    if (a.lastModified !== fCat.lastModified || a.size !== fCat.size || b.lastModified !== fLog.lastModified || b.size !== fLog.size) throw plain("The catalog was changed by something else just now, so nothing was saved. Please try again.", { stale: true });

    var note = { root: root, n: job.n, folder: row.folder, name: job.name, newName: job.newName, set: job.set, when: when, copying: false };
    var onCopy = function () { note.copying = true; return remember("journal", note); };
    await remember("journal", note);
    var did = { rename: false, log: false };
    try {
      if (rename) { await renameFile(dir, job.name, job.newName, onCopy); did.rename = true; }
      await writeBook(hLog, newLog, oldLog); did.log = true;
      await writeBook(hCat, newCat, oldCat);
    } catch (e) {
      var stuck = !!e.unsure;
      if (did.log) try { await writeBook(hLog, oldLog, newLog); } catch (x) { stuck = true; }
      if (did.rename) try { await renameFile(dir, job.newName, job.name, onCopy); } catch (x) { stuck = true; }
      else if (rename) try { if (!(await fileIn(dir, job.name))) stuck = true; } catch (x) { stuck = true; }
      if (stuck) throw plain("The save stopped half way, and we could not put everything back. Please check that the drive is plugged in, then open the same folder again. This page will put things right when you do.", { reopen: true });
      await remember("journal", null);
      if (e.plain) throw e;
      throw plain("We could not write to the " + (did.log ? "catalog" : did.rename || !rename ? "change log" : "drive") + ", so everything was put back as it was. If the catalog or the change log is open in Excel, please close it and try again.", { cause: e });
    }
    try { await remember("journal", null); } catch (e) { /* the next visit sees the save finished and clears it */ }
    var fresh = await readCatalog(newCat);
    return { rows: fresh.rows, row: fresh.rows.filter(function (o) { return o.n === job.n; })[0] };
  }

  /* If the last save was cut off (drive pulled out, computer shut down), put the photo back under its old name. */
  async function repair(root, rows) {
    var j = await recall("journal"), row;
    if (!j || !(await j.root.isSameEntry(root))) return "";
    row = rows.filter(function (o) { return o.n === j.n; })[0];
    var done = row && row.name === j.newName && Object.keys(j.set).every(function (k) { return textFor(row, k) === j.set[k].to; });
    if (!done && row && row.name === j.name) {
      if (j.newName !== j.name) {
        var dir = await folderAt(root, j.folder), a = await fileIn(dir, j.name), b = await fileIn(dir, j.newName);
        if (b && !a) await renameFile(dir, j.newName, j.name, function () { return Promise.resolve(); });
        else if (a && b && j.copying && j.name.toLowerCase() !== j.newName.toLowerCase()) await dir.removeEntry(j.newName); /* our own unfinished copy; the first file is whole */
        else if (!a && !b) return "The last save was cut off, and we cannot find the photo “" + j.name + "”. Please ask for help before going on.";
      }
      var start = await root.getDirectoryHandle(START), h = await start.getFileHandle(LOG), old = await bytesOf(h), log = await readLog(old), c = log.sheet.cols;
      var written = log.sheet.rows.some(function (x) { var v = valuesOf(x); return v[c[LOG_HEAD[0]]] === j.when && v[c[LOG_HEAD[1]]] === j.n; });
      if (written) await writeBook(h, await buildLog(log, [stamp(), j.n, j.newName, j.name, j.folder, "Put back: the save above did not finish", "", ""]), old);
      await remember("journal", null);
      return "The last save was cut off before it finished. We put the photo back as it was, so please make that change again.";
    }
    await remember("journal", null);
    return "";
  }

  /* ---------- the page ---------- */
  var $ = function (id) { return document.getElementById("np-" + id); };
  var S = { root: null, rows: [], list: [], at: 0, row: null, labels: null, tags: {}, taken: null, busy: false, undo: null, url: null, turn: 0, zoom: 1, seq: 0, filters: null };
  var pickers = {};

  function notice(text, buttons) {
    var box = $("notice");
    box.textContent = ""; box.hidden = !text;
    if (!text) return;
    var s = document.createElement("span");
    s.textContent = text; box.appendChild(s);
    (buttons || []).forEach(function (b) { box.appendChild(button(b[0], b[1])); });
    box.scrollIntoView({ block: "center" });
  }
  function status(text, buttons) {
    var box = $("status");
    box.textContent = ""; box.hidden = !text;
    if (!text) return;
    var s = document.createElement("span");
    s.textContent = text; box.appendChild(s);
    (buttons || []).forEach(function (b) { box.appendChild(button(b[0], b[1])); });
  }
  function button(label, fn) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn"; b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  }
  function ask(text, yes, no) {
    return new Promise(function (ok) {
      var d = $("dialog"), out = false;
      $("dialog-text").textContent = text; $("dialog-yes").textContent = yes; $("dialog-no").textContent = no;
      $("dialog-yes").onclick = function () { out = true; d.close(); };
      $("dialog-no").onclick = function () { d.close(); };
      d.onclose = function () { ok(out); };
      d.showModal();
    });
  }

  /* Turn any failure into a sentence that says what to do next. */
  async function explain(e) {
    if (e && e.plain) return e;
    console.warn("name-photos:", e && e.name, e && e.message);
    if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) return plain("The browser does not have permission to use the folder. Please open the same folder again and say yes when it asks.", { reopen: true });
    try { await (await (await S.root.getDirectoryHandle(START)).getFileHandle(CATALOG)).getFile(); }
    catch (x) { return plain("We cannot reach the archive. Is the drive still plugged in? Plug it in, then open the same folder again. Nothing more will be changed until you do.", { reopen: true }); }
    return plain("Something went wrong, and nothing was saved. Please close Excel if it is open, and try again.");
  }
  async function fail(e) {
    e = await explain(e);
    var b = [];
    if (e.reopen) b.push(["Open the same folder again", reopen]);
    if (e.excel) b.push(["Excel is closed, save anyway", e.retry || function () { save(true); }]);
    notice(e.message, b);
    return e;
  }

  /* ----- people, places and topics ----- */
  function makePicker(box) {
    var key = box.dataset.tags, title = FIELDS[key], id = "np-" + key, one = { people: "a person", places: "a place", topics: "a topic" }[key];
    box.innerHTML = '<label for="' + id + '">' + (key === "people" ? "Who is in this photo?" : title) + '</label><ul class="np-chips" aria-label="' + title + ' on this photo"></ul>' +
      '<div class="np-add"><input type="text" id="' + id + '" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="' + id + '-list" placeholder="Type to add ' + one + '">' +
      '<button type="button" class="btn" aria-label="Add ' + one + '">Add</button><ul class="np-options" id="' + id + '-list" role="listbox" aria-label="' + title + ' to choose from" hidden></ul></div>';
    var chips = box.querySelector(".np-chips"), input = box.querySelector("input"), list = box.querySelector(".np-options"), P = { values: [], input: input }, options = [], on = -1;

    P.set = function (v) { P.values = v.slice(); input.value = ""; close(); draw(); };
    function draw() {
      chips.innerHTML = P.values.map(function (v, i) { return '<li class="chip"><span>' + FH.esc(v) + '</span><button type="button" data-i="' + i + '" aria-label="Remove ' + FH.esc(v) + '">×</button></li>'; }).join("");
      chips.hidden = !P.values.length;
    }
    function add(text) {
      splitList(key, clean(text).replace(/\s+/g, " ")).forEach(function (v) {
        if (key === "topics") v = v.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, "-").replace(/^-+|-+$/g, "");
        if (!v) return;
        var known = S.tags[key].filter(function (t) { return t[0].toLowerCase() === v.toLowerCase(); })[0];
        if (known) v = known[0];
        if (!P.values.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) P.values.push(v);
      });
      input.value = ""; close(); draw(); changed();
    }
    function close() { list.hidden = true; on = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
    function look() {
      var q = input.value.trim().toLowerCase(), q2 = key === "topics" ? q.replace(/\s+/g, "-") : q;
      if (!q) return close();
      options = S.tags[key].filter(function (t) { return t[0].toLowerCase().indexOf(q2) >= 0 && P.values.indexOf(t[0]) < 0; }).map(function (t) {
        var l = t[0].toLowerCase(), i = l.indexOf(q2);
        return [l === q2 ? 0 : i === 0 || /[^a-z0-9]/.test(l[i - 1]) ? 1 : 2, t];
      }).sort(function (a, b) { return a[0] - b[0] || b[1][1] - a[1][1]; }).slice(0, 8).map(function (x) { return x[1]; });
      on = -1;
      list.innerHTML = options.map(function (t, i) { return '<li role="option" id="' + id + "-" + i + '" data-i="' + i + '" aria-selected="false">' + FH.esc(t[0]) + "<span>" + t[1] + (t[1] === 1 ? " file" : " files") + "</span></li>"; }).join("");
      list.hidden = !options.length;
      input.setAttribute("aria-expanded", String(!!options.length)); input.removeAttribute("aria-activedescendant");
    }
    function move(d) {
      if (list.hidden) look();
      if (!options.length || list.hidden) return;
      on = (on + d + options.length + (on < 0 && d < 0 ? 1 : 0)) % options.length;
      Array.from(list.children).forEach(function (li, i) { li.setAttribute("aria-selected", String(i === on)); if (i === on) li.scrollIntoView({ block: "nearest" }); });
      input.setAttribute("aria-activedescendant", id + "-" + on);
    }
    input.addEventListener("input", look);
    input.addEventListener("blur", function () { setTimeout(close, 150); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); move(e.key === "ArrowDown" ? 1 : -1); }
      else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); close(); }
      else if (e.key === "Enter") { e.preventDefault(); if (on >= 0) add(options[on][0]); else if (input.value.trim()) add(input.value); }
    });
    list.addEventListener("mousedown", function (e) { e.preventDefault(); });
    list.addEventListener("click", function (e) { var li = e.target.closest("li"); if (li) { add(options[+li.dataset.i][0]); input.focus(); } });
    box.querySelector(".np-add button").addEventListener("click", function () { if (input.value.trim()) add(input.value); input.focus(); });
    chips.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      P.values.splice(+b.dataset.i, 1); draw(); changed();
      (chips.querySelectorAll("button")[Math.min(+b.dataset.i, P.values.length - 1)] || input).focus();
    });
    P.add = add;
    pickers[key] = P;
  }

  /* ----- the form ----- */
  function formNow() {
    var typed = $("date").value.trim(), d = typed === S.row.date ? S.row.date : readDate(typed);
    var f = { date: d, how: $("how").value, desc: clean($("desc").value).trim().replace(/\s+/g, " "), check: clean($("check").value).trim() };
    ["people", "places", "topics"].forEach(function (k) { f[k] = pickers[k].values; });
    return f;
  }
  function changesIn(f) {
    var set = {};
    Object.keys(FIELDS).forEach(function (k) {
      var from = textFor(S.row, k), to = JOIN[k] ? f[k].join(JOIN[k]) : f[k];
      if (to !== from && !(typeof from === "string" && from.trim() === to)) set[k] = { from: from, to: to };
    });
    return set;
  }
  function nameChoice() { return document.querySelector('input[name="np-name"]:checked').value; }
  function dirty() {
    if (!S.row || $("work").hidden) return false;
    return Object.keys(changesIn(formNow())).length > 0 || nameChoice() !== "keep" && S.newName !== S.row.name || ["people", "places", "topics"].some(function (k) { return pickers[k].input.value.trim(); });
  }

  /* Runs after every edit: reads the date back, refreshes the suggested name and the name that would be saved. */
  function changed() {
    var some = pickers.people.values.length, empty = pickers.topics.values.indexOf(NOBODY);
    if (some && empty >= 0) { pickers.topics.set(pickers.topics.values.filter(function (t) { return t !== NOBODY; })); empty = -1; } /* someone was named after all */
    $("nobody").hidden = !!some || empty >= 0; $("unknown").hidden = empty >= 0 || $("check").value.indexOf(UNKNOWN) >= 0;
    if (!S.row) return;
    var f = formNow(), ext = extOf(S.row.name), taken = S.taken || new Set();
    $("date-hint").textContent = f.date == null ? "We cannot read that date. Try 1939-08-02, August 1939, 1939, about 1939, or 1930s. Leave it empty if nobody knows."
      : $("date").value.trim() && f.date !== $("date").value.trim() ? "We will save that as " + (f.date || "no date") + (f.date ? " (" + sayDate(f.date) + ")." : ".")
        : "For example 1939-08-02, 1939, about 1939, or 1930s. Leave it empty if nobody knows.";
    var s = freeName(suggestBase(S.row, Object.assign({}, f, { date: f.date == null ? S.row.date : f.date }), S.labels), ext, taken), same = s === S.row.name, el = $("use-suggest");
    $("suggest-name").textContent = same ? "The name it has now already fits. Change the details above for a new suggestion." : s;
    el.disabled = same;
    if (same && el.checked) document.querySelector('input[name="np-name"][value="keep"]').checked = true;
    var how = nameChoice(), hint = "";
    $("own-box").hidden = how !== "own";
    S.nameError = "";
    if (how === "own") {
      var v = $("own").value.trim();
      if (ext && v.toLowerCase().slice(-ext.length) === ext.toLowerCase()) v = v.slice(0, -ext.length);
      var base = v + ext === S.row.name ? v : safeBase(v);
      S.newName = freeName(base, ext, taken);
      S.nameError = S.newName === S.row.name ? "" : nameProblem(S.newName.slice(0, S.newName.length - ext.length), ext, S.row.folder);
      hint = S.nameError || "It will be saved as " + S.newName + "." + (S.newName !== base + ext ? " (Another file already has that name, so we added a number.)" : "") +
        (/^\d{4}|^undated|Album-\d/.test(base) ? "" : " Names here usually start with the date.");
    } else S.newName = how === "suggest" ? s : S.row.name;
    $("own-hint").textContent = hint;
    $("form-error").hidden = true;
  }

  function show(i) {
    var row = (S.row = S.list[S.at = i]), seq = ++S.seq;
    $("photo").hidden = !row; $("none").hidden = !!row;
    dropImage();
    if (!row) { $("none").textContent = $("search").value.trim() || $("folder").value ? "No photos match. Try another word or folder." : "Nothing left to do here. Well done!"; return; }
    $("pos").textContent = (i + 1) + " of " + S.list.length;
    $("prev").disabled = i === 0; $("next").disabled = i === S.list.length - 1;
    $("title").textContent = row.name;
    $("where").textContent = "In " + row.folder + (row.orig && row.orig !== row.name ? ". First called " + row.orig : "") + ".";
    $("check").value = row.check; $("settled").hidden = !row.check;
    $("date").value = row.date; $("desc").value = row.desc;
    if (row.how && !Array.from($("how").options).some(function (o) { return o.value === row.how; })) $("how").add(new Option(row.how, row.how));
    $("how").value = row.how;
    ["people", "places", "topics"].forEach(function (k) { pickers[k].set(row[k]); });
    document.querySelector('input[name="np-name"][value="keep"]').checked = true;
    var ext = extOf(row.name);
    $("keep-name").textContent = row.name; $("own").value = row.name.slice(0, row.name.length - ext.length); $("ext").textContent = ext;
    S.taken = takenFrom([]); S.newName = row.name;
    changed();
    loadPhoto(row, seq);
  }
  function takenFrom(names) {
    var row = S.row, set = new Set(names);
    S.rows.forEach(function (o) { if (o.folder === row.folder) set.add(o.name); });
    set.delete(row.name);
    set = new Set(Array.from(set, function (n) { return n.toLowerCase(); }));
    set.delete(row.name.toLowerCase());
    return set;
  }

  /* ----- the picture ----- */
  function dropImage() {
    if (S.url) URL.revokeObjectURL(S.url);
    S.url = null; S.turn = 0; S.zoom = 1;
    $("img").onload = $("img").onerror = null;
    $("img").removeAttribute("src"); $("sizer").hidden = true; $("cannot").hidden = true;
  }
  function cannot(text, link) {
    var c = $("cannot");
    $("sizer").hidden = true; c.hidden = false; c.textContent = text;
    if (link) { var a = document.createElement("a"); a.href = link; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open it in a new tab"; c.append(document.createElement("br"), a); }
  }
  async function loadPhoto(row, seq) {
    var now = function () { return seq === S.seq; }, ext = extOf(row.name).toLowerCase(), odd = /^\.(heic|heif|tiff?|pdf)$/.test(ext);
    try {
      cannot("Opening the photo…");
      var preview = null, h = null, dir;
      try { dir = await folderAt(S.root, row.folder); h = await fileIn(dir, row.name); } catch (e) { if (e.name !== "NotFoundError") throw e; }
      if (!h) {
        await (await S.root.getDirectoryHandle(START)).getFileHandle(CATALOG); /* throws if the drive itself is gone */
        if (now()) cannot("We cannot find this photo in its folder. Someone may have moved or renamed it. You can still change its details, but not its name.");
        return;
      }
      if (odd) try { preview = await fileIn(await (await S.root.getDirectoryHandle(START)).getDirectoryHandle(PREVIEWS), row.n + ".jpg"); } catch (e) { if (e.name !== "NotFoundError") throw e; }
      var file = await (preview || h).getFile();
      if (!now()) return;
      S.url = URL.createObjectURL(file);
      if (ext === ".pdf" && !preview) cannot("This one is a PDF, so it cannot be shown here.", S.url = pdfUrl(file));
      else {
        var img = $("img");
        img.onload = function () { if (now()) { $("cannot").hidden = true; $("sizer").hidden = false; fit(); } };
        img.onerror = function () {
          if (now()) cannot(odd ? "The browser cannot show this kind of photo (" + ext.slice(1).toUpperCase() + "), and there is no small copy of it yet. The photo itself is fine. You can still change its details." : "The browser cannot show this photo. The file may be damaged, or not a photo.");
        };
        img.alt = row.desc || row.name; img.src = S.url;
      }
      namesIn(dir).then(function (names) { if (now()) { S.taken = takenFrom(names); changed(); } }).catch(function () { /* checked again when saving */ });
    } catch (e) { if (now()) { cannot("This photo could not be opened."); fail(e); } }
  }
  function pdfUrl(file) { URL.revokeObjectURL(S.url); return URL.createObjectURL(file.slice(0, file.size, "application/pdf")); }

  function fit() {
    var img = $("img"), st = $("stage"), side = S.turn % 180 !== 0, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || $("sizer").hidden) return;
    var cx = (st.scrollLeft + st.clientWidth / 2) / st.scrollWidth, cy = (st.scrollTop + st.clientHeight / 2) / st.scrollHeight;
    var k = Math.min((st.offsetWidth - 2) / (side ? nh : nw), (st.offsetHeight - 2) / (side ? nw : nh), 2) * S.zoom, w = nw * k, h = nh * k;
    img.style.width = w + "px"; img.style.height = h + "px";
    img.style.transform = "translate(-50%, -50%) rotate(" + S.turn + "deg)";
    $("sizer").style.width = Math.floor(side ? h : w) + "px"; $("sizer").style.height = Math.floor(side ? w : h) + "px";
    st.classList.toggle("zoomed", S.zoom > 1);
    st.scrollLeft = cx * st.scrollWidth - st.clientWidth / 2; st.scrollTop = cy * st.scrollHeight - st.clientHeight / 2;
    $("in").disabled = S.zoom >= 8; $("out").disabled = S.zoom <= 1;
  }

  /* ----- lists and filters ----- */
  var UNKNOWN = "Someone in this photo is not named yet.", NOBODY = "no-people";
  function needsWho(o) { return !o.people.length && o.topics.indexOf(NOBODY) < 0 || o.check.indexOf(UNKNOWN) >= 0; }
  function needsWork(o) { return !o.people.length || !!o.check || /(^| > )To-(Identify|Sort)( >|$)/.test(o.folder); }
  function setRows(rows) {
    S.rows = rows;
    var open = rows.filter(function (o) { return !/^08_Inbox > Set-Aside( >|$)/.test(o.folder); });
    S.photos = open.filter(function (o) { return PHOTO_TYPES.indexOf(o.type) >= 0; });
    S.labels = learnLabels(open);
    ["people", "places", "topics"].forEach(function (k) {
      var c = new Map();
      open.forEach(function (o) { o[k].forEach(function (x) { c.set(x, (c.get(x) || 0) + 1); }); });
      S.tags[k] = Array.from(c);
    });
    var keep = $("how").value, hows = uniq(open.map(function (o) { return o.how; }).filter(Boolean)).sort();
    $("how").textContent = ""; $("how").add(new Option("Not known", ""));
    hows.forEach(function (h) { $("how").add(new Option(h, h)); });
    $("how").value = keep;
  }
  function filterNow() { return { show: $("show").value, folder: $("folder").value, search: $("search").value }; }
  function relist(keepN) {
    var f = filterNow(), base = S.photos.filter(function (o) { return f.show === "all" || (f.show === "who" ? needsWho(o) : needsWork(o)); }), c = new Map();
    base.forEach(function (o) { c.set(o.folder, (c.get(o.folder) || 0) + 1); });
    var sel = $("folder");
    sel.textContent = ""; sel.add(new Option("All folders (" + base.length + ")", ""));
    Array.from(c).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).forEach(function (x) { sel.add(new Option(x[0] + " (" + x[1] + ")", x[0])); });
    if (f.folder && !c.has(f.folder)) sel.add(new Option(f.folder + " (0)", f.folder));
    sel.value = f.folder;
    var words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
    S.list = base.filter(function (o) {
      if (f.folder && o.folder !== f.folder) return false;
      if (!words.length) return true;
      var hay = [o.name, o.folder, o.date, o.people.join(" "), o.places.join(" "), o.topics.join(" "), o.desc, o.check, o.orig, o.n].join(" ").toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
    S.filters = filterNow();
    var at = S.list.map(function (o) { return o.n; }).indexOf(keepN);
    show(Math.max(0, at));
  }
  async function onFilter() {
    var want = filterNow();
    if (S.busy || JSON.stringify(want) === JSON.stringify(S.filters)) return S.busy && putFilters(S.filters);
    if (!(await mayLeave())) return putFilters(S.filters);
    putFilters(want);
    relist(S.row && S.row.n);
  }
  function putFilters(f) { $("show").value = f.show; $("folder").value = f.folder; $("search").value = f.search; }
  function mayLeave() {
    return dirty() ? ask("You have changes on this photo that are not saved.", "Leave without saving", "Stay here") : Promise.resolve(true);
  }
  async function go(step, noAsk) {
    if (S.busy || S.at + step < 0 || S.at + step >= S.list.length) {
      if (noAsk && !S.busy) { show(S.at); status("That was the last photo in this list."); }
      return;
    }
    if (!noAsk && !(await mayLeave())) return;
    notice(""); status("");
    show(S.at + step);
    $("title").focus({ preventScroll: true });
    if ($("photo").getBoundingClientRect().top < document.getElementById("site-header").offsetHeight) $("photo").scrollIntoView();
  }

  /* ----- saving ----- */
  function setBusy(on, text) {
    S.busy = on;
    $("work").setAttribute("aria-busy", String(on));
    $("form").inert = on;
    $("save").textContent = on ? text || "Saving…" : "Save and go to next";
  }
  /* One at a time, in this tab and across tabs. */
  async function run(job) {
    var go = function () { return commit(S.root, job); };
    return navigator.locks ? navigator.locks.request("fh-name-photos", go) : go();
  }
  function takeIn(res) {
    var before = S.list.map(function (o) { return o.n; }), by = new Map();
    setRows(res.rows);
    S.rows.forEach(function (o) { by.set(o.n, o); });
    S.list = before.map(function (n) { return by.get(n); }).filter(Boolean); /* keep the same line-up, so "12 of 340" does not jump */
  }
  function formError(text, el) { $("form-error").textContent = text; $("form-error").hidden = false; if (el) el.focus(); }

  async function save(force) {
    if (S.busy || !S.row) return;
    changed(); notice("");
    var f = formNow(), left = ["people", "places", "topics"].filter(function (k) { return pickers[k].input.value.trim(); })[0];
    if (left) return formError("You typed “" + pickers[left].input.value.trim() + "” but did not add it. Press Add, or clear the box.", pickers[left].input);
    if (f.date == null) return formError("Please check the date.", $("date"));
    if (S.nameError) return formError(S.nameError, $("own"));
    var job = { n: S.row.n, name: S.row.name, newName: S.newName, set: changesIn(f), force: force === true };
    if (job.newName === job.name && !Object.keys(job.set).length) return formError("Nothing has changed yet. To leave this photo as it is, press Skip.");
    setBusy(true); status("Saving…");
    try {
      var res = await run(job);
      takeIn(res); S.undo = job;
      setBusy(false);
      var last = S.at >= S.list.length - 1;
      show(last ? S.at : S.at + 1);
      status("Saved" + (job.newName !== job.name ? ". The photo is now called " + job.newName : "") + "." + (last ? " That was the last photo in this list." : ""), [["Undo", undo]]);
      $("title").focus({ preventScroll: true });
      $("status").scrollIntoView({ block: "nearest" });
    } catch (e) { setBusy(false); status(""); e = await fail(e); await after(e); }
  }
  async function undo() {
    if (S.busy || !S.undo || !(await mayLeave())) return;
    var j = S.undo, set = {}, again = function (force) { return { n: j.n, name: j.newName, newName: j.name, set: set, undo: true, force: force }; };
    Object.keys(j.set).forEach(function (k) { set[k] = { from: j.set[k].to, to: j.set[k].from }; });
    var act = async function (force) {
      if (S.busy) return;
      setBusy(true, "Undoing…"); notice(""); status("Undoing…");
      try {
        takeIn(await run(again(force))); S.undo = null;
        setBusy(false);
        var at = S.list.map(function (o) { return o.n; }).indexOf(j.n);
        if (at < 0) relist(j.n); else show(at);
        status("Undone. This photo is back as it was.");
        $("title").focus({ preventScroll: true });
      } catch (e) {
        setBusy(false); status("");
        if (e.excel) e.retry = function () { act(true); };
        await fail(e);
        if (!e.reopen) status("The last save is still in place.", [["Undo", undo]]);
      }
    };
    act(false);
  }
  /* After a refused save, show what is really on the drive now. */
  async function after(e) {
    if (!e.stale && !e.clash) return;
    try {
      if (e.stale) {
        var n = S.row.n, cat = await readCatalog(await bytesOf(await (await S.root.getDirectoryHandle(START)).getFileHandle(CATALOG)));
        takeIn({ rows: cat.rows });
        var at = S.list.map(function (o) { return o.n; }).indexOf(n);
        if (at < 0) relist(n); else show(at);
      } else { S.taken = takenFrom(await namesIn(await folderAt(S.root, S.row.folder))); changed(); }
    } catch (x) { fail(x); }
  }

  /* ----- opening the folder ----- */
  async function open(root, known) {
    if (S.busy) return;
    var was = S.root;
    S.busy = true;
    notice(""); status("Reading the catalog. This takes a moment…");
    try {
      var start, hCat, hLog;
      try { start = await root.getDirectoryHandle(START); hCat = await start.getFileHandle(CATALOG); hLog = await start.getFileHandle(LOG); }
      catch (e) {
        if (e.name !== "NotFoundError" && e.name !== "TypeMismatchError") throw e;
        if (known) throw e; /* it was right last time, so the drive is probably away */
        throw plain("“" + root.name + "” is not the right folder. Please choose the folder named “For AI trial”. It is the one with " + START + " inside it.");
      }
      var cat = await readCatalog(await bytesOf(hCat)), warn = "";
      S.root = root;
      try { await readLog(await bytesOf(hLog)); } catch (e) { if (!e.plain) throw e; warn = e.message.replace("so nothing was saved", "so you can look but not save"); }
      if (!warn) {
        try { warn = await repair(root, cat.rows); }
        catch (e) {
          if (e.name !== "NotFoundError") throw e;
          warn = "The last save was cut off, and we cannot find the folder that photo was in. Please ask for help before going on.";
        }
      }
      setRows(cat.rows); S.undo = null; S.row = null;
      await remember("folder", root).catch(function () { /* private window: it just will not be remembered */ });
      $("start").hidden = true; $("work").hidden = false; $("lede").hidden = true;
      S.busy = false; status("");
      relist(null);
      if (warn) notice(warn);
    } catch (e) {
      S.busy = false; status("");
      S.root = root;
      await fail(e);
      S.root = was;
      if ($("work").hidden) $("start").hidden = false;
    }
  }
  async function choose() {
    if (S.busy || !(await mayLeave())) return;
    var h;
    try { h = await window.showDirectoryPicker({ id: "family-archive", mode: "readwrite" }); }
    catch (e) {
      if (e.name === "AbortError") return notice("No folder was opened. When you are ready, press the button and choose “For AI trial”. If the browser asks to change files, say yes.");
      return fail(e);
    }
    open(h);
  }
  async function reopen() {
    if (S.busy || !(await mayLeave())) return;
    var h = await recall("folder");
    if (!h) return choose();
    try {
      if (h.requestPermission && (await h.requestPermission({ mode: "readwrite" })) !== "granted") return notice("The browser was not given permission, so the folder stays closed. Press the button again and say yes when it asks.", [["Open the same folder again", reopen]]);
    } catch (e) { return fail(e); }
    open(h, true);
  }

  async function begin() {
    Array.from(document.querySelectorAll(".np-field[data-tags]")).forEach(makePicker);
    FH.namePhotos = { open: open };
    $("choose").addEventListener("click", choose); $("again").addEventListener("click", reopen); $("change").addEventListener("click", choose);
    $("prev").addEventListener("click", function () { go(-1); }); $("next").addEventListener("click", function () { go(1); });
    $("skip").addEventListener("click", function () { go(1, true); });
    $("form").addEventListener("submit", function (e) { e.preventDefault(); save(); });
    $("form").addEventListener("input", changed); $("form").addEventListener("change", changed);
    $("settled").addEventListener("click", function () { $("check").value = ""; $("settled").hidden = true; changed(); $("check").focus(); });
    $("check").addEventListener("input", function () { $("settled").hidden = !$("check").value.trim(); });
    $("unknown").addEventListener("click", function () {
      var old = $("check").value.trim();
      if (old.indexOf(UNKNOWN) < 0) $("check").value = old ? old.replace(/([^.!?])$/, "$1.") + " " + UNKNOWN : UNKNOWN;
      $("settled").hidden = false; changed();
    });
    $("nobody").addEventListener("click", function () { pickers.topics.add(NOBODY); });
    $("show").addEventListener("change", onFilter); $("folder").addEventListener("change", onFilter);
    var wait;
    $("search").addEventListener("input", function () { clearTimeout(wait); wait = setTimeout(onFilter, 350); });
    $("left").addEventListener("click", function () { S.turn = (S.turn + 270) % 360; fit(); });
    $("right").addEventListener("click", function () { S.turn = (S.turn + 90) % 360; fit(); });
    $("in").addEventListener("click", function () { S.zoom = Math.min(8, S.zoom * 1.5); fit(); });
    $("out").addEventListener("click", function () { S.zoom = Math.max(1, S.zoom / 1.5); fit(); });
    $("fit").addEventListener("click", function () { S.zoom = 1; fit(); });
    window.addEventListener("resize", fit);
    var drag = null, st = $("stage");
    st.addEventListener("pointerdown", function (e) { if (S.zoom > 1 && e.pointerType === "mouse" && e.target === $("img")) { e.preventDefault(); drag = [e.clientX, e.clientY, st.scrollLeft, st.scrollTop]; st.setPointerCapture(e.pointerId); } });
    st.addEventListener("pointermove", function (e) { if (drag) { st.scrollLeft = drag[2] + drag[0] - e.clientX; st.scrollTop = drag[3] + drag[1] - e.clientY; } });
    st.addEventListener("pointerup", function () { drag = null; }); st.addEventListener("pointercancel", function () { drag = null; });
    window.addEventListener("beforeunload", function (e) { if (S.busy || dirty()) { e.preventDefault(); e.returnValue = ""; } });

    if (!window.showDirectoryPicker || !window.DecompressionStream || !window.isSecureContext) { $("unsupported").hidden = false; return; }
    $("start").hidden = false;
    if (await recall("folder")) { $("again").hidden = false; $("choose").classList.remove("primary"); $("choose").textContent = "Choose a different folder"; }
  }
  document.addEventListener("DOMContentLoaded", begin);
})();
