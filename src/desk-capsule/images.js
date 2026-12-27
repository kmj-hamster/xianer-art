// 图片独立保存在本页面的 IndexedDB，按尺寸区分，不与 Steam 工具共用数据。
export async function createImageTools(canvas, redraw, onChange = () => {}) {
  const $ = id => document.getElementById(id);
  const stage = $('stage'), box = $('layer-box'), wrap = $('canvas-wrap');
  let db, size, state = { screen: null, layers: [] }, selected, busy = false, storageFailed = false, writeQueue = Promise.resolve();
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('xianer-art.desk-capsule.images.v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('sizes');
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('存储被占用'));
    });
  } catch (error) { console.error(error); storageFailed = true; }
  function tx(mode, action) {
    return new Promise((resolve, reject) => {
      const t = db.transaction('sizes', mode), req = action(t.objectStore('sizes'));
      t.oncomplete = () => resolve(req?.result); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  }
  function serial() {
    return { screen: state.screen && { name: state.screen.name, blob: state.screen.blob }, layers: state.layers.map(({ image, ...rest }) => rest) };
  }
  function persist(silent = false) {
    if (!silent) onChange();
    if (!db || !size) return;
    const id = size, record = serial();
    writeQueue = writeQueue.then(() => tx('readwrite', store => store.put(record, id))).catch(error => { console.error(error); storageFailed = true; $('screen-name').textContent = '图片保存失败，请检查浏览器存储空间。'; });
  }
  async function decode(blob) {
    const url = URL.createObjectURL(blob);
    try { const image = new Image(); image.src = url; await image.decode(); return image; }
    finally { URL.revokeObjectURL(url); }
  }
  async function selectSize(id) {
    busy = true; $('image-tools').setAttribute('aria-disabled', 'true');
    try {
      await writeQueue;
      const saved = db ? await tx('readonly', store => store.get(id)) : null;
      const screen = saved?.screen ? { ...saved.screen, image: await decode(saved.screen.blob) } : null;
      const layers = await Promise.all((saved?.layers || []).map(async item => ({ ...item, image: await decode(item.blob) })));
      size = id; state = { screen, layers }; selected = layers.at(-1)?.id;
      updateUI();
    } catch (error) { console.error(error); throw new Error('图片读取失败，未切换尺寸'); }
    finally { busy = false; $('image-tools').removeAttribute('aria-disabled'); }
  }
  async function add(files, screen = false) {
    if (busy || !size) return;
    const id = size; busy = true;
    try {
      const items = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        items.push({ id: crypto.randomUUID(), name: file.name, blob: file, image: await decode(file), x: .5, y: .5, width: .5, opacity: 1, visible: true, mirror: false, glowOn: false, glowStrength: .55, glowRadius: 12 });
        if (screen) break;
      }
      if (!items.length) { alert('请选择有效的图片文件。'); return; }
      if (id !== size) return;
      if (screen) state.screen = items[0]; else { state.layers.push(...items); selected = items.at(-1).id; }
      persist(); updateUI(); redraw(screen);
    } catch (e) { console.error(e); alert('图片无法读取，请尝试其他图片。'); }
    finally { busy = false; }
  }
  const current = () => state.layers.find(layer => layer.id === selected);
  function bounds(layer) {
    const w = layer.width * canvas.width, h = w * layer.image.height / layer.image.width;
    return { x: layer.x * canvas.width - w / 2, y: layer.y * canvas.height - h / 2, w, h };
  }
  function updateBox() {
    const item = current(); box.hidden = !item?.visible || canvas.hidden;
    if (box.hidden) return;
    const b = bounds(item);
    Object.assign(box.style, { left: `${b.x / canvas.width * 100}%`, top: `${b.y / canvas.height * 100}%`, width: `${b.w / canvas.width * 100}%`, height: `${b.h / canvas.height * 100}%` });
  }
  function draw() {
    const g = canvas.getContext('2d');
    for (const item of state.layers) {
      if (!item.visible) continue;
      const b = bounds(item);
      const drawLayer = (ctx) => { ctx.translate(b.x + b.w / 2, b.y + b.h / 2); if (item.mirror) ctx.scale(-1, 1); ctx.drawImage(item.image, -b.w / 2, -b.h / 2, b.w, b.h); };
      if (item.glowOn && item.glowStrength > 0) {
        const temp = document.createElement('canvas'); temp.width = canvas.width; temp.height = canvas.height;
        drawLayer(temp.getContext('2d')); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = item.opacity * item.glowStrength; g.filter = `blur(${item.glowRadius}px)`; g.drawImage(temp, 0, 0); g.restore();
      }
      g.save(); g.globalAlpha = item.opacity; drawLayer(g); g.restore();
    }
    updateBox();
  }
  function updateUI() {
    $('screen-name').textContent = storageFailed ? '图片存储不可用或保存失败，刷新后可能丢失。' : state.screen ? state.screen.name : '使用原始屏幕画面';
    const list = $('layer-list'); list.replaceChildren();
    for (const [index, layer] of state.layers.entries()) {
      const detail = document.createElement('details'); detail.className = 'image-layer'; detail.open = layer.id === selected;
      const summary = document.createElement('summary'), name = document.createElement('span'), eye = document.createElement('button');
      name.textContent = layer.name; eye.type = 'button'; eye.textContent = layer.visible ? '◉' : '⊘'; eye.title = layer.visible ? '隐藏图片' : '显示图片'; eye.setAttribute('aria-label', eye.title);
      eye.onclick = e => { e.preventDefault(); e.stopPropagation(); layer.visible = !layer.visible; persist(); updateUI(); redraw(false); };
      summary.onclick = () => { selected = layer.id; updateBox(); };
      summary.append(name, eye); detail.append(summary);
      for (const [key, text, min, max, step, unit] of [['opacity','不透明度',0,1,.01,'%'],['glowStrength','泛光强度',0,1,.05,'%'],['glowRadius','泛光范围',0,80,1,'px']]) {
        const row = document.createElement('label'), input = document.createElement('input'), value = document.createElement('output');
        row.append(text, input, value); Object.assign(input, { type:'range', min, max, step, value:layer[key] });
        const fmt = () => value.textContent = unit === '%' ? `${Math.round(input.value * 100)}%` : `${input.value}px`;
        fmt(); input.oninput = () => { layer[key] = Number(input.value); selected = layer.id; fmt(); persist(); redraw(false); }; detail.append(row);
      }
      for (const [key, text] of [['glowOn','图片泛光'],['mirror','左右镜像']]) {
        const label = document.createElement('label'), input = document.createElement('input'); label.className = 'toggle-row'; input.type = 'checkbox'; input.checked = layer[key]; label.append(input, text);
        input.onchange = () => { layer[key] = input.checked; selected = layer.id; persist(); redraw(false); }; detail.append(label);
      }
      for (const [label, offset] of [['下移图层',-1],['上移图层',1]]) {
        const button = document.createElement('button'); button.type='button'; button.textContent=label; button.disabled = index + offset < 0 || index + offset >= state.layers.length;
        button.onclick=() => { [state.layers[index],state.layers[index+offset]]=[state.layers[index+offset],state.layers[index]]; selected=layer.id; persist(); updateUI(); redraw(false); }; detail.append(button);
      }
      const remove = document.createElement('button'); remove.type='button'; remove.textContent='移除图片'; remove.onclick=() => { state.layers.splice(index,1); if (selected === layer.id) selected=state.layers.at(-1)?.id; persist(); updateUI(); redraw(false); }; detail.append(remove); list.append(detail);
    }
    updateBox();
  }
  $('screen-file').onchange = e => { const files = [...e.target.files]; e.target.value=''; if (files.length) add(files, true); };
  $('layer-file').onchange = e => { const files = [...e.target.files]; e.target.value=''; if (files.length) add(files); };
  $('screen-remove').onclick = () => { state.screen = null; persist(); updateUI(); redraw(true); };
  function drop(target, screen) {
    for (const type of ['dragenter','dragover']) target.addEventListener(type, e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); target.classList.add('dragover'); } });
    for (const type of ['dragleave','drop']) target.addEventListener(type, e => { e.preventDefault(); e.stopPropagation(); target.classList.remove('dragover'); });
    target.addEventListener('drop', e => { if (e.dataTransfer.files.length) add([...e.dataTransfer.files], screen); });
  }
  drop($('screen-drop'), true); drop(stage, false);
  let timer, px, py;
  wrap.addEventListener('pointermove', e => { if (px === e.clientX && py === e.clientY) return; px=e.clientX; py=e.clientY; box.classList.add('active'); clearTimeout(timer); timer=setTimeout(()=>box.classList.remove('active'),1200); });
  wrap.addEventListener('pointerleave', () => { clearTimeout(timer); box.classList.remove('active'); px=py=undefined; });
  function startDrag(e, resizing) {
    const layer = current(); if (!layer?.visible || busy || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation(); const target = e.currentTarget, rect = canvas.getBoundingClientRect(), id=size;
    const sx=e.clientX, sy=e.clientY, x=layer.x, y=layer.y, width=layer.width;
    const cx=rect.left+x*rect.width, cy=rect.top+y*rect.height, dist=Math.max(1, Math.hypot(sx-cx,sy-cy));
    target.setPointerCapture(e.pointerId); box.classList.add('dragging');
    const move = ev => { if (size !== id) return; if (resizing) layer.width=Math.max(.03,Math.min(8,width*Math.hypot(ev.clientX-cx,ev.clientY-cy)/dist)); else { layer.x=x+(ev.clientX-sx)/rect.width; layer.y=y+(ev.clientY-sy)/rect.height; } redraw(false); };
    const end = () => { persist(); box.classList.remove('dragging'); target.removeEventListener('pointermove',move); target.removeEventListener('pointerup',end); target.removeEventListener('pointercancel',end); target.removeEventListener('lostpointercapture',end); };
    target.addEventListener('pointermove',move); target.addEventListener('pointerup',end); target.addEventListener('pointercancel',end); target.addEventListener('lostpointercapture',end);
  }
  canvas.addEventListener('pointerdown', e => startDrag(e,false)); $('layer-resize').addEventListener('pointerdown', e => startDrag(e,true));
  function snapshot() {
    return { screen: state.screen ? { ...state.screen } : null, layers: state.layers.map(layer => ({ ...layer })) };
  }
  function applySnapshot(value) {
    state = { screen: value.screen ? { ...value.screen } : null, layers: value.layers.map(layer => ({ ...layer })) };
    selected = state.layers.at(-1)?.id;
    persist(true); updateUI();
  }
  async function saveScheme(schemeId, settings) {
    await writeQueue;
    if (!db || storageFailed) throw new Error('图片存储不可用');
    await tx('readwrite', store => store.put({ settings, images: serial() }, `scheme:${size}:${schemeId}`));
  }
  async function loadScheme(schemeId) {
    await writeQueue;
    if (!db || storageFailed) throw new Error('图片存储不可用');
    const record = await tx('readonly', store => store.get(`scheme:${size}:${schemeId}`));
    if (!record) throw new Error('未找到方案');
    const screen = record.images.screen ? { ...record.images.screen, image: await decode(record.images.screen.blob) } : null;
    const layers = await Promise.all(record.images.layers.map(async layer => ({ ...layer, image: await decode(layer.blob) })));
    return { settings: record.settings, images: { screen, layers } };
  }
  async function syncTargets(targets) {
    await writeQueue;
    if (!db || storageFailed || busy) throw new Error('图片存储不可用或图片正在加载');
    const images = serial();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('sizes', 'readwrite'), store = transaction.objectStore('sizes');
      for (const target of targets) {
        store.put(images, target.size);
        store.put({ settings: target.settings, images }, `scheme:${target.size}:${target.schemeId}`);
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('同步中断'));
    });
  }
  return { selectSize, draw, snapshot, applySnapshot, saveScheme, loadScheme, syncTargets, get busy() { return busy; }, get screenImage() { return state.screen?.image || null; } };
}
