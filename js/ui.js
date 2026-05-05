function renderGridPage(clearFirst = true){
  const grid = document.getElementById('grid');
  if (clearFirst) grid.innerHTML = '';
  
  if(!DISPLAY_PACKAGES.length && clearFirst){
    grid.innerHTML = '<div class="empty"><div class="empty-icon">📭</div><p>No packages match your filters.</p></div>';
    return;
  }
  
  const start = (window.CURRENT_PAGE - 1) * window.PAGE_SIZE;
  const end = start + window.PAGE_SIZE;
  const pageItems = DISPLAY_PACKAGES.slice(start, end);
  
  const html = pageItems.map(p => {
    const w = hasSrc(p,'winget'), c = hasSrc(p,'chocolatey'), q = isQueued(p.id);
    const pStr = encodeURIComponent(JSON.stringify(p)).replace(/'/g, "%27");
    // Provide a default icon if missing
    let icon = p.icon || '📦';
    if(p.category === 'Other') icon = '🖥️'; // generic app icon
    
    return `<div class="card" onclick="openSingle('${pStr}')">
      <div class="card-top">
        <div class="card-icon">${icon}</div>
        <button class="card-add ${q?'queued':''}" id="add-${p.id}" title="${q?'Remove from queue':'Add to queue'}" onclick="toggleQueue('${pStr}',event)">${q?'✓':'+'}</button>
      </div>
      <div class="card-name">${p.name}</div>
      <div class="card-publisher">${p.publisher}</div>
      <div class="card-desc">${p.description}</div>
      <div class="card-badges">
        ${w?'<span class="badge badge-winget">Winget</span>':''}
        ${c?'<span class="badge badge-choco">Chocolatey</span>':''}
      </div>
    </div>`;
  }).join('');
  
  if (clearFirst) {
    grid.innerHTML = html;
  } else {
    grid.insertAdjacentHTML('beforeend', html);
  }
  
  // Setup intersection observer for infinite scroll
  setupScrollObserver();
}

let scrollObserver;
function setupScrollObserver() {
  if (scrollObserver) scrollObserver.disconnect();
  
  const cards = document.querySelectorAll('.card');
  if (cards.length === 0) return;
  
  const lastCard = cards[cards.length - 1];
  
  scrollObserver = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) {
      scrollObserver.disconnect();
      window.loadMore(); // from app.js
    }
  }, { rootMargin: '200px' });
  
  scrollObserver.observe(lastCard);
}

