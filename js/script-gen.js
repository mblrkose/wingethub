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
  let wList = [];
  let cList = [];
  
  queue.forEach(pkg => {
    const wOk = pkg.sources.winget && pkg.sources.winget.id;
    const cOk = pkg.sources.chocolatey && pkg.sources.chocolatey.id;
    
    if (defaultPM === 'winget') {
      if (wOk) wList.push(pkg.sources.winget.id);
      else if (cOk) cList.push(pkg.sources.chocolatey.id);
    } else {
      if (cOk) cList.push(pkg.sources.chocolatey.id);
      else if (wOk) wList.push(pkg.sources.winget.id);
    }
  });

  let wingetCmd = '';
  if (wList.length > 0) {
    const ids = wList.map(id => `--id ${id}`).join(' ');
    wingetCmd = `winget install ${ids} --silent --accept-source-agreements --accept-package-agreements`;
  }

  let chocoCmd = '';
  if (cList.length > 0) {
    const ids = cList.join(' ');
    chocoCmd = `choco install ${ids} -y`;
  }

  return {
    winget: wingetCmd,
    wingetCount: wList.length,
    choco: chocoCmd,
    chocoCount: cList.length
  };
}
