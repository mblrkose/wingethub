// Advanced App Logic with 12,750+ Winstall Database + 11,000+ Chocolatey
const API_BASE = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'http://localhost:3000' : '';
window.ALL_PACKAGES = [];
window.CHOCOLATEY_PACKAGES = [];
window.DISPLAY_PACKAGES = [];
window.QUEUE = [];
window.STATE = { query:'', category:'all', source:'all', defaultPM:'winget', selectedPkg:null, modalPM:null };
window.PAGE_SIZE = 50;
window.CURRENT_PAGE = 1;

let CHOCO_SEARCH_RESULTS = [];
let CHOCO_IS_SEARCHING = false;
let CHOCO_LOADED = false;

// Popular IDs to float to the top
const POPULAR = ['Google.Chrome','Mozilla.Firefox','Brave.Brave','Microsoft.Edge','Microsoft.VisualStudioCode','Git.Git','OpenJS.NodeJS','Python.Python.3.12','VideoLAN.VLC','Spotify.Spotify','Discord.Discord','Valve.Steam','7zip.7zip','RARLab.WinRAR','Notepad++.Notepad++','voidtools.Everything','Docker.DockerDesktop','OBSProject.OBSStudio','Microsoft.PowerToys','SlackTechnologies.Slack','Zoom.Zoom'];

function getRank(id) {
  const idx = POPULAR.indexOf(id);
  return idx !== -1 ? idx : 9999;
}

// Fetch all Chocolatey packages from cache
async function loadChocolateyPackages() {
  if (CHOCO_LOADED) return;
  
  try {
    console.log('Loading Chocolatey packages...');
    const response = await fetch(`${API_BASE}/api/chocolatey/all`);
    const data = await response.json();
    
    if (Array.isArray(data) && data.length > 0) {
      CHOCOLATEY_PACKAGES = data;
      CHOCO_LOADED = true;
      console.log(`Loaded ${data.length} Chocolatey packages`);
      return true;
    } else {
      console.log('No cached Chocolatey packages. Attempting to refresh...');
      // Try to trigger refresh
      await fetch(`${API_BASE}/api/chocolatey/refresh`);
      return false;
    }
  } catch (e) {
    console.error('Failed to load Chocolatey packages:', e);
    return false;
  }
}

async function searchChocolateyAPI(query) {
  if (query === undefined || query === null) query = '';
  CHOCO_IS_SEARCHING = true;
  document.getElementById('grid').innerHTML = '<div class="empty"><div class="empty-icon" style="animation:spin 1s linear infinite">⚙️</div><p>Searching Chocolatey API...</p></div>';
  try {
    const path = `Search()?$skip=0&$top=50&searchTerm='${encodeURIComponent(query)}'&targetFramework=''&includePrerelease=false`;
    const r = await fetch(`${API_BASE}/choco-api/${path}`);
    const text = await r.text();
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(text, "text/xml");
    const entries = xmlDoc.getElementsByTagName("entry");
    
    CHOCO_SEARCH_RESULTS = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const mProps = entry.getElementsByTagName("m:properties")[0];
      if (!mProps) continue;
      
      const id = entry.getElementsByTagName("title")[0]?.textContent || '';
      const version = mProps.getElementsByTagName("d:Version")[0]?.textContent || '';
      const summary = entry.getElementsByTagName("summary")[0]?.textContent || '';
      const desc = mProps.getElementsByTagName("d:Description")[0]?.textContent || summary;
      const author = entry.getElementsByTagName("author")[0]?.getElementsByTagName("name")[0]?.textContent || 'Chocolatey Community';
      const iconUrl = mProps.getElementsByTagName("d:IconUrl")[0]?.textContent || '🍫';
      
      CHOCO_SEARCH_RESULTS.push({
        id: id.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        name: id,
        publisher: author,
        description: desc,
        category: 'Other',
        tags: [id],
        icon: iconUrl.startsWith('http') ? `<img src="${iconUrl}" style="width:100%;height:100%;object-fit:contain" onerror="this.outerHTML='🍫'">` : '🍫',
        sources: {
          chocolatey: { id: id, version: version }
        }
      });
    }
  } catch(e) {
    console.error("Chocolatey search failed", e);
  }
  CHOCO_IS_SEARCHING = false;
  applyFilters();
}

