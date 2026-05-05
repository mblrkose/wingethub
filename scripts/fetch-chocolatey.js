#!/usr/bin/env node

/**
 * Chocolatey Package Fetcher
 * This script fetches all available Chocolatey packages from the Chocolatey Community API
 * and saves them to ../data/chocolatey-cache.json for use by the web application.
 * 
 * Usage: node scripts/fetch-chocolatey.js
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, '..', 'data', 'chocolatey-cache.json');
const PAGE_SIZE = 100;
const MAX_PAGES = 120; // 120 * 100 = 12,000 packages

let totalFetched = 0;
let packages = [];

async function fetchPage(skip) {
  return new Promise((resolve, reject) => {
    // Use simpler API format without orderBy
    const url = `https://community.chocolatey.org/api/v2/Search()?$skip=${skip}&$top=${PAGE_SIZE}`;
    
    console.log(`Fetching page ${Math.floor(skip / PAGE_SIZE) + 1}/${MAX_PAGES} (offset: ${skip})...`);
    
    https.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      timeout: 15000
    }, (res) => {
      let data = '';
      
      res.on('data', chunk => {
        data += chunk;
      });
      
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve(data);
        } else {
          reject(new Error(`HTTP ${res.statusCode}`));
        }
      });
    }).on('timeout', (socket) => {
      socket.destroy();
      reject(new Error('Request timeout'));
    }).on('error', reject);
  });
}

function parseXmlPackages(xmlData) {
  const entries = xmlData.match(/<entry[^>]*>[\s\S]*?<\/entry>/g) || [];
  const parsed = [];
  
  for (let entryXml of entries) {
    try {
      const titleMatch = entryXml.match(/<title[^>]*>([^<]+)<\/title>/);
      const versionMatch = entryXml.match(/<d:Version[^>]*>([^<]+)<\/d:Version>/);
      const descMatch = entryXml.match(/<d:Description[^>]*>([^<]*?)<\/d:Description>/);
      const summaryMatch = entryXml.match(/<summary[^>]*>([^<]*?)<\/summary>/);
      const authorMatch = entryXml.match(/<author[^>]*>[\s\S]*?<name[^>]*>([^<]+)<\/name>/);
      const downloadMatch = entryXml.match(/<d:DownloadCount[^>]*>(\d+)<\/d:DownloadCount>/);
      
      const id = titleMatch ? titleMatch[1].trim() : '';
      const version = versionMatch ? versionMatch[1] : '1.0.0';
      const desc = descMatch ? descMatch[1].trim() : (summaryMatch ? summaryMatch[1].trim() : '');
      const author = authorMatch ? authorMatch[1].trim() : 'Chocolatey Community';
      const downloads = downloadMatch ? parseInt(downloadMatch[1]) : 0;
      
      if (!id || id.length === 0) continue;
      
      // Guess category from description
      let category = 'Other';
      const descLower = desc.toLowerCase();
      if (descLower.includes('development') || descLower.includes('code') || descLower.includes('compiler')) {
        category = 'Development';
      } else if (descLower.includes('browser') || descLower.includes('firefox') || descLower.includes('chrome')) {
        category = 'Browsers';
      } else if (descLower.includes('media') || descLower.includes('audio') || descLower.includes('video') || descLower.includes('player')) {
        category = 'Media';
      } else if (descLower.includes('game') || descLower.includes('gaming')) {
        category = 'Gaming';
      } else if (descLower.includes('security') || descLower.includes('antivirus') || descLower.includes('vpn')) {
        category = 'Security';
      } else if (descLower.includes('graphic') || descLower.includes('image') || descLower.includes('photo')) {
        category = 'Graphics';
      } else if (descLower.includes('productivity') || descLower.includes('office') || descLower.includes('document')) {
        category = 'Productivity';
      } else if (descLower.includes('communication') || descLower.includes('chat') || descLower.includes('messaging')) {
        category = 'Communication';
      } else if (descLower.includes('compress') || descLower.includes('archive') || descLower.includes('zip')) {
        category = 'Utilities';
      }
      
      parsed.push({
        id: id.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        name: id,
        publisher: author,
        description: desc.substring(0, 500),
        category: category,
        tags: [id.toLowerCase()],
        icon: '🍫',
        downloads: downloads,
        sources: {
          chocolatey: { id: id, version: version }
        }
      });
    } catch (e) {
      // Skip malformed entries
      continue;
    }
  }
  
  return parsed;
}

async function main() {
  console.log('🍫 Chocolatey Package Fetcher');
  console.log('==============================\n');
  console.log(`Target: ${CACHE_FILE}\n`);
  
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const skip = page * PAGE_SIZE;
      
      try {
        const xmlData = await fetchPage(skip);
        const parsed = parseXmlPackages(xmlData);
        
        if (parsed.length === 0) {
          console.log('✓ No more packages found. Stopping.\n');
          break;
        }
        
        packages.push(...parsed);
        totalFetched += parsed.length;
        console.log(`  ✓ Fetched ${parsed.length} packages (Total: ${totalFetched})`);
        
        // Polite delay between requests
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (e) {
        console.error(`  ✗ Error on page ${page + 1}: ${e.message}`);
        if (page > 5) {
          // Only stop if we've gotten multiple pages successfully
          console.log('  Continuing with next page...\n');
        }
      }
    }
    
    if (packages.length === 0) {
      throw new Error('No packages were fetched');
    }
    
    // Sort by downloads (descending) for better UI
    packages.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    
    // Save to cache file
    const cacheDir = path.dirname(CACHE_FILE);
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }
    
    fs.writeFileSync(CACHE_FILE, JSON.stringify(packages, null, 2), 'utf8');
    
    console.log('\n✓ Success!');
    console.log(`Saved ${packages.length} packages to ${path.relative(process.cwd(), CACHE_FILE)}`);
    console.log(`Cache file size: ${(fs.statSync(CACHE_FILE).size / 1024 / 1024).toFixed(2)} MB\n`);
    
  } catch (e) {
    console.error('\n✗ Error:', e.message);
    process.exit(1);
  }
}

main();
