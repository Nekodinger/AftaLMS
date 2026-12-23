// Minimal Google Apps Script runtime for running apps-script/Code.gs in Node (tests and local preview).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function toSigned(buf) { return Array.from(buf).map((b) => (b > 127 ? b - 256 : b)); }
function toBuf(x) {
  if (Buffer.isBuffer(x)) return x;
  if (Array.isArray(x)) return Buffer.from(x.map((b) => (b < 0 ? b + 256 : b)));
  return Buffer.from(String(x), 'utf8');
}

// Like Sheets: a leading apostrophe forces text and is not kept; date-like text without it becomes a Date.
function store(v) {
  if (typeof v !== 'string') return v;
  if (v.startsWith("'")) return v.slice(1);
  if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(v)) return new Date(v);
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^(TRUE|FALSE)$/i.test(v)) return v.toUpperCase() === 'TRUE';
  return v;
}

class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr: nr || 1, nc: nc || 1 }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.data[this.r - 1 + i] || [];
      const o = [];
      for (let k = 0; k < this.nc; k++) { const v = row[this.c - 1 + k]; o.push(v === undefined ? '' : v); }
      out.push(o);
    }
    return out;
  }
  setValues(vals) {
    if (vals.length !== this.nr || vals[0].length !== this.nc) throw new Error(`Range size mismatch ${vals.length}x${vals[0].length} vs ${this.nr}x${this.nc}`);
    vals.forEach((row, i) => {
      const ri = this.r - 1 + i;
      while (this.sheet.data.length <= ri) this.sheet.data.push([]);
      row.forEach((v, k) => {
        // Sheets stores booleans as booleans, numbers as numbers, everything else as text
        this.sheet.data[ri][this.c - 1 + k] = store(v);
      });
    });
    return this;
  }
}

class Sheet {
  constructor(name) { this.name = name; this.data = []; }
  getLastRow() { let n = this.data.length; while (n > 0 && (this.data[n - 1] || []).every((v) => v === '' || v == null)) n--; return n; }
  getLastColumn() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
  getRange(r, c, nr, nc) {
    if (nr === 0) throw new Error('The number of rows in the range must be at least 1.');
    return new Range(this, r, c, nr, nc);
  }
  appendRow(row) { this.data.length = this.getLastRow(); this.data.push(row.map(store)); }
  deleteRow(r) { this.data.splice(r - 1, 1); }
  deleteRows(r, n) { this.data.splice(r - 1, n); }
  setFrozenRows() {}
}

function createRuntime(opts = {}) {
  const sheets = {};
  const props = {};
  const files = {};
  const cache = {};
  const mails = [];
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = new Sheet(n)),
  };
  const folder = {
    getId: () => 'folder1',
    createFile: (blob) => {
      const id = 'f' + crypto.randomBytes(6).toString('hex');
      files[id] = blob;
      return { getId: () => id, getUrl: () => `https://drive.google.com/file/d/${id}/view`, setSharing() {} };
    },
  };
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; }, setProperties: (o) => { Object.assign(props, o); }, getProperties: () => Object.assign({}, props) }) },
    DriveApp: {
      createFolder: () => folder, getFolderById: () => folder,
      getFileById: (id) => ({ setTrashed: () => { delete files[id]; }, getBlob: () => ({ getBytes: () => (files[id] || {}).bytes || Buffer.alloc(0), getContentType: () => (files[id] || {}).mime || 'application/octet-stream' }) }),
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
    },
    CacheService: { getScriptCache: () => ({ put: (k, v) => { cache[k] = String(v); }, get: (k) => (k in cache ? cache[k] : null), remove: (k) => { delete cache[k]; }, putAll: (o) => { Object.keys(o).forEach((k) => { cache[k] = String(o[k]); }); }, getAll: (ks) => { const r = {}; ks.forEach((k) => { if (k in cache) r[k] = cache[k]; }); return r; } }) },
    MailApp: { sendEmail: (to, subject, body) => { mails.push({ to, subject, body }); } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ content: s, setMimeType() { return this; }, getContent() { return this.content; } }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, v) => toSigned(crypto.createHash('sha256').update(toBuf(v)).digest()),
      computeHmacSha256Signature: (v, key) => toSigned(crypto.createHmac('sha256', toBuf(key)).update(toBuf(v)).digest()),
      base64Encode: (v) => toBuf(v).toString('base64'),
      base64EncodeWebSafe: (v) => toBuf(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode: (s) => toSigned(Buffer.from(s, 'base64')),
      base64DecodeWebSafe: (s) => toSigned(Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      newBlob: (data, mime, name) => ({ bytes: toBuf(data), mime, name, getDataAsString() { return this.bytes.toString('utf8'); } }),
    },
  };
  vm.createContext(ctx);
  const code = fs.readFileSync(opts.codePath || path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
  vm.runInContext(code, ctx, { filename: 'Code.gs' });

  // A fresh execution per call, as in Apps Script (global CACHE is reset).
  function run(fnName, ...args) { vm.runInContext('CACHE = {};', ctx); return ctx[fnName](...args); }
  function post(body) {
    const res = run('doPost', { postData: { contents: JSON.stringify(body) } });
    return JSON.parse(res.getContent());
  }
  return { ctx, run, post, sheets, props, files, mails };
}

module.exports = { createRuntime };
