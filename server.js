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

// In-memory cache for Chocolatey packages
let CHOCOLATEY_CACHE = null;
let CHOCOLATEY_CACHE_TIME = 0;
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

// Function to fetch all Chocolatey packages with pagination
async function fetchAllChocolateyPackages() {
  const packages = [];
  let skip = 0;
  const pageSize = 100;
  let hasMore = true;
  
  console.log('--- Starting Chocolatey Refresh ---');
  
  try {
    while (hasMore) {
      const url = `https://community.chocolatey.org/api/v2/Packages()?$filter=IsLatestVersion%20eq%20true&$skip=${skip}&$top=${pageSize}&$orderby=DownloadCount%20desc`;
      
      console.log(`Fetching skip=${skip}...`);
      
      const response = await new Promise((resolve, reject) => {
        const req = https.get(url, { 
          headers: { 
            'User-Agent': 'PackageHub/1.0',
            'Accept': 'application/atom+xml'
          },
          timeout: 20000 
        }, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => resolve({ status: res.statusCode, data }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
      });
      
      if (response.status !== 200) {
        console.error(`API Error: ${response.status}`);
        hasMore = false;
        break;
      }
      
      const xmlData = response.data;
      const entries = xmlData.split(/<entry\b[^>]*>/).slice(1);
      
      if (entries.length === 0) {
        hasMore = false;
        break;
      }
      
      for (let entryText of entries) {
        try {
          const id = (entryText.match(/<title[^>]*>([^<]+)<\/title>/) || [])[1];
          const version = (entryText.match(/<d:Version[^>]*>([^<]+)<\/d:Version>/) || [])[1];
          const title = (entryText.match(/<d:Title[^>]*>([^<]+)<\/d:Title>/) || [null, id])[1];
          const summary = (entryText.match(/<summary[^>]*>([^<]+)<\/summary>/) || [])[1] || '';
          const desc = (entryText.match(/<d:Description[^>]*>([^<]+)<\/d:Description>/) || [])[1] || summary;
          const author = (entryText.match(/<author>[\s\S]*?<name>([^<]+)<\/name>/) || [])[1] || 'Chocolatey Community';
          const iconUrl = (entryText.match(/<d:IconUrl[^>]*>([^<]+)<\/d:IconUrl>/) || [])[1] || '';
          
          if (!id) continue;
          
          packages.push({
            id: id.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
            name: title || id,
            publisher: author,
            description: (desc || '').substring(0, 250).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>?/gm, ''),
            category: 'Other',
            tags: [id.toLowerCase()],
            icon: iconUrl && iconUrl.startsWith('http') ? iconUrl : '🍫',
            sources: {
              chocolatey: { id: id, version: version }
            }
          });
        } catch (e) {
          continue;
        }
      }
      
      skip += entries.length;
      console.log(`Progress: ${packages.length} packages loaded`);
      
      if (skip > 15000 || entries.length === 0) {
        hasMore = false;
      }

      await new Promise(r => setTimeout(r, 200));
    }
  } catch (e) {
    console.error('Error during Chocolatey fetch:', e.message);
  }
  
  console.log(`--- Finished. Total: ${packages.length} ---`);
  return packages;
}

// Load Chocolatey cache from disk if available
function loadChocolateyCache() {
  try {
    const cachePath = path.join(__dirname, 'data', 'chocolatey-cache.json');
    if (fs.existsSync(cachePath)) {
      const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      CHOCOLATEY_CACHE = data;
      CHOCOLATEY_CACHE_TIME = Date.now();
      console.log(`Loaded ${data.length} Chocolatey packages from cache`);
      return true;
    }
  } catch (e) {
    console.error('Error loading cache:', e);
  }
  return false;
}

// Save Chocolatey cache to disk
function saveChocolateyCache(packages) {
  try {
    const cachePath = path.join(__dirname, 'data', 'chocolatey-cache.json');
    fs.writeFileSync(cachePath, JSON.stringify(packages, null, 2));
    console.log(`Saved ${packages.length} Chocolatey packages to cache`);
  } catch (e) {
    console.error('Error saving cache:', e);
  }
}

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

  // Endpoint: /api/chocolatey/all - Returns all cached Chocolatey packages
  if (req.url === '/api/chocolatey/all') {
    if (CHOCOLATEY_CACHE && (Date.now() - CHOCOLATEY_CACHE_TIME < CACHE_DURATION)) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(CHOCOLATEY_CACHE));
      return;
    }
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify([]));
    return;
  }

  // Endpoint: /api/chocolatey/refresh - Refresh Chocolatey cache
  if (req.url === '/api/chocolatey/refresh') {
    fetchAllChocolateyPackages().then(packages => {
      if (packages.length > 0) {
        CHOCOLATEY_CACHE = packages;
        CHOCOLATEY_CACHE_TIME = Date.now();
        saveChocolateyCache(packages);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'success', count: packages.length }));
      } else {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'error', message: 'Failed to fetch packages' }));
      }
    }).catch(e => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'error', message: e.message }));
    });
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

  // New Netlify-compatible Proxy endpoint: /choco-api/...
  if (req.url.startsWith('/choco-api/')) {
    const path = req.url.substring(11);
    const targetUrl = `https://community.chocolatey.org/api/v2/${path}`;
    console.log('Proxying (Netlify style):', targetUrl);
    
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
}).listen(3000, () => {
  console.log('Server with Proxy running on http://localhost:3000');
  
  // Load cache on startup
  if (!loadChocolateyCache()) {
    console.log('No cache found. Run /api/chocolatey/refresh to fetch packages.');
  }
});
