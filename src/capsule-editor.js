// 桌面和雪野小庙共用的尺寸切换、参数存储与原尺寸导出。
export function mountEditor({ id, groups, layouts, defaults, createStudio, errorMessage }) {
  const sizes = Object.keys(layouts);
  const byId = id => document.getElementById(id);
  const canvas = byId("print");
  const controls = byId("controls");
  const save = byId("save");
  const reset = byId("reset");
  const zoom = byId("zoom");
  const fields = [];
  let size, settings, render, pending;
  let sceneDirty = true;

  const storageKey = () => `xianer-art.${id}-capsule.v1.${size}`;
  function saveChanges() {
    const base = defaults(size);
    const changed = {};
    for (const { key } of fields) {
      if (settings[key] !== base[key]) changed[key] = settings[key];
    }
    const hasChanges = Object.keys(changed).length > 0;
    reset.disabled = !hasChanges;
    try {
      if (hasChanges) localStorage.setItem(storageKey(), JSON.stringify(changed));
      else localStorage.removeItem(storageKey());
      byId("status").textContent = hasChanges ? "已保存到此浏览器，仅影响当前尺寸" : "默认构图 · 各尺寸单独保存";
    } catch {
      byId("status").textContent = "浏览器存储不可用，刷新后将恢复默认";
    }
  }

  function draw() {
    clearTimeout(pending);
    pending = null;
    render(settings, !sceneDirty);
    sceneDirty = false;
  }

  for (const [name, rows] of Object.entries(groups)) {
    const section = document.createElement("details");
    section.open = name === "标题排版" || name === "灯光与质感";
    const summary = document.createElement("summary");
    summary.textContent = name;
    section.append(summary);
    controls.append(section);
    for (const [key, label, min, max, step] of rows) {
      const row = document.createElement("label");
      const input = document.createElement("input");
      const text = min === "text";
      if (text) Object.assign(input, { type: "text", maxLength: max, id: key });
      else Object.assign(input, { type: "range", min, max, step, id: key });
      const value = document.createElement("output");
      value.htmlFor.add(key);
      row.append(label, input);
      if (!text) row.append(value);
      section.append(row);
      fields.push({ key, input, value, min, max, text });
      input.oninput = () => {
        value.value = input.value;
        settings[key] = text ? input.value : input.valueAsNumber;
        saveChanges();
        // 拖动时合并连续的昂贵渲染，导出前强制画完最后一次。
        if (name !== "标题排版") sceneDirty = true;
        clearTimeout(pending);
        pending = setTimeout(draw, 90);
      };
    }
  }

  function select(next, restore = false) {
    size = next;
    settings = defaults(size);
    let changes;
    if (!restore) {
      try { changes = JSON.parse(localStorage.getItem(storageKey())); } catch { /* 使用默认值 */ }
    }
    for (const { key, input, value, min, max, text } of fields) {
      const v = changes?.[key];
      if (text ? typeof v === "string" && v.length <= max : Number.isFinite(v) && v >= min && v <= max) settings[key] = v;
      input.value = settings[key];
      value.value = input.value;
    }
    for (const button of byId("sizes").children) {
      button.setAttribute("aria-pressed", button.value === size);
    }
    byId("file").textContent = size + "_" + id + "_" + settings.w + "x" + settings.h + ".png";
    const url = new URL(location.href);
    url.searchParams.set("size", size);
    history.replaceState(null, "", url);
    saveChanges();
    sceneDirty = true;
    draw();
  }

  function exportPNG() {
    if (pending) draw();
    const link = document.createElement("a");
    link.download = byId("file").textContent;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  async function start() {
    render = await createStudio(canvas);
    sizes.forEach((key, i) => {
      const { label, w, h } = layouts[key];
      const button = document.createElement("button");
      button.value = key;
      button.innerHTML = `<kbd>${i + 1}</kbd> ${label} <small>${w} × ${h}</small>`;
      button.onclick = () => select(key);
      byId("sizes").append(button);
    });
    const initial = new URL(location.href).searchParams.get("size");
    select(sizes.includes(initial) ? initial : "header");
    canvas.hidden = save.disabled = controls.disabled = false;
    byId("loading").hidden = true;
    canvas.onclick = save.onclick = exportPNG;
    reset.onclick = () => select(size, true);
    zoom.onclick = () => {
      const actual = byId("stage").classList.toggle("actual");
      zoom.setAttribute("aria-pressed", actual);
      zoom.textContent = actual ? "适应窗口" : "原尺寸";
    };
    window.addEventListener("keydown", event => {
      if (event.target.type === "text" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.key.toLowerCase() === "s") exportPNG();
      if (/^[123]$/.test(event.key)) select(sizes[Number(event.key) - 1]);
    });
  }

  start().catch(error => {
    byId("loading").textContent = errorMessage;
    console.error(error);
  });
}
