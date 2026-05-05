function generateScript(pkg, preferredPM){
  const wOk = pkg.sources.winget && pkg.sources.winget.id;
  const cOk = pkg.sources.chocolatey && pkg.sources.chocolatey.id;
  const wId = wOk ? pkg.sources.winget.id : null;
  const cId = cOk ? pkg.sources.chocolatey.id : null;

  if (preferredPM === 'winget' && wOk) {
    return `winget install --id ${wId} --silent --accept-source-agreements --accept-package-agreements`;
  } else if (preferredPM === 'chocolatey' && cOk) {
    return `choco install ${cId} -y`;
  } else if (wOk) {
    return `winget install --id ${wId} --silent --accept-source-agreements --accept-package-agreements`;
  } else if (cOk) {
    return `choco install ${cId} -y`;
  }
  return '';
}

function generateBatchScript(queue, defaultPM){
  let primaryList = [];
  let fallbackList = [];
  
  queue.forEach(pkg => {
    const wOk = pkg.sources.winget && pkg.sources.winget.id;
    const cOk = pkg.sources.chocolatey && pkg.sources.chocolatey.id;
    
    if (defaultPM === 'winget') {
      if (wOk) {
        primaryList.push(pkg.sources.winget.id);
      } else if (cOk) {
        fallbackList.push({ type: 'choco', id: pkg.sources.chocolatey.id });
      }
    } else if (defaultPM === 'chocolatey') {
      if (cOk) {
        primaryList.push(pkg.sources.chocolatey.id);
      } else if (wOk) {
        fallbackList.push({ type: 'winget', id: pkg.sources.winget.id });
      }
    } else {
      // No preference - try both
      if (wOk) primaryList.push(pkg.sources.winget.id);
      else if (cOk) primaryList.push(pkg.sources.chocolatey.id);
    }
  });

  let result = {
    winget: '',
    wingetCount: 0,
    choco: '',
    chocoCount: 0,
    fallbackScript: '',
    allIdsInOrder: []
  };

  // Primary installer command
  if (defaultPM === 'winget' || (defaultPM !== 'chocolatey' && primaryList.length > 0 && !primaryList[0].id)) {
    if (primaryList.length > 0) {
      const ids = primaryList.map(id => `--id ${id}`).join(' ');
      result.winget = `winget install ${ids} --silent --accept-source-agreements --accept-package-agreements`;
      result.wingetCount = primaryList.length;
      result.allIdsInOrder = primaryList;
    }
    
    // Fallback script for Chocolatey
    const chocoFallback = fallbackList.filter(item => item.type === 'choco').map(item => item.id);
    if (chocoFallback.length > 0) {
      result.choco = `choco install ${chocoFallback.join(' ')} -y`;
      result.chocoCount = chocoFallback.length;
    }
  } else if (defaultPM === 'chocolatey') {
    if (primaryList.length > 0) {
      result.choco = `choco install ${primaryList.join(' ')} -y`;
      result.chocoCount = primaryList.length;
      result.allIdsInOrder = primaryList;
    }
    
    // Fallback script for Winget
    const wingetFallback = fallbackList.filter(item => item.type === 'winget').map(item => item.id);
    if (wingetFallback.length > 0) {
      const ids = wingetFallback.map(id => `--id ${id}`).join(' ');
      result.winget = `winget install ${ids} --silent --accept-source-agreements --accept-package-agreements`;
      result.wingetCount = wingetFallback.length;
    }
  }

  // Generate combined script
  let combined = [];
  if (defaultPM === 'winget') {
    if (result.winget) combined.push(result.winget);
    if (result.choco) combined.push(result.choco);
  } else {
    if (result.choco) combined.push(result.choco);
    if (result.winget) combined.push(result.winget);
  }
  result.combinedScript = combined.join('\n');

  return result;
}