async function init(){
  const grid = document.getElementById('grid');
  grid.innerHTML = '<div class="empty"><div class="empty-icon" style="animation:spin 1s linear infinite">⚙️</div><p>Loading 25,000+ packages...</p></div>';
  
  try {
    // 1. Load the 12,750+ Winstall DB
    const r = await fetch('data/winstall.json');
    const rawData = await r.json();
    
    // 2. Load our custom Winget+Chocolatey mappings
    let customData = [];
    try {
      const r2 = await fetch('data/packages.json');
      customData = await r2.json();
    } catch(e){}

    let mergedMap = new Map();

    // Load Winstall data
    rawData.forEach(wp => {
      let key = wp._id.toLowerCase();
      mergedMap.set(key, {
        id: wp._id.replace(/\./g, '-').toLowerCase(),
        name: wp.name || wp._id,
        publisher: wp.publisher || 'Unknown',
        description: wp.desc || '',
        category: (wp.tags && wp.tags.length > 0) ? wp.tags[0] : 'Other',
        tags: wp.tags || [],
        icon: '📦',
        sources: {
          winget: { id: wp._id, version: wp.latestVersion || 'latest' }
        }
      });
    });

    // Merge custom mappings & custom icons
    if (Array.isArray(customData)) {
      customData.forEach(p => {
        let key = (p.sources?.winget?.id || p.id || '').toLowerCase();
        if (key && mergedMap.has(key)) {
          let existing = mergedMap.get(key);
          if (p.icon) existing.icon = p.icon;
          if (p.sources?.chocolatey) existing.sources.chocolatey = p.sources.chocolatey;
        } else if (key) {
          mergedMap.set(key, p);
        }
      });
    }
    
    ALL_PACKAGES = Array.from(mergedMap.values());
    
    // Sort by popularity then alphabetically
    ALL_PACKAGES.sort((a,b) => {
      let rA = getRank(a.sources.winget?.id || a.id);
      let rB = getRank(b.sources.winget?.id || b.id);
      if (rA !== rB) return rA - rB;
      return a.name.localeCompare(b.name);
    });
    
    // Load all Chocolatey packages asynchronously
    const chocoSuccess = await loadChocolateyPackages();
    
    // Update total count
    const totalCount = ALL_PACKAGES.length + (CHOCOLATEY_PACKAGES ? CHOCOLATEY_PACKAGES.length : 0);
    document.getElementById('statTotal').textContent = totalCount.toLocaleString() + '+';
    
    applyFilters();
    
    // If cache was empty, maybe refresh was triggered, check again in 5s
    if (!chocoSuccess) {
       setTimeout(() => {
          loadChocolateyPackages().then(() => applyFilters());
       }, 5000);
    }
    
  } catch(e) {
    console.error('Failed to load packages:', e);
    grid.innerHTML = '<div class="empty"><div class="empty-icon">❌</div><p>Failed to load packages. Please refresh.</p></div>';
  }
}

function applyFilters() {
  let p = ALL_PACKAGES.slice(); // Copy of Winget packages
  
  if(STATE.source === 'chocolatey') {
    // Show only Chocolatey packages
    p = CHOCOLATEY_PACKAGES.filter(x => x.sources.chocolatey && x.sources.chocolatey.id);
  } else if(STATE.source === 'winget') {
    // Show only Winget packages
    p = p.filter(x => x.sources.winget && x.sources.winget.id);
  } else {
    // Show all - merge Winget and Chocolatey, preferring Winget if both available
    let merged = new Map();
    
    p.forEach(pkg => {
      merged.set(pkg.id, pkg);
    });
    
    // Add Chocolatey packages that aren't already in Winget
    CHOCOLATEY_PACKAGES.forEach(pkg => {
      if (!merged.has(pkg.id)) {
        merged.set(pkg.id, pkg);
      }
    });
    
    p = Array.from(merged.values());
  }
  
  // Apply category filter
  if(STATE.category !== 'all') {
    let cLower = STATE.category.toLowerCase();
    p = p.filter(x => x.category.toLowerCase().includes(cLower) || (x.tags && x.tags.some(t => t.toLowerCase().includes(cLower))));
  }
  
  // Apply search filter
  if(STATE.query){
    const q = STATE.query.toLowerCase();
    p = p.filter(x => 
      (x.name || '').toLowerCase().includes(q) || 
      (x.publisher || '').toLowerCase().includes(q) || 
      (x.description || '').toLowerCase().includes(q) || 
      (x.sources.winget?.id || '').toLowerCase().includes(q) ||
      (x.sources.chocolatey?.id || '').toLowerCase().includes(q)
    );
    
    // Merge dynamically fetched choco packages if they aren't already there
    if (STATE.source === 'all' || STATE.source === 'chocolatey') {
      CHOCO_SEARCH_RESULTS.forEach(cp => {
         if (!p.find(existing => existing.id === cp.id)) {
            p.unshift(cp); // Put API results at the top
         } else {
            // Update existing entry with Chocolatey source if needed
            let existing = p.find(ex => ex.id === cp.id);
            if (!existing.sources.chocolatey) {
               existing.sources.chocolatey = cp.sources.chocolatey;
            }
         }
      });
    }
  }
  
  DISPLAY_PACKAGES = p;
  CURRENT_PAGE = 1;
  
  let countText = DISPLAY_PACKAGES.length.toLocaleString() + ' packages';
  if (STATE.source === 'chocolatey' && !STATE.query) {
    countText = CHOCOLATEY_PACKAGES.length.toLocaleString() + ' packages';
  }
  document.getElementById('resultsCount').textContent = countText;
  
  if (!CHOCO_IS_SEARCHING) {
    renderGridPage(true);
  }
}

