const status = document.querySelector('#status');
const relevant = name => name.startsWith('xianer-art.') || name.startsWith('xianer.');
const req = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const done = tx => new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || Error('数据库事务中断')); });
async function encode(value) {
  if (value instanceof Blob) {
    const data = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(value); });
    return { __xianerBlob: true, data, name: value instanceof File ? value.name : null, modified: value instanceof File ? value.lastModified : null };
  }
  if (Array.isArray(value)) return Promise.all(value.map(encode));
  if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await encode(v)])));
  return value;
}
async function decode(value) {
  if (value && value.__xianerBlob === true) { const blob = await (await fetch(value.data)).blob(); return value.name ? new File([blob], value.name, { type: blob.type, lastModified: value.modified }) : blob; }
  if (Array.isArray(value)) return Promise.all(value.map(decode));
  if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k,v]) => [k, await decode(v)])));
  return value;
}
async function exportData() {
  if (!indexedDB.databases) throw Error('当前浏览器不支持列出本地数据库，请使用 Chrome。');
  const local = Object.fromEntries(Object.keys(localStorage).filter(relevant).map(k => [k, localStorage.getItem(k)]));
  const databases = [];
  for (const item of (await indexedDB.databases()).filter(d => relevant(d.name || ''))) {
    const db = await req(indexedDB.open(item.name)); const stores = [];
    try {
      for (const name of db.objectStoreNames) {
        const tx = db.transaction(name, 'readonly'), store = tx.objectStore(name), finished = done(tx);
        const [keys, values] = await Promise.all([req(store.getAllKeys()), req(store.getAll())]); await finished;
        stores.push({ name, keyPath: store.keyPath, autoIncrement: store.autoIncrement, records: await Promise.all(keys.map(async (key, i) => ({ key: await encode(key), value: await encode(values[i]) }))) });
      }
      databases.push({ name: db.name, version: db.version, stores });
    } finally { db.close(); }
  }
  return { format: 'xianer-workbench-backup', version: 1, created: new Date().toISOString(), origin: location.origin, local, databases };
}
async function restoreData(data) {
  if (data.format !== 'xianer-workbench-backup' || data.version !== 1 || !Array.isArray(data.databases) || !data.local || Object.keys(data.local).some(k => !relevant(k)) || data.databases.some(d => !relevant(d.name))) throw Error('这不是有效的工作台备份文件。');
  for (const item of data.databases) {
    const open = indexedDB.open(item.name, item.version);
    open.onupgradeneeded = () => { const db = open.result; for (const s of item.stores) if (!db.objectStoreNames.contains(s.name)) db.createObjectStore(s.name, { keyPath: s.keyPath, autoIncrement: s.autoIncrement }); };
    const db = await req(open);
    try {
      for (const storeData of item.stores) {
        const entries = await Promise.all(storeData.records.map(async r => ({ key: await decode(r.key), value: await decode(r.value) })));
        const tx = db.transaction(storeData.name, 'readwrite'), store = tx.objectStore(storeData.name), finished = done(tx);
        for (const entry of entries) { if (store.keyPath === null) store.put(entry.value, entry.key); else store.put(entry.value); }
        await finished;
      }
    } finally { db.close(); }
  }
  for (const [key, value] of Object.entries(data.local)) localStorage.setItem(key, value);
}
document.querySelector('#export').onclick = async () => {
  try { status.textContent = '正在整理方案和图片，请稍候……'; const data = await exportData(); const file = new Blob([JSON.stringify(data)], { type: 'application/json' }); const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = '仙儿工作台-方案图片备份.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); status.textContent = `导出完成：${Object.keys(data.local).length} 项设置，${data.databases.length} 个图片和方案数据库，${(file.size / 1048576).toFixed(1)} MB。`; }
  catch (error) { console.error(error); status.textContent = `导出失败：${error.message}`; }
};
document.querySelector('#import').onchange = async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  if (!confirm('导入会覆盖此浏览器中备份所包含的同名方案和图片。请确保已备份原有数据，确定继续吗？')) return;
  try { status.textContent = '正在导入，请关闭其他工作台标签页并稍候……'; await restoreData(JSON.parse(await file.text())); status.textContent = '导入完成，请刷新工作台页面。'; }
  catch (error) { console.error(error); status.textContent = `导入未完成：${error.message}。部分数据可能已写入，请检查。`; }
};
