/* "How it works": five steps of a recovery, each with a small animated scene.
   Autoplays while the section is on screen (never with reduced motion); any click or key press hands
   control to the reader. Scenes are illustrations with synthetic values; nothing is sent or saved. */

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initHow() {
  const root = document.getElementById("how");
  if (!root || root.dataset.howReady) return;
  root.dataset.howReady = "1";
  const tabs = [...root.querySelectorAll('.wx-how-tab[role="tab"]')];
  const panels = [...root.querySelectorAll("[data-how-panel]")];
  if (!tabs.length || tabs.length !== panels.length) return;
  let current = 0;
  let auto = !reduced();
  let visible = false;
  let seconds = 42;
  let tick = null;

  const timer = root.querySelector(".wx-sc-timer");
  const showTime = () => {
    if (timer) timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  };
  function clock() {
    clearInterval(tick);
    tick = null;
    if (current !== 0 || !visible || reduced()) return;
    tick = setInterval(() => { seconds += 1; showTime(); }, 1000);
  }

  function playing() {
    root.classList.toggle("is-playing", auto && visible);
  }

  function select(index, { focus = false, user = false } = {}) {
    if (user && auto) { auto = false; playing(); }
    current = (index + tabs.length) % tabs.length;
    tabs.forEach((tab, i) => {
      const on = i === current;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      tab.classList.toggle("wx-done", i < current);
      panels[i].hidden = !on;
    });
    root.dataset.howStep = String(current);
    if (focus) tabs[current].focus();
    clock();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i, { user: true }));
    tab.addEventListener("keydown", (event) => {
      const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, { focus: true, user: true });
    });
    // The bar of the selected tab fills over the dwell time; when it finishes, move on.
    tab.querySelector(".wx-how-bar")?.addEventListener("animationend", () => {
      if (auto && visible && i === current) select(current + 1);
    });
  });

  root.querySelector(".wx-how-stage")?.addEventListener("pointerdown", () => { if (auto) { auto = false; playing(); } });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      playing();
      clock();
    }, { threshold: 0.35 }).observe(root);
  }
  showTime();
  select(0);
}
