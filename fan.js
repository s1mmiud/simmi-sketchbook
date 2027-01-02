"use strict";
// The sketchbook held up with its pages fanned open. Drag to look around it, press a page to open it there.
// Every sheet is a plain element turned in 3D, so the graphics card does the moving, and small copies of the drawings are enough.
const fan = (() => {
  const button = $("#look"), small = (i) => `art/small-${ART[i - 2].id.slice(8)}.webp`;
  let scene = null, body, sheets, open = false, moving = false, yaw = 0, pitch = 0, spinning = 0;
  const angle = (i) => -172 + i * 164 / (sheets.length - 1), shut = (i) => i * 2 - 1 < at * 2 + 1 ? -180 + i * .2 : -i * .2;
  const pose = () => { body.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`; };
  const ease = { duration: 950, easing: "cubic-bezier(.3, .05, .15, 1)", fill: "both" };
  const HOME = [-22, -20];

  function face(i) { // a small copy of page i
    const left = i % 2 === 0 ? " l" : "";
    if (i < 2 || i === pages.length - 1) {
      const c = i === 0 ? page("endpaper l", "") : i === 1 ? page("drawn", '<img class="art" src="art/drawing-0.webp" alt="">') : copy(doodle);
      c.inert = false; return c;
    }
    return page("drawn" + left, `<img class="art" src="${small(i)}" alt="">`);
  }
  function build() {
    scene?.remove();
    scene = document.createElement("div"); scene.id = "fan"; scene.setAttribute("aria-hidden", "true");
    body = document.createElement("div"); body.className = "body"; scene.append(body); sheets = [];
    const floor = document.createElement("div"); floor.className = "floor"; body.append(floor); // its shadow on the table
    for (let i = 0; i <= pages.length / 2; i++) { // sheet i has page 2i - 1 on its front and page 2i on its back. The first and last are the boards
      const sheet = document.createElement("div"); sheet.className = "sheet";
      for (const [side, n] of [["front", i * 2 - 1], ["back", i * 2]]) {
        const f = document.createElement("div"), board = i === 0 || i === pages.length / 2;
        f.className = "face " + side + (board ? " board" : ""); f.dataset.page = Math.min(n, pages.length - 1);
        if (n < 0) f.append(page("cover", "")); else if (n < pages.length) f.append(face(n));
        sheet.append(f);
      }
      body.append(sheet); sheets.push(sheet);
    }
    $("main").append(scene);
  }
  const fetchAll = () => Promise.all(ART.map((_, i) => { const im = new Image(); im.src = small(i + 2); return im.decode().catch(() => {}); }));

  async function enter() {
    if (open || moving || busy || at < 0) return;
    busy = moving = started = true; // nothing else turns while the book is held up
    [...sketching.keys()].forEach(finish); paint();
    await Promise.race([fetchAll(), pause(2500)]);
    build(); [pitch, yaw] = HOME; pose();
    await frames(2);
    open = true; document.documentElement.classList.add("fanned");
    button.setAttribute("aria-label", "back to the page"); $("#said").textContent = "Looking around the sketchbook.";
    if (!still.matches) {
      const all = sheets.map((s, i) => s.animate([{ transform: `rotateY(${shut(i)}deg)` }, { transform: `rotateY(${angle(i)}deg)` }], ease));
      all.push(body.animate([{ transform: "rotateX(0deg) rotateY(0deg)" }, { transform: body.style.transform }], ease));
      sheets.forEach((s, i) => { s.style.transform = `rotateY(${angle(i)}deg)`; });
      await Promise.all(all.map((a) => a.finished)); all.forEach((a) => a.cancel());
    } else sheets.forEach((s, i) => { s.style.transform = `rotateY(${angle(i)}deg)`; });
    moving = false;
  }
  async function leave(p = at * 2 + side) { // p: the page to open, -1 is the cover
    if (!open || moving) return;
    moving = true; cancelAnimationFrame(spinning); grip = null;
    at = p < 0 ? -1 : p >> 1; side = p < 0 ? 1 : p & 1;
    if (!still.matches) {
      yaw = ((yaw + 180) % 360 + 360) % 360 - 180; pose(); // the short way round
      const how = { ...ease, duration: 700 };
      const all = sheets.map((s, i) => s.animate([{ transform: s.style.transform }, { transform: `rotateY(${shut(i)}deg)` }], how));
      all.push(body.animate([{ transform: body.style.transform }, { transform: "rotateX(0deg) rotateY(0deg)" }], how));
      await Promise.all(all.map((a) => a.finished));
    }
    const keep = side; book.classList.toggle("closed", at < 0);
    settle(); if (at > 0) side = keep;
    if (phone.matches) place(spot(at < 0, side), at < 0 ? SMALL : 1);
    look(); say(); await frames(2);
    document.documentElement.classList.remove("fanned"); button.setAttribute("aria-label", "look around the sketchbook");
    const old = scene; scene = null; old.classList.add("gone"); setTimeout(() => old.remove(), still.matches ? 0 : 320);
    open = moving = busy = false; queued = 0;
    prepare(); setTimeout(lay, 450);
  }

  /* taking hold of it */
  let grip = null;
  const turnTo = (x, y) => { yaw += x; pitch = clamp(pitch + y, -62, 18); };
  addEventListener("pointerdown", (e) => {
    if (!open || moving || e.button || grip || e.target.closest("nav")) return;
    cancelAnimationFrame(spinning);
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, vx: 0, vy: 0, time: e.timeStamp };
  });
  addEventListener("pointermove", (e) => {
    if (grip?.id !== e.pointerId) return;
    const k = 190 / Math.min(innerWidth, 900), dx = (e.clientX - grip.x) * k, dy = -(e.clientY - grip.y) * k * .7, gone = Math.max(1, e.timeStamp - grip.time);
    grip.far += Math.hypot(e.clientX - grip.x, e.clientY - grip.y);
    grip.vx += (dx / gone - grip.vx) * .4; grip.vy += (dy / gone - grip.vy) * .4;
    grip.x = e.clientX; grip.y = e.clientY; grip.time = e.timeStamp;
    if (grip.far > 6) { turnTo(dx, dy); pose(); }
  });
  addEventListener("pointercancel", () => { grip = null; });
  addEventListener("pointerup", (e) => {
    if (grip?.id !== e.pointerId) return;
    const g = grip; grip = null;
    if (g.far <= 6) { // a press
      const f = document.elementFromPoint(e.clientX, e.clientY)?.closest("#fan .face");
      if (f) leave(+f.dataset.page);
      return;
    }
    if (still.matches || e.timeStamp - g.time > 90) return;
    let last = 0; // it swings on for a moment
    const glideOn = (now) => {
      const gone = last ? Math.min(48, now - last) : 0; last = now;
      turnTo(g.vx * gone, g.vy * gone); pose();
      const slow = Math.exp(-gone / 260); g.vx *= slow; g.vy *= slow;
      if (Math.hypot(g.vx, g.vy) > .004) spinning = requestAnimationFrame(glideOn);
    };
    spinning = requestAnimationFrame(glideOn);
  });
  addEventListener("keydown", (e) => {
    if (!open || moving) return;
    if (e.key === "Escape") leave();
    const by = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
    if (by) { turnTo(...by); pose(); }
  });
  button.onclick = () => open ? leave() : enter();
  return { enter, leave, get open() { return open; } };
})();
