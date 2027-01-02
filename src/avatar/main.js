import '../styles/tokens.css';
import './style.css';
import { COLORS, BACKGROUNDS } from '../steam/compose.js';
import { silhouetteFromAlpha } from './silhouette.js';

const files = import.meta.glob('../../设计师素材/头像/1088px/*.png', { eager: true, query: '?url', import: 'default' });
const gameFiles = import.meta.glob('../../设计师素材/头像/游戏实装黑底1088px/*.png', { eager: true, query: '?url', import: 'default' });
const portraitName = path => path.split('/').pop().replace(/\.png$/, '').replace(/^\d+-/, '');
const portraits = [...Object.entries(files).map(([path, url]) => ({ name: portraitName(path), url, blackBackground: false })),
  ...Object.entries(gameFiles).map(([path, url]) => ({ name: `${portraitName(path)}（游戏黑底）`, url, blackBackground: true }))].sort((a,b) => a.name.localeCompare(b.name, 'zh-CN'));
const palette = { ...COLORS, ...BACKGROUNDS, black: '#000000' };
const colorNames = { red: '红', 'red-hot': '亮红', 'red-dim': '暗红', 'red-dim-ui': '界面红', 'red-low': '深红', 'red-faint': '微红', body: '暖米色', lamp: '琥珀', white: '暖白', screen: '屏幕底色', paper: '阅读底色', black: '黑' };
const colorOptions = Object.entries(palette).map(([key, value]) => `<option value="${key}">${colorNames[key] || key} · ${value}</option>`).join('');
const key = 'xianer-art.avatar.v1';
const defaults = { portrait: '陈雪', mirror: false, portraitScale: 1, portraitX: 0, portraitY: 0, border: 'single', borderColor: 'red', borderWidth: 12, radius: 0, background: 'solid', backgroundScope: 'all', backgroundColor: 'red-low', backgroundOpacity: .5, dashSize: 10, stripeAngle: 45, stripeWidth: 8, stripeSpacing: 32, output: 1088 };
let settings;
try { settings = { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { settings = { ...defaults }; }
if (!portraits.some(p => p.name === settings.portrait)) settings.portrait = portraits[0]?.name || '';
const app = document.getElementById('app');
app.innerHTML = `
  <aside>
    <h1>头像编辑</h1><a class="back" href="./index.html">← 回工作台</a>
    <details open><summary>角色</summary>
      <label><span>选择角色</span><select data-k="portrait"></select></label>
      <label class="check"><input type="checkbox" data-k="mirror">左右镜像</label>
      <label><span>角色大小</span><input type="range" data-k="portraitScale" min="0.3" max="2" step="0.01"><output></output></label>
      <label><span>左右位置</span><input type="range" data-k="portraitX" min="-0.8" max="0.8" step="0.01"><output></output></label>
      <label><span>上下位置</span><input type="range" data-k="portraitY" min="-0.8" max="0.8" step="0.01"><output></output></label>
    </details>
    <details open><summary>外边框</summary>
      <label><span>边框类型</span><select data-k="border"><option value="none">无边框</option><option value="single">单线</option><option value="double">双线</option><option value="dashed">虚线</option><option value="dotted">点线</option></select></label>
      <label><span>边框颜色</span><select data-k="borderColor">${colorOptions}</select></label>
      <label><span>边框宽度</span><input type="range" data-k="borderWidth" min="1" max="60" step="1"><output></output></label>
      <label><span>圆角大小</span><input type="range" data-k="radius" min="0" max="500" step="1"><output></output></label>
    </details>
    <details open><summary>角色背景</summary>
      <label><span>填充方式</span><select data-k="background"><option value="none">透明</option><option value="solid">色块</option><option value="dashed">虚线</option><option value="stripes">斜线</option></select></label>
      <label><span>背景范围</span><select data-k="backgroundScope"><option value="all">全部</option><option value="inside">仅人物区域</option><option value="outside">去除人物区域</option></select></label>
      <p class="hint" data-portrait-hint>人物区域根据线稿外轮廓自动识别。</p>
      <label><span>背景颜色</span><select data-k="backgroundColor">${colorOptions}</select></label>
      <label><span>背景不透明度</span><input type="range" data-k="backgroundOpacity" min="0" max="1" step="0.01"><output></output></label>
      <label><span>虚线大小</span><input type="range" data-k="dashSize" min="3" max="40" step="1"><output></output></label>
      <label><span>斜线角度</span><input type="range" data-k="stripeAngle" min="-90" max="90" step="1"><output></output></label>
      <label><span>斜线粗细</span><input type="range" data-k="stripeWidth" min="1" max="80" step="1"><output></output></label>
      <label><span>斜线间距</span><input type="range" data-k="stripeSpacing" min="4" max="160" step="1"><output></output></label>
    </details>
    <details open><summary>导出</summary>
      <label><span>图片尺寸</span><select data-k="output"><option value="136">136 × 136</option><option value="512">512 × 512</option><option value="1088">1088 × 1088</option></select></label>
      <div class="actions"><button data-action="reset">恢复默认</button><button class="primary" data-action="download">导出 PNG</button></div>
      <p class="hint">透明背景会保留在导出的 PNG 中；设置保存在当前浏览器。</p>
    </details>
  </aside>
  <main><div class="heading"><strong>头像预览</strong><span>拖动角色调整位置</span></div><div class="stage"><div class="frame"><canvas width="1088" height="1088" aria-label="头像预览"></canvas></div></div></main>`;
const $ = selector => app.querySelector(selector);
const canvas = $('canvas');
const portraitSelect = $('[data-k="portrait"]');
for (const p of portraits) { const option = document.createElement('option'); option.value = p.name; option.textContent = p.name; portraitSelect.append(option); }
let image = null, silhouette = null, requestId = 0;
function createSilhouette(source) {
  const mask = document.createElement('canvas'); mask.width = mask.height = 544;
  const g = mask.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, mask.width, mask.height);
  const pixels = g.getImageData(0, 0, mask.width, mask.height);
  const concavePortrait = settings.portrait === '关晶' || settings.portrait === '关小仙-马赛克-透明底';
  pixels.data.set(silhouetteFromAlpha(pixels.data, mask.width, mask.height, {
    rowFill: !concavePortrait,
    radius: concavePortrait ? 1 : 2,
    backgroundSeeds: concavePortrait ? [[429 / 544, 380 / 544]] : [],
  }));
  g.putImageData(pixels, 0, 0); return mask;
}
async function loadPortrait() {
  const p = portraits.find(p => p.name === settings.portrait); if (!p) { image = null; render(); return; }
  $('[data-portrait-hint]').textContent = p.blackBackground ? '游戏黑底头像保留原图，不进行人物抠图；原图覆盖的范围内背景填充不可见。' : '人物区域根据线稿外轮廓自动识别。';
  const id = ++requestId, next = new Image(), button = $('[data-action="download"]');
  button.disabled = true; image = silhouette = null; render(); next.src = p.url;
  try { await next.decode(); if (id === requestId) { image = next; silhouette = p.blackBackground ? null : createSilhouette(next); button.disabled = false; render(); } }
  catch (error) { if (id === requestId) { image = null; $('.hint').textContent = '头像加载失败，请重新选择角色。'; render(); } console.error('头像加载失败', error); }
}
function sync() {
  for (const el of app.querySelectorAll('[data-k]')) {
    const v = settings[el.dataset.k]; if (el.type === 'checkbox') el.checked = Boolean(v); else el.value = String(v);
    const out = el.closest('label')?.querySelector('output');
    if (out) out.textContent = ['portraitScale','portraitX','portraitY','backgroundOpacity'].includes(el.dataset.k) ? `${Math.round(v * 100)}%` : el.dataset.k === 'stripeAngle' ? `${v}°` : `${v}px`;
  }
}
function save() { try { localStorage.setItem(key, JSON.stringify(settings)); } catch { $('.hint').textContent = '浏览器存储不可用，刷新后设置可能无法保留。'; } }
function rounded(ctx, x, y, size, radius) { ctx.beginPath(); ctx.roundRect(x, y, size, size, Math.max(0, Math.min(radius, size / 2))); }
function render() {
  const ctx = canvas.getContext('2d'), n = canvas.width;
  ctx.clearRect(0, 0, n, n);
  const line = Math.max(1, settings.borderWidth), inset = settings.border === 'none' ? 0 : line / 2;
  const size = n - inset * 2, radius = settings.radius;
  ctx.save(); rounded(ctx, inset, inset, size, radius); ctx.clip();
  const background = document.createElement('canvas'); background.width = background.height = n;
  const bg = background.getContext('2d');
  bg.globalAlpha = settings.backgroundOpacity; bg.fillStyle = palette[settings.backgroundColor] || palette['red-low'];
  if (settings.background === 'solid') bg.fillRect(0, 0, n, n);
  if (settings.background === 'dashed') {
    const d = settings.dashSize;
    for (let y = d; y < n; y += d * 3) for (let x = -d * 4; x < n; x += d * 5) bg.fillRect(x + ((Math.floor(y / (d * 3)) % 2) * d * 2), y, d * 3, d);
  }
  if (settings.background === 'stripes') {
    bg.save(); bg.translate(n / 2, n / 2); bg.rotate(settings.stripeAngle * Math.PI / 180);
    const extent = Math.ceil(n * Math.SQRT2);
    for (let x = -extent; x <= extent; x += settings.stripeSpacing) bg.fillRect(x, -extent, settings.stripeWidth, extent * 2);
    bg.restore();
  }
  if (settings.backgroundScope !== 'all' && silhouette && image) {
    const mask = document.createElement('canvas'); mask.width = mask.height = n;
    const mg = mask.getContext('2d'), w = n * settings.portraitScale, h = w * image.height / image.width;
    mg.translate(n / 2 + settings.portraitX * n, n / 2 + settings.portraitY * n); if (settings.mirror) mg.scale(-1, 1);
    mg.imageSmoothingEnabled = false; mg.drawImage(silhouette, -w / 2, -h / 2, w, h);
    bg.globalAlpha = 1; bg.globalCompositeOperation = settings.backgroundScope === 'inside' ? 'destination-in' : 'destination-out'; bg.drawImage(mask, 0, 0);
  } else if (settings.backgroundScope === 'inside' && !silhouette) bg.clearRect(0, 0, n, n);
  ctx.drawImage(background, 0, 0);
  if (image) {
    const w = n * settings.portraitScale, h = w * image.height / image.width;
    ctx.save(); ctx.translate(n / 2 + settings.portraitX * n, n / 2 + settings.portraitY * n); if (settings.mirror) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(image, -w / 2, -h / 2, w, h); ctx.restore();
  }
  ctx.restore();
  if (settings.border !== 'none') {
    ctx.save(); ctx.strokeStyle = palette[settings.borderColor] || palette.red; ctx.lineWidth = line; ctx.lineJoin = 'round';
    if (settings.border === 'dashed') ctx.setLineDash([line * 3, line * 2]);
    if (settings.border === 'dotted') { ctx.setLineDash([.01, line * 2]); ctx.lineCap = 'round'; }
    rounded(ctx, inset, inset, size, radius); ctx.stroke();
    if (settings.border === 'double') { const offset = line * 2.2, inner = n - offset * 2; if (inner > 0) { ctx.lineWidth = Math.max(1, line / 3); rounded(ctx, offset, offset, inner, Math.max(0, radius - offset)); ctx.stroke(); } }
    ctx.restore();
  }
}
app.addEventListener('input', e => {
  const el = e.target, k = el.dataset.k; if (!k) return;
  settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' || k === 'output' ? Number(el.value) : el.value;
  save(); sync(); if (k === 'portrait') loadPortrait(); else render();
});
app.addEventListener('click', e => {
  const action = e.target.closest('button')?.dataset.action;
  if (action === 'reset') { settings = { ...defaults }; save(); sync(); loadPortrait(); }
  if (action === 'download') {
    const out = document.createElement('canvas'); out.width = out.height = settings.output;
    const g = out.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(canvas, 0, 0, out.width, out.height);
    out.toBlob(blob => { if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `仙儿头像-${settings.portrait}-${settings.output}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'image/png');
  }
});
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return; e.preventDefault(); const rect = canvas.getBoundingClientRect(), x = e.clientX, y = e.clientY, startX = settings.portraitX, startY = settings.portraitY;
  canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging');
  const move = ev => { settings.portraitX = Math.max(-.8, Math.min(.8, startX + (ev.clientX - x) / rect.width)); settings.portraitY = Math.max(-.8, Math.min(.8, startY + (ev.clientY - y) / rect.height)); sync(); render(); };
  const end = () => { save(); canvas.classList.remove('dragging'); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', end); canvas.removeEventListener('pointercancel', end); canvas.removeEventListener('lostpointercapture', end); };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('lostpointercapture', end);
});
sync(); loadPortrait();
