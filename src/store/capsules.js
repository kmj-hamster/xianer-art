import { PRESETS } from "../steam/presets.js";
import header from "./media/header_desk_920x430.png";
import small from "./media/small_desk_462x174.png";
import main from "./media/main_desk_1232x706.png";

const defaults = { header, small, main };
const placements = {
  header: ["页头胶囊", "商品详情、悬停预览", "./store.html"],
  small: ["小胶囊", "搜索结果、热门列表", "./steam1.html"],
  main: ["主胶囊", "精选推荐", "./steam2.html#featured"],
};
const sizes = PRESETS.filter(p => Object.hasOwn(defaults, p.id));
const urls = {};
export const capsuleURL = id => urls[id] ?? defaults[id];

// 三个页面共用一个本地文件库，直接存原文件，避免大 PNG 超出 localStorage 配额。
function filesDB(changes) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("xianer-art.store", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("capsules", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("capsules", changes ? "readwrite" : "readonly");
      db.close();
      const store = tx.objectStore("capsules");
      for (const [id, file] of Object.entries(changes ?? {})) {
        if (file) store.put({ id, file });
        else store.delete(id);
      }
      const all = store.getAll();
      tx.oncomplete = () => resolve(all.result);
      tx.onabort = () => reject(tx.error);
    };
  });
}

async function identify(file) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw Error("仅支持 PNG、JPG 和 WebP");
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
  } catch {
    throw Error("图片无法读取");
  } finally {
    URL.revokeObjectURL(img.src);
  }
  const { naturalWidth: w, naturalHeight: h } = img;
  const match = sizes.find(size => size.w === w && size.h === h);
  if (!match) throw Error(`尺寸 ${w}×${h} 不匹配，请按下方规格导出`);
  return match.id;
}

export function mountCapsules() {
  const panel = document.getElementById("art-panel");
  const toggle = document.getElementById("art-toggle");
  const count = document.getElementById("art-count");
  panel.innerHTML = `
    <div class="art-drop">
      <input id="art-files" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
      <button id="art-pick">选择图片</button>
      <span>也可以拖入图片，按尺寸自动匹配。支持多选 PNG、JPG、WebP。</span>
      <button id="art-reset">全部恢复默认</button>
    </div>
    <div class="art-slots">${sizes.map(({ id, w, h }) => {
      const [label, usage, href] = placements[id];
      return `<div class="art-slot" data-slot="${id}">
        <button class="art-thumb" aria-label="更换${label}"><img data-capsule="${id}" alt=""></button>
        <div><strong>${label} <small>${w} × ${h}</small></strong>
        <a href="${href}">${usage} ↗</a>
        <div class="art-file"><span></span><button>恢复</button></div></div>
      </div>`;
    }).join("")}</div>
    <div class="art-status"><span role="status"></span><span>仅保存在当前浏览器，不会上传到服务器。</span></div>`;
  const input = panel.querySelector("#art-files");
  const status = panel.querySelector('[role="status"]');
  const reset = panel.querySelector("#art-reset");
  const pick = panel.querySelector("#art-pick");
  const slots = [...panel.querySelectorAll(".art-slot")];
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("xianer-art.store") : null;

  function expand(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.onclick = () => expand(panel.hidden);
  expand(location.hash === "#upload");
  function show(records) {
    const files = new Map(records.map(({ id, file }) => [id, file]));
    for (const slot of slots) {
      const id = slot.dataset.slot;
      const file = files.get(id);
      const name = slot.querySelector(".art-file span");
      name.textContent = name.title = file?.name ?? "默认 3D 桌面";
      slot.classList.toggle("custom", !!file);
      slot.querySelector(".art-file button").hidden = !file;
      if (urls[id]) URL.revokeObjectURL(urls[id]);
      if (file) urls[id] = URL.createObjectURL(file);
      else delete urls[id];
    }
    count.textContent = `${files.size}/${sizes.length}`;
    reset.disabled = !files.size;
    for (const img of document.querySelectorAll("img[data-capsule]")) img.src = capsuleURL(img.dataset.capsule);
  }
  async function sync(changes, message) {
    try {
      show(await filesDB(changes));
      if (changes) channel?.postMessage("reload");
      status.textContent = message ?? "未替换的尺寸使用默认 3D 桌面图。";
      status.classList.remove("error");
    } catch {
      expand(true);
      status.textContent = "无法读写本地图片，请检查浏览器存储权限和剩余空间。";
      status.classList.add("error");
    }
  }
  // 同一批全部检查通过再写入，错传或重复尺寸时保留上一套。
  async function upload(files, expected) {
    if (!files.length || pick.disabled) return;
    expand(true);
    pick.disabled = true;
    status.textContent = "正在检查图片…";
    const changes = {};
    try {
      for (const file of files) {
        const id = await identify(file);
        if (expected && expected !== id) throw Error(`这是${placements[id][0]}的尺寸，请为${placements[expected][0]}选择对应图片`);
        if (changes[id]) throw Error(`${placements[id][0]}尺寸重复，每种尺寸只选一张`);
        changes[id] = file;
      }
      await sync(changes, `已替换${Object.keys(changes).map(id => placements[id][0]).join("、")}，三个页面共用。`);
    } catch (error) {
      status.textContent = error.message + "。本次未替换图片。";
      status.classList.add("error");
    } finally {
      pick.disabled = false;
    }
  }
  function choose(id = "") {
    input.multiple = !id;
    input.dataset.expected = id;
    input.click();
  }
  pick.onclick = () => choose();
  input.onchange = () => {
    upload([...input.files], input.dataset.expected);
    input.value = "";
  };
  reset.onclick = () => sync({ header: null, small: null, main: null }, "已全部恢复默认 3D 桌面图。");
  for (const slot of slots) {
    const id = slot.dataset.slot;
    slot.querySelector(".art-thumb").onclick = () => choose(id);
    slot.querySelector(".art-file button").onclick = () => sync({ [id]: null }, `已恢复默认${placements[id][0]}。`);
  }
  window.addEventListener("dragover", e => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    document.body.classList.add("dropping");
  });
  window.addEventListener("dragleave", e => {
    if (!e.relatedTarget) document.body.classList.remove("dropping");
  });
  window.addEventListener("drop", e => {
    document.body.classList.remove("dropping");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    upload([...e.dataTransfer.files]);
  });
  channel?.addEventListener("message", () => sync());
  window.addEventListener("pageshow", e => { if (e.persisted) sync(); });
  show([]);
  sync();
}