function openSingle(pkgStr){
  const p = JSON.parse(decodeURIComponent(pkgStr));
  STATE.selectedPkg = p;
  STATE.modalPM = hasSrc(p, STATE.defaultPM) ? STATE.defaultPM : (hasSrc(p,'winget')?'winget':'chocolatey');
  renderSingleModal(p);
  document.getElementById('overlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function renderSingleModal(p){
  const m = document.getElementById('modal');
  const w = hasSrc(p,'winget'), c = hasSrc(p,'chocolatey');
  const q = isQueued(p.id);
  const pStr = encodeURIComponent(JSON.stringify(p)).replace(/'/g, "%27");
  let icon = p.icon || '📦';
  if(p.category === 'Other') icon = '🖥️';
  
  m.innerHTML = `
  <div class="modal-head">
    <div class="modal-icon">${icon}</div>
    <div>
      <div class="modal-name">${p.name}</div>
      <div class="modal-pub">${p.publisher} · ${p.category}</div>
    </div>
    <button class="modal-close" onclick="closeModal()">✕</button>
  </div>
  <div class="modal-body">
    <p class="modal-desc">${p.description}</p>
    <div class="sect">
      <div class="sect-title">Sources</div>
      <div class="src-row">
        <div class="src-left">
          <span class="badge badge-winget">Winget</span>
          ${w?`<div><div class="src-pkg">${p.sources.winget.id}</div><div class="src-ver">v${p.sources.winget.version}</div></div>`:'<span class="src-na">Not available</span>'}
        </div>
        <span class="src-check" style="color:${w?'var(--success)':'var(--error)'}">${w?'✓':'✗'}</span>
      </div>
      <div class="src-row">
        <div class="src-left">
          <span class="badge badge-choco">Chocolatey</span>
          ${c?`<div><div class="src-pkg">${p.sources.chocolatey.id}</div><div class="src-ver">v${p.sources.chocolatey.version}</div></div>`:'<span class="src-na">Not available</span>'}
        </div>
        <span class="src-check" style="color:${c?'var(--success)':'var(--error)'}">${c?'✓':'✗'}</span>
      </div>
    </div>
    <div class="sect">
      <div class="sect-title">Install with</div>
      <div class="pm-btns">
        <button class="pm-btn ${STATE.modalPM==='winget'?'sel':''}" onclick="setModalPM('winget')" ${!w?'disabled':''}>${w?'🪟':'🚫'} Winget</button>
        <button class="pm-btn ${STATE.modalPM==='chocolatey'?'sel':''}" onclick="setModalPM('chocolatey')" ${!c?'disabled':''}>${c?'🍫':'🚫'} Chocolatey</button>
      </div>
    </div>
    <div class="sect">
      <div class="sect-title">Install Command</div>
      <div class="script-box">
        <div class="script-bar"><span class="script-lang">Terminal (PowerShell/CMD)</span><button class="copy-btn" id="copyBtn" onclick="copyText('scriptCode')">Copy</button></div>
        <pre class="script-pre" id="scriptCode">${generateScript(p, STATE.modalPM)}</pre>
      </div>
    </div>
    <button class="add-modal-btn ${q?'added':''}" onclick="toggleQueueFromModal('${pStr}')">${q?'✓ Added to Queue':'+ Add to Install Queue'}</button>
  </div>`;
}

function setModalPM(pm){
  STATE.modalPM = pm;
  if(STATE.selectedPkg) renderSingleModal(STATE.selectedPkg);
}

function toggleQueueFromModal(pStr){
  toggleQueue(pStr);
  if(STATE.selectedPkg) renderSingleModal(STATE.selectedPkg);
}

function renderBatchModal(){
  const m = document.getElementById('modal');
  const pm = STATE.defaultPM;
  
  const scripts = generateBatchScript(QUEUE, pm);
  
  m.innerHTML = `
  <div class="modal-head">
    <div class="modal-icon">📥</div>
    <div>
      <div class="modal-name">Batch Install</div>
      <div class="modal-pub">${QUEUE.length} package${QUEUE.length!==1?'s':''} · Priority: ${pm}</div>
    </div>
    <button class="modal-close" onclick="closeModal()">✕</button>
  </div>
  <div class="modal-body">
    <div class="sect">
      <div class="sect-title">Selected Packages</div>
      <div class="batch-info">${QUEUE.map(p=>{
        let icon = p.icon || '📦';
        if(p.category === 'Other') icon = '🖥️';
        return `<div class="batch-pkg">
          <span>${icon}</span>
          <span class="batch-pkg-name">${p.name}</span>
          <span class="badge ${hasSrc(p,'winget')?'badge-winget':'badge-choco'}">${hasSrc(p,pm)?pm:(hasSrc(p,'winget')?'winget':'choco')}</span>
          <button class="batch-remove" onclick="removeBatchPkg('${p.id}')">✕</button>
        </div>`
      }).join('')}</div>
    </div>
    
    ${scripts.combinedScript ? `
    <div class="sect">
      <div class="sect-title">Unified Script (All Apps)</div>
      <p class="sect-info" style="font-size:0.75rem; color:var(--dim); margin-bottom:8px;">Run this single command to install everything in your queue.</p>
      <div class="script-box" style="border-color:var(--accent);">
        <div class="script-bar" style="background:rgba(99,102,241,0.2);"><span class="script-lang" style="color:var(--accent);">Combined Command</span><button class="copy-btn" id="copyBtnCombined" onclick="copyText('batchCodeCombined','copyBtnCombined')">Copy</button></div>
        <pre class="script-pre" id="batchCodeCombined" style="color:var(--text); font-weight:600;">${scripts.combinedScript}</pre>
      </div>
    </div>` : ''}

    ${scripts.winget ? `
    <div class="sect">
      <div class="sect-title">Winget Command (${scripts.wingetCount} apps)</div>
      <p class="sect-info" style="font-size:0.75rem; color:var(--dim); margin-bottom:8px;">${pm==='winget'?'Primary installer command.':'Secondary installer (fallback) command.'}</p>
      <div class="script-box">
        <div class="script-bar"><span class="script-lang">Terminal</span><button class="copy-btn" id="copyBtnW" onclick="copyText('batchCodeW','copyBtnW')">Copy</button></div>
        <pre class="script-pre" id="batchCodeW">${scripts.winget}</pre>
      </div>
    </div>` : ''}
    
    ${scripts.choco ? `
    <div class="sect">
      <div class="sect-title">Chocolatey Command (${scripts.chocoCount} apps)</div>
      <p class="sect-info" style="font-size:0.75rem; color:var(--dim); margin-bottom:8px;">${pm==='chocolatey'?'Primary installer command.':'Secondary installer (fallback) command.'}</p>
      <div class="script-box">
        <div class="script-bar"><span class="script-lang">Terminal (Admin)</span><button class="copy-btn" id="copyBtnC" onclick="copyText('batchCodeC','copyBtnC')">Copy</button></div>
        <pre class="script-pre" id="batchCodeC">${scripts.choco}</pre>
      </div>
    </div>` : ''}
  </div>`;
}

function removeBatchPkg(id){
  QUEUE = QUEUE.filter(p=>p.id!==id);
  updateQueueBar();
  if(QUEUE.length === 0){ closeModal(); window.applyFilters(); return; }
  renderBatchModal();
  window.applyFilters(); // refresh grid checks
}

function copyText(elId, btnId = 'copyBtn'){
  const text = document.getElementById(elId).textContent;
  navigator.clipboard.writeText(text).then(()=>{
    const btn = document.getElementById(btnId);
    if(btn){btn.textContent='Copied!';btn.classList.add('ok');setTimeout(()=>{btn.textContent='Copy';btn.classList.remove('ok');},2000);}
    showToast('Copied to clipboard');
  });
}

function showToast(msg){
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), 2500);
}