function loadMore() {
  if (CURRENT_PAGE * window.PAGE_SIZE < DISPLAY_PACKAGES.length) {
    CURRENT_PAGE++;
    renderGridPage(false);
  }
}

function getPackageData(id) {
  return ALL_PACKAGES.find(x => x.id === id);
}

function hasSrc(p, s){ return p && p.sources[s] && p.sources[s].id; }

function isQueued(id){ return QUEUE.some(p => p.id === id); }

function toggleQueue(pkgStringified, e){
  if(e){ e.stopPropagation(); }
  const pkg = JSON.parse(decodeURIComponent(pkgStringified));
  
  if(isQueued(pkg.id)){
    QUEUE = QUEUE.filter(p => p.id !== pkg.id);
  } else {
    QUEUE.push(pkg);
  }
  updateQueueBar();
  const btn = document.getElementById('add-' + pkg.id);
  if(btn){
    btn.textContent = isQueued(pkg.id) ? '✓' : '+';
    btn.classList.toggle('queued', isQueued(pkg.id));
    btn.title = isQueued(pkg.id) ? 'Remove from queue' : 'Add to queue';
  }
}

function updateQueueBar(){
  const bar = document.getElementById('queueBar');
  if(QUEUE.length === 0){ bar.classList.remove('visible'); return; }
  bar.classList.add('visible');
  document.getElementById('queueCount').textContent = QUEUE.length + ' package' + (QUEUE.length !== 1 ? 's' : '') + ' selected';
  document.getElementById('queueNames').textContent = QUEUE.map(p => p.name).join(', ');
}

function clearQueue(){
  QUEUE = [];
  updateQueueBar();
  applyFilters(); // re-render to clear checks
}

function openBatchModal(){
  if(!QUEUE.length) return;
  STATE.selectedPkg = null;
  renderBatchModal();
  document.getElementById('overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(){
  document.getElementById('overlay').classList.remove('open');
  document.body.style.overflow = '';
}

document.addEventListener('DOMContentLoaded', ()=>{
  init();
  
  let debounce;
  document.getElementById('searchInput').addEventListener('input', e => { 
    clearTimeout(debounce);
    debounce = setTimeout(() => { 
      STATE.query = e.target.value.trim(); 
      if (STATE.query.length >= 3 && (STATE.source === 'all' || STATE.source === 'chocolatey')) {
        searchChocolateyAPI(STATE.query);
      } else {
        if (STATE.query.length === 0) CHOCO_SEARCH_RESULTS = [];
        applyFilters(); 
      }
    }, 500);
  });
  
  document.getElementById('defaultPM').addEventListener('change', e => { STATE.defaultPM = e.target.value; });
  
  document.querySelectorAll('.chip[data-source]').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('.chip[data-source]').forEach(x => x.classList.remove('active'));
    c.classList.add('active'); 
    STATE.source = c.dataset.source; 
    CHOCO_SEARCH_RESULTS = []; // clear choco results to fetch top 50 if chocolatey is clicked
    applyFilters();
  }));
  
  document.querySelectorAll('.chip[data-cat]').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('.chip[data-cat]').forEach(x => x.classList.remove('active'));
    c.classList.add('active'); STATE.category = c.dataset.cat; applyFilters();
  }));
  
  document.getElementById('overlay').addEventListener('click', e => { if(e.target === document.getElementById('overlay')) closeModal(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape') closeModal(); });
});
