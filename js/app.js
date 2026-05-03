// Advanced App Logic with 12,750+ Winstall Database
window.ALL_PACKAGES = [];
window.DISPLAY_PACKAGES = [];
window.QUEUE = [];
window.STATE = { query:'', category:'all', source:'all', defaultPM:'winget', selectedPkg:null, modalPM:null };
window.PAGE_SIZE = 50;
window.CURRENT_PAGE = 1;

let CHOCO_SEARCH_RESULTS = [];
let CHOCO_IS_SEARCHING = false;

// Popular IDs to float to the top
const POPULAR = ['Google.Chrome','Mozilla.Firefox','Brave.Brave','Microsoft.Edge','Microsoft.VisualStudioCode','Git.Git','OpenJS.NodeJS','Python.Python.3.12','VideoLAN.VLC','Spotify.Spotify','Discord.Discord','Valve.Steam','7zip.7zip','RARLab.WinRAR','Notepad++.Notepad++','voidtools.Everything','Docker.DockerDesktop','OBSProject.OBSStudio','Microsoft.PowerToys','SlackTechnologies.Slack','Zoom.Zoom'];

function getRank(id) {
  const idx = POPULAR.indexOf(id);
  return idx !== -1 ? idx : 9999;
}

async function searchChocolateyAPI(query) {
  if (query === undefined || query === null) query = '';
  CHOCO_IS_SEARCHING = true;
  document.getElementById('grid').innerHTML = '<div class="empty"><div class="empty-icon" style="animation:spin 1s linear infinite">⚙️</div><p>Searching Chocolatey API...</p></div>';
  try {
    const url = `https://community.chocolatey.org/api/v2/Search()?$skip=0&$top=50&searchTerm='${encodeURIComponent(query)}'&targetFramework=''&includePrerelease=false`;
    const r = await fetch('/proxy?url=' + encodeURIComponent(url));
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
        id: id.toLowerCase().replace(/\./g, '-'),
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
  grid.innerHTML = '<div class="empty"><div class="empty-icon" style="animation:spin 1s linear infinite">⚙️</div><p>Loading 12,000+ packages...</p></div>';
  
  try {
    // 1. Load the 12,750+ Winstall DB
    const r = await fetch('data/winstall.json');
    const rawData = await r.json();
    
    // 2. Load our Chocolatey fallbacks
    let chocoData = [];
    try {
      const r2 = await fetch('data/packages.json');
      chocoData = await r2.json();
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

    // Merge Choco fallbacks & custom icons
    chocoData.forEach(p => {
      let key = (p.sources.winget?.id || p.id).toLowerCase();
      if (mergedMap.has(key)) {
        let existing = mergedMap.get(key);
        existing.icon = p.icon;
        if(p.sources.chocolatey) existing.sources.chocolatey = p.sources.chocolatey;
      } else {
        mergedMap.set(key, p);
      }
    });
    
    ALL_PACKAGES = Array.from(mergedMap.values());
    
    // Sort by popularity then alphabetically
    ALL_PACKAGES.sort((a,b) => {
      let rA = getRank(a.sources.winget?.id);
      let rB = getRank(b.sources.winget?.id);
      if (rA !== rB) return rA - rB;
      return a.name.localeCompare(b.name);
    });
    
    document.getElementById('statTotal').textContent = ALL_PACKAGES.length.toLocaleString();
    applyFilters();
    
  } catch(e) {
    console.error('Failed to load packages:', e);
    grid.innerHTML = '<div class="empty"><div class="empty-icon">❌</div><p>Failed to load packages. Please refresh.</p></div>';
  }
}

function applyFilters() {
  let p = ALL_PACKAGES;
  
  if(STATE.source === 'winget')     p = p.filter(x => x.sources.winget && x.sources.winget.id);
  if(STATE.source === 'chocolatey') p = p.filter(x => x.sources.chocolatey && x.sources.chocolatey.id);
  if(STATE.category !== 'all') {
    // Basic fuzzy category match (since Winstall uses random tags)
    let cLower = STATE.category.toLowerCase();
    p = p.filter(x => x.category.toLowerCase().includes(cLower) || (x.tags && x.tags.some(t => t.toLowerCase().includes(cLower))));
  }
  
  if(STATE.query){
    const q = STATE.query.toLowerCase();
    p = p.filter(x => (x.name+x.publisher+x.description+(x.sources.winget?.id||'')).toLowerCase().includes(q));
    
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
  } else if (STATE.source === 'chocolatey') {
    // If exploring chocolatey without query, append dynamic results as well
    if (CHOCO_SEARCH_RESULTS.length === 0 && !CHOCO_IS_SEARCHING) {
       searchChocolateyAPI('');
       return; // searchChocolateyAPI will call applyFilters again
    }
    CHOCO_SEARCH_RESULTS.forEach(cp => {
       if (!p.find(existing => existing.id === cp.id)) {
          p.push(cp);
       }
    });
  }
  
  DISPLAY_PACKAGES = p;
  CURRENT_PAGE = 1;
  
  let countText = DISPLAY_PACKAGES.length.toLocaleString() + ' packages';
  if (STATE.source === 'chocolatey' && !STATE.query) {
    countText = '11,000+ packages (Showing top ' + DISPLAY_PACKAGES.length + ')';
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
