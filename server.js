const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json'
};

http.createServer((req, res) => {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Proxy endpoint: /proxy?url=...
  if (req.url.startsWith('/proxy?url=')) {
    const targetUrl = decodeURIComponent(req.url.substring(11));
    console.log('Proxying:', targetUrl);
    
    https.get(targetUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    }).on('error', (e) => {
      res.writeHead(500);
      res.end('Proxy Error: ' + e.message);
    });
    return;
  }

  // Static files
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/' || u === '') u = '/index.html';
  let f = path.join(__dirname, u);

  const ext = path.extname(f);
  
  fs.readFile(f, (e, d) => {
    if (e) {
      res.writeHead(404);
      res.end('404 Not Found');
    } else {
      res.writeHead(200, { 'Content-Type': mime[ext] || 'text/plain' });
      res.end(d);
    }
  });
}).listen(5500, () => console.log('Server with Proxy running on http://localhost:5500'));
