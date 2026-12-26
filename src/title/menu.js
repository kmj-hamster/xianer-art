// 复用主游戏菜单的选择、禁用与二次确认。进度仅供预览。
import { COVER_TEXT } from "./defaults.js";

const LABELS = {
  newGame: () => COVER_TEXT.newGame,
  resume: () => COVER_TEXT.resume,
  quit: () => COVER_TEXT.quit,
};

export function mountTitleMenu(host, { onNew, onResume, onQuit, canQuit = () => false }) {
  const root = document.createElement("nav");
  root.className = "title-menu";
  root.hidden = true;
  host.append(root);
  let items = [];
  let sel = 0;
  let asking = false;
  let busy = false;
  let progress = false;

  function paint() {
    root.innerHTML = asking
      ? `<p class="tm-ask">${COVER_TEXT.confirm}</p>
         <button type="button" class="tm-item" data-tm="yes">${COVER_TEXT.confirmYes}</button>
         <button type="button" class="tm-item" data-tm="no">${COVER_TEXT.confirmNo}</button>`
      : items.map((id) => `<button type="button" class="tm-item" data-tm="${id}" ${id === "resume" && !progress ? "disabled" : ""}>${LABELS[id]()}</button>`).join("");
    select(sel);
  }

  const buttons = () => [...root.querySelectorAll(".tm-item")];
  function select(i) {
    const list = buttons();
    if (!list.length) return;
    sel = (i + list.length) % list.length;
    list.forEach((b, j) => b.classList.toggle("on", j === sel));
  }
  function move(step) {
    const list = buttons();
    for (let k = 1; k <= list.length; k++) {
      const j = (sel + step * k + list.length * k) % list.length;
      if (!list[j].disabled) return select(j);
    }
  }

  async function activate(id) {
    if (busy) return;
    if (id === "newGame" && progress) {
      asking = true;
      sel = 1; // 默认停在“取消”
      return paint();
    }
    if (id === "no") {
      asking = false;
      sel = items.indexOf("newGame");
      return paint();
    }
    busy = true;
    try {
      if (id === "newGame" || id === "yes") await onNew({ erase: id === "yes" });
      else if (id === "resume") await onResume();
      else if (id === "quit") await onQuit();
    } finally {
      busy = false;
    }
  }

  root.addEventListener("pointermove", (e) => {
    const b = e.target.closest(".tm-item");
    if (b && !b.disabled) select(buttons().indexOf(b));
  });
  root.addEventListener("click", (e) => {
    e.stopPropagation(); // 不再往下传给演出层（封面不再“点哪里都开始”）
    const b = e.target.closest(".tm-item");
    if (b && !b.disabled) activate(b.dataset.tm);
  });

  return {
    get open() {
      return !root.hidden;
    },
    show({ hasProgress }) {
      progress = hasProgress;
      items = ["newGame", "resume", ...(canQuit() ? ["quit"] : [])];
      asking = false;
      busy = false;
      sel = items.indexOf(hasProgress ? "resume" : "newGame");

      root.hidden = false;
      paint();
    },
    hide() {
      root.hidden = true;
      asking = false;
    },
    // 标题画面的按键：上下选、回车确认；确认框里 Esc 等于取消。用掉了返回 true
    key(e) {
      if (root.hidden) return false;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        move(e.key === "ArrowUp" ? -1 : 1);
        return true;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!e.repeat) activate(buttons()[sel]?.dataset.tm);
        return true;
      }
      if (e.key === "Escape" && asking) {
        activate("no");
        return true;
      }
      return false;
    },
  };
}
