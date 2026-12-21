// Local preview: serves public/ and runs apps-script/Code.gs in the mock runtime at POST /exec.
// node test/server.js [port] [--seed]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createRuntime } = require('./gas-mock');

const port = Number(process.argv.find((a) => /^\d+$/.test(a)) || 3000);
const rt = createRuntime();
rt.run('setup');
rt.run('createTeacher');
if (process.argv.includes('--seed')) fs.writeFileSync(path.join(__dirname, '.demo.json'), JSON.stringify(require('./seed')(rt)));

globalThis.DELAY = Number((process.argv.find((a) => a.startsWith('--delay=')) || '=0').split('=')[1]);
const PUB = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/exec')) {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => setTimeout(() => {
      let out;
      try { out = rt.run('doPost', { postData: { contents: body } }).getContent(); } catch (e) { out = JSON.stringify({ ok: false, error: String(e) }); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(out);
    }, globalThis.DELAY || 0));
    return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/js/config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end("window.AFTALMS_CONFIG = { API: '/exec', SCHOOL: 'Sekolah Indonesia Kuala Lumpur (preview)', APP_NAME: 'AftaLMS' };");
  }
  const f = path.join(PUB, path.normalize(p));
  if (!f.startsWith(PUB) || !fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('AftaLMS preview on http://localhost:' + port));

module.exports = rt;
