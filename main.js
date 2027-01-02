"use strict";
const $ = (s) => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const still = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-aspect-ratio: 1/1)");

/* ---------- what is on each page ---------- */
// Pages come in pairs: even ones on the left, odd ones on the right.
const page = (cls, html) => { const el = document.createElement("section"); el.className = "page " + cls; el.innerHTML = html; return el; };
// signed in the bottom outside corner, where the drawing does not already carry it
const signed = (p) => { p.insertAdjacentHTML("beforeend", '<span class="signature"></span>'); return p; };
const drawing = (a) => page("drawn", `<img class="art" data-src="art/${a.id}.webp" alt="${a.alt}" width="1200" height="1600">`);

const cover = $("#right .cover"); // in the page from the start, so that it shows before any script has run
const pages = [page("endpaper", ""), drawing({ id: "drawing-0", alt: "A handwritten note: i'm an artist, crossed out, a designer, crossed out, a person who can't stop drawing. Hi, you found my sketchbook. Go slowly. simmi, with a small crescent moon" }), ...ART.map(drawing)];
const doodle = page("doodle", `<canvas role="img" aria-label="A blank page to draw on"></canvas><p>your turn</p><button type="button">erase</button>`);
pages.push(signed(doodle));
pages.forEach((p, i) => p.classList.toggle("l", i % 2 === 0));
const LAST = pages.length / 2 - 1;

/* ---------- the last page is for visitors to draw on ---------- */
// Strokes are kept as fractions of the page, so they survive the page changing size. Nothing is saved or sent.
const pad = doodle.querySelector("canvas"), pen = pad.getContext("2d"), strokes = [];
let stroke = null;
function inkTo(s, i) { // the piece of stroke s that ends at point i, thinner where the hand moved fast
  const W = pad.width, H = pad.height, [x, y, w] = s[i], [px, py] = s[Math.max(0, i - 1)], [qx, qy] = s[Math.max(0, i - 2)];
  pen.lineCap = pen.lineJoin = "round"; pen.strokeStyle = "#14141a"; pen.lineWidth = w * Math.min(W, H);
  pen.beginPath(); pen.moveTo((qx + px) / 2 * W, (qy + py) / 2 * H);
  pen.quadraticCurveTo(px * W, py * H, (px + x) / 2 * W, (py + y) / 2 * H); pen.stroke();
}
new ResizeObserver(() => {
  const k = Math.min(2, devicePixelRatio || 1), W = Math.round(pad.clientWidth * k), H = Math.round(pad.clientHeight * k);
  if (!W || (W === pad.width && H === pad.height)) return;
  pad.width = W; pad.height = H;
  for (const s of strokes) s.forEach((_, i) => inkTo(s, i));
}).observe(pad);
function addPoint(e) {
  const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, last = stroke.at(-1);
  let w = 0.0095;
  if (last) {
    const far = Math.hypot((x - last[0]) * r.width, (y - last[1]) * r.height);
    if (far < 1.2) return;
    const speed = far / Math.max(1, e.timeStamp - stroke.time);
    w = last[2] + (0.0115 / (1 + speed * 1.1) + 0.0025 - last[2]) * 0.25;
  }
  stroke.time = e.timeStamp;
  stroke.push([x, y, w]); inkTo(stroke, stroke.length - 1);
}
pad.addEventListener("pointerdown", (e) => {
  if (e.button || stroke || busy) return;
  try { pad.setPointerCapture(e.pointerId); } catch {}
  stroke = []; stroke.id = e.pointerId; strokes.push(stroke);
  addPoint(e); doodle.inked = true; doodle.classList.add("used");
});
pad.addEventListener("pointermove", (e) => {
  if (!stroke || e.pointerId !== stroke.id) return;
  const all = e.getCoalescedEvents?.() ?? [];
  (all.length ? all : [e]).forEach(addPoint);
});
const lift = (e) => { if (stroke && e.pointerId === stroke.id) stroke = null; };
pad.addEventListener("pointerup", lift); pad.addEventListener("pointercancel", lift);
doodle.querySelector("button").onclick = () => {
  strokes.length = 0; stroke = null; pen.clearRect(0, 0, pad.width, pad.height);
  doodle.inked = false; doodle.classList.remove("used");
};

/* ---------- turning pages ---------- */
const book = $("#book"), leaf = $("#leaf"), left = $("#left"), right = $("#right");
let curl = null; // made once the cover is on screen, see the end of this file
let at = -1, side = 1, busy = false, queued = 0; // at: which pair is open, -1 is the closed book. side: on phones, which page of it is on screen, 0 left or 1 right

function ready(k) { // fetch this pair, and the next, before they are needed
  for (const p of pages.slice(Math.max(0, k * 2), k * 2 + 4)) {
    const img = p.querySelector("[data-src]");
    if (img) { img.src = img.dataset.src; img.removeAttribute("data-src"); img.decode().catch(() => {}); } // unpacked before its page turns
  }
}
const look = () => {
  const end = at === LAST && (!phone.matches || side === 1);
  $("#next").hidden = end; book.classList.toggle("last", end);
  document.querySelectorAll("[data-to]").forEach((b) => { b.hidden = !end; });
  const through = at < 0 ? 0 : phone.matches ? (at * 2 + side - 1) / (LAST * 2) : at / LAST;
  const root = document.documentElement, line = $(".progress");
  if (phone.matches) root.style.removeProperty("--through"); // set on the root, it makes a phone restyle every page
  (phone.matches ? line : root).style.setProperty("--through", through.toFixed(3));
  if (!phone.matches) line.style.removeProperty("--through"); // the line between the arrows, and how thick the pages lie on each side
};
// Puts pages in a slot, leaving alone any that is already there: taking it out and back would lay it out again.
function show(slot, ...list) {
  for (const el of [...slot.children]) if (!list.includes(el)) el.remove();
  list.forEach((el) => { if (el.parentNode !== slot) slot.append(el); });
}
function settle() {
  book.classList.toggle("shut", at < 0);
  const pair = [pages[at * 2], pages[at * 2 + 1]];
  show(left, ...(at < 0 ? [] : [pair[0]])); show(right, at < 0 ? cover : pair[1]);
  for (const p of pair) if (p) p.inert = false;
  leaf.replaceChildren(); leaf.classList.remove("up"); laid = null;
  if (at <= 0) side = 1; // the lining is not worth a stop
  book.classList.toggle("sewn", at % 3 === 1);
  look();
  $("#back").disabled = at < 0;
  $("#next").setAttribute("aria-label", at < 0 ? "open" : "next"); $("#back").setAttribute("aria-label", at === 0 ? "close" : "back");
  if (at < 0) return;
  ready(at + 1);
  if (phone.matches && curl?.ok) for (const p of pages.slice(Math.max(0, at * 2 - 1), at * 2 + 4)) picture(p); // the ink is unpacked in the worker, so this holds nothing up
  prepare();
}
// On phones the next page to turn is built while someone is still looking at this one, so that a tap only has to set it moving.
let laid = null;
function lay() {
  if (busy || laid === at || !phone.matches || still.matches || at >= LAST) return;
  const under = pages[at * 2 + 3];
  leaf.replaceChildren(); board(at < 0 ? cover : pages[at * 2 + 1], pages[at * 2 + 2], at < 0);
  leaf.querySelector(".front .page").classList.remove("blank");
  if (at < 0) { // under the closed cover the lining is painted once as well: the first time takes a phone long enough to stop the cover halfway
    const spare = document.createElement("div"); spare.className = "slot"; spare.inert = true; spare.append(copy(pages[0])); right.prepend(spare);
    leaf.style.transform = "rotateY(0deg)"; leaf.classList.add("up");
  }
  under.inert = true; right.prepend(under); // the page below is painted ahead of time too
  laid = at;
}
/* Pictures of whole pages, for the turning sheet. They are made ahead of time, while nothing is moving. */
const FOLD = [[0, .42], [.012, .27], [.035, .15], [.08, .07], [.15, .02], [.24, 0], [.6, .008], [.9, .03], [1, .07]]; // the same shading as .page::after in style.css
const LINED = [[0, .72], [.016, .42], [.045, .2], [.1, .07], [.17, "rgb(160 220 220 / .05)"], [.34, 0], [.88, 0], [1, .16]].map(([s, a]) => [s, typeof a === "string" ? a : `rgb(0 18 22 / ${a})`]);
const files = {}, pictures = new Map(), inkOf = new Map(), blanks = [page("drawn l", ""), page("drawn", "")];
const file = (src) => files[src] ??= new Promise((ok) => { const i = new Image(); i.onload = () => i.decode().then(() => ok(i), () => ok(i)); i.onerror = () => { delete files[src]; ok(null); }; i.src = src; });
let room = null; // the size of a page, measured once rather than in every frame
const size = () => room ??= { W: right.offsetWidth, H: right.offsetHeight };
// Drawings are unpacked and made smaller in a worker: here it would hold up the animation for a moment each time.
const helper = (() => {
  try {
    const job = async ({ data: { id, src, width } }) => {
      try {
        if (!src) { // wake the graphics card: the first to ask for it can wait a second, so it had better not be the page
          new OffscreenCanvas(1, 1).getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
          postMessage({ id }); return;
        }
        const blob = await (await fetch(src)).blob();
        const pic = await createImageBitmap(blob, width ? { resizeWidth: width, resizeHeight: Math.round(width * 4 / 3), resizeQuality: "high" } : {});
        postMessage({ id, pic }, [pic]);
      } catch { postMessage({ id }); }
    };
    return new Worker(URL.createObjectURL(new Blob([`onmessage = ${job}`], { type: "text/javascript" })));
  } catch { return null; }
})();
const asked = new Map();
if (helper) {
  helper.onmessage = ({ data }) => { asked.get(data.id)?.(data.pic); asked.delete(data.id); };
  helper.onerror = () => { asked.forEach((ok) => ok()); asked.clear(); };
}
const shrink = async (src, width) => (helper && await new Promise((ok) => {
  const id = asked.id = (asked.id ?? 0) + 1; asked.set(id, ok);
  helper.postMessage({ id, src: new URL(src, location.href).href, width });
})) || file(src);
const wakeCard = () => helper && Promise.race([pause(3000), new Promise((ok) => {
  const id = asked.id = (asked.id ?? 0) + 1; asked.set(id, ok); helper.postMessage({ id });
})]);
async function inkFile(p, src, width) {
  const had = inkOf.get(p);
  if (had?.width === width) return had;
  const key = src + width;
  return inkFile[key] ??= fetchInk(p, src, width, had).finally(() => { delete inkFile[key]; });
}
async function fetchInk(p, src, width, had) {
  if (curl?.load) {
    const mine = curl, id = await mine.load(src, src.replace("drawing-", "order-"), width);
    if (!id || mine !== curl) return null;
    if (had) mine.drop(had.art);
    const ink = { art: id, order: null, width }; inkOf.set(p, ink);
    return ink;
  }
  const [art, order] = await Promise.all([shrink(src, width), shrink(src.replace("drawing-", "order-"))]);
  if (!art || !order) return null;
  if (had) { curl?.drop(had.art); curl?.drop(had.order); }
  const ink = { art, order, width }; inkOf.set(p, ink);
  return ink;
}
async function picture(p) {
  const { W, H } = size(), k = Math.min(2, devicePixelRatio || 1), key = [W, H, k, p === doodle ? strokes.length + "." + (strokes.at(-1)?.length ?? 0) : ""].join();
  const had = pictures.get(p), plate = p.querySelector(".art");
  const note = p === pages[1]; // the only one that is written while you watch
  if (phone.matches) { // the page that turns is the real one
    if (note) await inkFile(p, plate.dataset.src ?? plate.getAttribute("src"), Math.min(1200, Math.round(W * k)));
    return null;
  }
  if (had?.key === key) return had.canvas;
  if (note) { // the sheet carries blank paper, and the ink is drawn onto it
    await inkFile(p, plate.dataset.src ?? plate.getAttribute("src"), Math.min(1200, Math.round(W * k)));
    return picture(blanks[p.classList.contains("l") ? 0 : 1]);
  }
  const isLeft = p.classList.contains("l"), lining = p.classList.contains("endpaper");
  const [paper, sign, line] = await Promise.all([lining ? file("art/endpaper.avif").then((im) => im || file("art/endpaper.webp")) : file("art/paper.webp"), file("art/signature-small.webp"), file("art/signature-line-small.webp"), document.fonts.ready]);
  const c = document.createElement("canvas"); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const x = c.getContext("2d"); x.scale(c.width / W, c.height / H); x.imageSmoothingQuality = "high";
  x.fillStyle = lining ? "#0f4650" : "#fdfaf4"; x.fillRect(0, 0, W, H);
  if (paper && lining) { const s = Math.max(W / paper.width, H / paper.height); x.drawImage(paper, (W - paper.width * s) / 2, (H - paper.height * s) / 2, paper.width * s, paper.height * s); }
  else if (paper) for (let j = 0; j < H; j += 320) for (let i = 0; i < W; i += 320) x.drawImage(paper, i, j, 320, 320);
  if (p === doodle) {
    if (strokes.length) x.drawImage(pad, 0, 0, W, H);
    x.fillStyle = "#17171c"; x.textAlign = "center"; x.textBaseline = "middle";
    const words = p.querySelector(strokes.length ? "button" : "p"), size = strokes.length ? 17.6 : Math.min(35.2, Math.max(17.6, Math.min(W, H) * .065));
    x.font = `italic ${size}px Caladea, Cambria, Georgia, serif`; x.fillText(words.textContent, W / 2, strokes.length ? H * .97 - 21 : H / 2);
  }
  if (p.querySelector(".signature") && sign && line) {
    const w = Math.min(W, H) * .13, h = w * 874 / 1492, l = W * (isLeft ? .11 : .89) - w / 2, t = H * .94 - h / 2;
    x.globalAlpha = .85; x.drawImage(line, l, t, w, h); x.drawImage(sign, l, t, w, h); x.globalAlpha = 1;
  }
  if (plate) {
    const art = await shrink(plate.dataset.src ?? plate.getAttribute("src"), Math.min(1200, Math.round(W * k)));
    if (art) { x.drawImage(art, 0, H - W * 4 / 3, W, W * 4 / 3); art.close?.(); }
  }
  const g = x.createLinearGradient(isLeft ? W : 0, 0, isLeft ? 0 : W, 0);
  for (const [s, a] of lining ? LINED : FOLD) g.addColorStop(s, typeof a === "string" ? a : `rgb(96 74 60 / ${a})`);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (had) curl?.drop(had.canvas);
  pictures.set(p, { key, canvas: c });
  return c;
}
/* ---------- the note on the first page is written as it arrives. The drawings are simply there ---------- */
const sketching = new Map(); // page -> { done: 0 to 1, on: whether the pen has started }
let sheet = null, painting = false, painted = 0;
const NOTE = 6500;
const inkFor = (p) => inkOf.has(p) ? { ...inkOf.get(p), soft: .012, done: sketching.get(p)?.done ?? 1 } : null;
function blank(p) { if (inkOf.has(p)) { sketching.set(p, { done: 0, on: false }); p.classList.add("blank"); } }
function finish(p) { sketching.delete(p); p.classList.remove("blank"); }
function sketch(p) { const s = sketching.get(p); if (s && !s.on) { s.on = true; wake(); } }
function paint() {
  if (!curl?.ok) { [...sketching.keys()].forEach(finish); return; }
  if (phone.matches) for (const [p, s] of sketching) if (s.on && p !== pages[at * 2 + side]) finish(p); // one page at a time
  const flat = [left, right].map((half) => half.lastElementChild).filter((p) => sketching.get(p)?.on).map((p) => ({ left: p.classList.contains("l"), ink: inkFor(p) }));
  const { W, H } = size();
  curl.fit(W, H, phone.matches ? (side ? "right" : "left") : "");
  curl.draw(flat, sheet ? [{ ...sheet, frontInk: inkFor(sheet.pages[0]), backInk: inkFor(sheet.pages[1]) }] : []);
}
function wake() {
  if (painting) return;
  painting = true; painted = 0;
  const tick = (now) => {
    const gone = painted ? Math.min(80, now - painted) : 0; painted = now;
    for (const [p, s] of sketching) if (s.on && (s.done = Math.min(1, s.done + gone / NOTE * (queued ? 2 : 1))) === 1) finish(p);
    paint();
    painting = !!sheet || [...sketching.values()].some((s) => s.on);
    if (painting) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
let preparing = 0;
async function prepare() {
  if (!curl?.ok || still.matches) return;
  const mine = ++preparing, near = [at * 2 + 2, at * 2 + 3, at * 2 + 1, at * 2, at * 2 - 1, at * 2 - 2].map((i) => pages[i]).filter(Boolean);
  for (const p of near) {
    await new Promise((r) => (window.requestIdleCallback ?? setTimeout)(r, { timeout: 400 }));
    if (mine !== preparing || busy) return;
    const c = await picture(p);
    if (mine !== preparing || busy) return;
    const ink = inkOf.get(p);
    for (const pic of [c, ink?.art, ink?.order]) { // one to a frame, and never while a pen is moving
      if (!pic || curl.has(pic)) continue;
      do await new Promise(requestAnimationFrame); while (painting && !busy && mine === preparing);
      if (mine !== preparing || busy) return;
      curl.warm(pic);
    }
  }
  // let go of pages far from here
  const far = (p) => pages.includes(p) && Math.abs((pages.indexOf(p) >> 1) - at) > 2;
  for (const [p, { canvas }] of pictures) if (far(p)) { curl.drop(canvas); pictures.delete(p); }
  for (const [p, ink] of inkOf) if (far(p)) { curl.drop(ink.art); curl.drop(ink.order); inkOf.delete(p); }
}
let resized = 0;
addEventListener("resize", () => { room = null; clearTimeout(resized); resized = setTimeout(() => { if (!busy) prepare(); }, 250); });
// The cover is one stiff board. So is a page, where the browser cannot draw the curved one.
function copy(p) {
  const c = p.cloneNode(true), from = p.querySelector("canvas"), to = c.querySelector("canvas");
  if (from && strokes.length) { to.width = from.width; to.height = from.height; to.getContext("2d").drawImage(from, 0, 0); }
  return c;
}
function board(frontPage, backPage, cloth) {
  for (const [side, p] of [["front", frontPage], ["back", backPage]]) {
    const face = document.createElement("div"); face.className = "face " + side + (cloth ? " cloth" : "");
    face.append(copy(p), document.createElement("i")); leaf.append(face);
  }
}
const soft = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const casts = document.querySelectorAll(".cast");
function shadows(t, forward) { // what the turning page throws on the two beneath, t from 0 to 1
  const fall = (peak) => Math.sin(Math.PI * clamp(t - peak + .5)) ** 1.6 * .8 * soft(t * 5) * soft((1 - t) * 5);
  casts[0].style.opacity = fall(forward ? .64 : .36); casts[1].style.opacity = fall(forward ? .36 : .64);
}
// Runs frame(t) from 0 to 1. A frame that comes late never makes it jump, and someone flicking on hurries it along.
function play(duration, frame) {
  return new Promise((done) => {
    let t = 0, last = 0;
    const tick = (now) => {
      const gone = last ? Math.min(80, now - last) : 0; last = now;
      t = Math.min(1, t + gone / duration * (queued ? 2.4 : 1));
      frame(t);
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });
}
/* ---------- phones: one page fills the screen, and the book slides across to show the other ---------- */
const SMALL = .76; // the closed sketchbook lies on the table as a smaller thing, and grows to fill the screen as it opens
const spot = (shut, s) => shut ? -25 * SMALL : s ? -25 : 25; // how far the book is moved, in % of its width
const sized = (x, s) => `translate3d(${x}%, 0, 0) scale(${s})`;
function place(x, s = 1) { place.x = x; place.s = s; book.style.transform = phone.matches ? sized(x, s) : ""; }
place.x = -25; place.s = 1;
// The graphics card runs this by itself, so nothing the page is busy with can make it stutter. The same goes for swing().
async function glide(to, duration) {
  if (!still.matches) {
    flights = [book.animate([{ transform: sized(place.x, 1) }, { transform: sized(to, 1) }], { duration, easing: "cubic-bezier(.35, 0, .15, 1)", fill: "both" })];
    await flights[0].finished;
  }
  place(to);
  flights.forEach((f) => f.cancel()); flights = [];
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function reframe() {
  if (busy) return;
  if (phone.matches) { place(spot(at < 0, side), at < 0 ? SMALL : 1); [...sketching.keys()].forEach(sketch); } else book.style.transform = "";
  look();
}
// A phone turned on its side becomes a small laptop, which needs the other way of drawing.
async function remake() {
  while (busy) await pause(100);
  [...sketching.keys()].forEach(finish);
  curl?.end(); curl = null; inkOf.clear(); pictures.clear();
  for (const key in inkFile) delete inkFile[key];
  await warmUp().catch(() => {});
}
phone.addEventListener("change", remake);
addEventListener("resize", reframe); phone.addEventListener("change", reframe);

/* ---------- a page held by a finger ---------- */
// hand: { by, x, from, speed, up }. The free edge of the page stays under the finger. Let go, and it springs over or falls back.
function hold(hand, target, frame, loose) { // resolves to whether the page went over
  const W = right.offsetWidth, close = phone.matches, from = place.x, big = place.s, grown = target.shut ? SMALL : 1, start = parseFloat(getComputedStyle(book).translate) || 0, to = target.shut ? -25 : 0, across = Math.abs(to - start) / 50 * W;
  const then = spot(target.shut, target.side);
  const reach = close ? W : 2 * W - across;
  if (!close) book.style.transition = "none";
  return new Promise((done) => {
    let e = 0, near = 0, moved = 0, speed = 0, last = 0, goal = null;
    const tick = (now) => {
      const gone = last ? Math.min(48, now - last) * (queued ? 1.8 : 1) : 0; last = now; // hurries if the next page is already wanted
      if (!hand.up) {
        const want = clamp((hand.from - hand.x) * hand.by / reach);
        const k = 1 - Math.exp(-gone / 17), was = e;
        near += (want - near) * k; e += (near - e) * k; // eased twice, so that it sets off gently and still keeps up with the finger
        if (gone) moved = (e - was) / gone * 1000;
      } else {
        if (goal === null) {
          const flick = clamp(hand.speed * hand.by / reach * 1000, -6, 6); // pages a second
          speed = moved; // it goes on at the pace it already has
          goal = flick > .9 ? 1 : flick < -.9 ? 0 : clamp((hand.from - hand.x) * hand.by / reach) > .42 ? 1 : 0;
        }
        for (let i = 0; i < 4; i++) { speed += ((goal - e) * 190 - speed * 26) * gone / 4000; e += speed * gone / 4000; }
        if (!loose) { if (e > 1) { e = 1; speed = 0; } else if (e < 0) { e = 0; speed = 0; } }
        if (Math.abs(goal - e) < (queued ? .02 : .0015) && Math.abs(speed) < (queued ? 1 : .04)) e = goal;
      }
      if (!close) book.style.translate = `${start + (to - start) * e}% 0`; else if (!hand.hint && from !== then) place(from + (then - from) * e, big + (grown - big) * e);
      frame(e);
      if (!hand.up || e !== goal) { requestAnimationFrame(tick); return; }
      if (close) { done(goal === 1); return; }
      void getComputedStyle(book).translate; // settle here first, or the book would glide the last bit again
      book.style.translate = book.style.transition = "";
      done(goal === 1);
    };
    requestAnimationFrame(tick);
  });
}
function when(edge, e) { // the moment at which the free edge has come e of the way
  let a = 0, b = 1;
  if (e <= 0 || e >= 1) return clamp(e);
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (edge(m) < e) a = m; else b = m; }
  return (a + b) / 2;
}
// The cover opens in one movement: the board swings over while the book grows. On phones the pages turn this way too, and the book slides along.
let flights = [];
const cloth = (el) => !!el.querySelector(".cloth");
async function swing(forward, duration, lit, dim, x, s) {
  const steps = Array.from({ length: 17 }, (_, i) => i / 16), way = (list) => forward ? list : list.reverse();
  const how = { duration, easing: cloth(leaf) ? "cubic-bezier(.5, .04, .16, 1)" : "cubic-bezier(.4, 0, .18, 1)", fill: "both" };
  const fall = (peak) => steps.map((t) => ({ opacity: Math.sin(Math.PI * clamp(t - peak + .5)) ** 1.6 * .8 * soft(t * 5) * soft((1 - t) * 5) }));
  const dimming = steps.map((t) => ({ opacity: Math.sin(Math.PI * t) * .3 }));
  flights = [
    leaf.animate(way([{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }]), how),
    lit.animate(dimming, how), dim.animate(dimming, how),
    casts[0].animate(way(fall(.64)), how), casts[1].animate(way(fall(.36)), how),
  ];
  if (phone.matches) flights.push(book.animate([{ transform: sized(place.x, place.s) }, { transform: sized(x, s) }], how));
  await Promise.all(flights.map((f) => f.finished));
}
const say = () => { $("#said").textContent = at < 0 ? "The sketchbook is closed." : phone.matches ? `Page ${at * 2 + side + 1} of ${pages.length}` : `Pages ${at * 2 + 1} and ${at * 2 + 2} of ${pages.length}`; };
async function turn(by, hand) {
  const to = at + by;
  if (busy) { queued = Math.sign(by); flights.forEach((f) => f.updatePlaybackRate(2.2)); return; }
  if (phone.matches && Math.abs(by) === 1 && at > 0 && side === (by > 0 ? 0 : 1)) { // the other page of this pair
    busy = true;
    const next = pages[at * 2 + 1 - side];
    finish(pages[at * 2 + side]);
    if (hand) {
      if (await hold(hand, { side: 1 - side }, () => {}, true)) { side = 1 - side; look(); say(); sketch(next); }
    } else {
      side = 1 - side; look(); say();
      await glide(spot(false, side), 640);
      sketch(next);
    }
    busy = false; const q = queued; queued = 0;
    if (q) turn(q);
    return;
  }
  if (to < -1 || to > LAST) return;
  busy = started = true; ready(Math.max(0, to));
  const low = Math.min(at, to), cloth = low < 0; // the leaf being turned has pair "low" on its front and the later pair on its back
  const forward = by > 0, turning = [cloth ? cover : pages[low * 2 + 1], pages[Math.max(at, to) * 2]], close = phone.matches, curved = !cloth && !close && !still.matches && curl?.ok;
  const under = pages[forward ? to * 2 + 1 : to * 2], arriving = turning[forward ? 1 : 0]; // the two pages coming into view
  if (curved) {
    const [front, back] = [await picture(turning[0]), await picture(turning[1])];
    await picture(under);
    blank(under); blank(arriving);
    sheet = { front, back, pages: turning, t: 0, forward }; paint(); wake();
  } else if (!still.matches) {
    if (close) { [...sketching.keys()].forEach(finish); paint(); }
    if (curl?.ok) for (const p of !cloth ? [under, arriving] : forward ? [under] : []) {
      if (!close) await Promise.race([picture(p), pause(4000)]); // on phones a drawing whose ink is not here yet is simply shown
      blank(p);
    }
    if (laid === at && by === 1) leaf.querySelector(".back .page").classList.toggle("blank", arriving.classList.contains("blank"));
    else { leaf.replaceChildren(); board(...turning, cloth); }
    laid = null;
  }
  if (under) under.inert = false;
  if (by > 0) show(right, pages[to * 2 + 1]);
  else show(left, ...(cloth ? [] : [pages[to * 2]]));
  const before = side;
  side = to <= 0 ? 1 : by > 0 ? 0 : 1;
  if (!hand) {
    look(); book.classList.toggle("closed", to < 0);
  }
  if (cloth) book.classList.add("shut"); // the left side of the book only exists once the cover has landed
  book.classList.toggle("covering", cloth); // the cover passes over ink that is still being written
  let over = true;
  const frame = curved ? (t) => {
    sheet.t = t; shadows(t, forward);
    if (t > .22) sketch(under);
    if (t > .42) sketch(arriving);
  } : null;
  if (curved) {
    if (hand) over = await hold(hand, { shut: to < 0, side }, (e) => frame(when((t) => forward ? curl.edge(t, true) : 1 - curl.edge(t, false), e)));
    else await play(760, frame);
  }
  else if (!still.matches) {
    const [lit, dim] = leaf.querySelectorAll(".face > i");
    const pose = (t) => { const a = soft(forward ? t : 1 - t), s = Math.sin(Math.PI * a); leaf.style.transform = `rotateY(${-180 * a}deg)`; lit.style.opacity = s * .3; dim.style.opacity = s * .3; shadows(t, forward); if (!close && forward && t > .55) sketch(under); };
    if (hand) pose(0);
    leaf.classList.add("up");
    if (hand) over = await hold(hand, { shut: to < 0, side }, (e) => pose(when(soft, e)));
    else if (cloth || close) {
      if (forward && !close) setTimeout(() => sketch(under), 620);
      await swing(forward, cloth ? 1150 : 840, lit, dim, spot(to < 0, side), to < 0 ? SMALL : 1);
    } else await play(800, pose);
  }
  if (over) at = to; else side = before;
  book.classList.toggle("closed", at < 0);
  sheet = null; settle();
  if (phone.matches) place(spot(at < 0, side), at < 0 ? SMALL : 1);
  flights.forEach((f) => f.cancel()); flights = [];
  for (const p of [...sketching.keys()]) if (!p.isConnected) finish(p);
  if (curl?.ok) paint();
  book.classList.remove("covering");
  if (close && over && at >= 0) sketch(pages[at * 2 + side]); // the pen starts once the page has landed
  casts.forEach((c) => { c.style.opacity = 0; });
  if (over) say();
  if (at === 0 && !close) setTimeout(nudge, 8500);
  busy = false; prepare();
  if (close) setTimeout(lay, 450);
  const q = queued; queued = 0;
  if (q) turn(q);
}

// Once, if nobody has touched anything: the first page lifts a little at the corner, to show that it turns.
let touched = false;
for (const kind of ["pointerdown", "keydown", "wheel"]) addEventListener(kind, () => { touched = true; }, { capture: true, passive: true });
function nudge() {
  if (touched || phone.matches || busy || at !== 0 || still.matches || document.hidden) return;
  touched = true;
  const pull = { by: 1, from: 0, x: 0, speed: 0, up: false, hint: true }, far = right.offsetWidth * (phone.matches ? .2 : .3);
  turn(1, pull);
  let t = 0, last = 0;
  const tick = (now) => {
    t += last ? Math.min(48, now - last) / 900 : 0; last = now;
    pull.x = -far * soft(t * 1.3);
    if (t < 1 && !queued) requestAnimationFrame(tick); else pull.up = true;
  };
  requestAnimationFrame(tick);
}

$("#next").onclick = () => turn(1);
$("#back").onclick = () => turn(-1);
document.querySelectorAll("[data-to]").forEach((b) => {
  b.onclick = async () => { if (busy) return; await turn(b.dataset.to - at); $("#next").focus({ preventScroll: true }); };
});
addEventListener("keydown", (e) => {
  const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
  if (by && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); turn(by); }
});
// press a page to turn it, or take hold of it and drag
let from = null, hand = null;
book.addEventListener("pointerdown", (e) => {
  if (hand || e.button || e.target.closest(".doodle")) return;
  from = { x: e.clientX, y: e.clientY, id: e.pointerId, time: e.timeStamp };
});
addEventListener("pointermove", (e) => {
  if (hand?.id === e.pointerId) {
    const gone = e.timeStamp - hand.time;
    if (gone > 0) { hand.speed += ((hand.x - e.clientX) / gone - hand.speed) * Math.min(1, gone / 40); hand.time = e.timeStamp; }
    hand.x = e.clientX;
  } else if (from?.id === e.pointerId) {
    const dx = e.clientX - from.x;
    if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - from.y)) return;
    const by = dx < 0 ? 1 : -1;
    const start = from; from = null;
    if (busy || still.matches) { turn(by); return; }
    hand = { by, id: e.pointerId, from: start.x, x: e.clientX, speed: -dx / Math.max(16, e.timeStamp - start.time), time: e.timeStamp, up: false };
    try { book.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ }
    turn(by, hand);
  }
});
function release(e) {
  if (hand?.id !== e.pointerId) return false;
  if (e.timeStamp - hand.time > 90) hand.speed = 0; // held still before letting go
  hand.up = true; hand = null;
  return true;
}
addEventListener("pointercancel", (e) => { from = null; release(e); });
addEventListener("pointerup", (e) => {
  if (release(e) || from?.id !== e.pointerId) return;
  const dy = e.clientY - from.y; from = null;
  if (Math.abs(dy) > 36) return turn(dy < 0 ? 1 : -1);
  if (Math.abs(dy) > 12) return;
  const r = book.getBoundingClientRect();
  turn(at < 0 || (phone.matches ? e.clientX > innerWidth * .3 : e.clientX > r.left + r.width / 2) ? 1 : -1);
});
book.addEventListener("dragstart", (e) => e.preventDefault());
let rolled = 0, lastRoll = 0;
addEventListener("wheel", (e) => {
  if (e.ctrlKey) return;
  const now = performance.now();
  if (now - lastRoll > 250) rolled = 0;
  lastRoll = now;
  if (busy) { rolled = 0; return; }
  rolled += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (Math.abs(rolled) > 60) { turn(Math.sign(rolled)); rolled = 0; }
}, { passive: true });

// The cover shows for a moment, then opens. On phones it waits for a tap.
settle();
if (phone.matches) place(spot(true), SMALL);
// Everything heavy happens now, while the closed book lies still: once it opens, nothing should have to wait.
let started = false;
const frames = (n) => new Promise((r) => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); });
async function warmUp() {
  // the cover comes first: on a slow connection nothing else should compete with it
  if (document.readyState !== "complete") await Promise.race([new Promise((r) => addEventListener("load", r, { once: true })), pause(4000)]);
  ready(Math.max(0, at)); await frames(2);
  if (still.matches) return;
  const close = phone.matches;
  let made = close ? Ink.make(book) : null;
  if (!made) { await wakeCard(); made = await Curl.make(book, close); }
  curl = made;
  if (!curl) return;
  if (started) { if (!busy && at >= 0) prepare(); return; } // someone was quicker
  for (const p of [pages[1], pages[2], pages[3]]) {
    const c = await picture(p), ink = inkOf.get(p);
    for (const pic of [c, ink?.art, ink?.order]) if (pic && !curl.has(pic)) { await frames(1); curl.warm(pic); }
  }
  const { W, H } = size();
  curl.fit(W, H, phone.matches ? "right" : "");
  if (close) return;
  // a rehearsal nobody sees: the first time the graphics card draws something it can take most of a second
  book.classList.add("warming");
  const ink = [inkFor(pages[1]), inkFor(pages[2])], [front, back] = [pictures.get(blanks[1])?.canvas, pictures.get(pages[2])?.canvas];
  for (const t of [.2, .5, .8]) {
    if (busy) break;
    curl.draw([{ left: false, ink: { ...ink[0], done: .5 } }], !front ? [] : [{ front, back, frontInk: ink[0], backInk: ink[1], t, forward: true }]);
    await frames(2);
  }
  if (!busy) curl.clear();
  await frames(2);
  book.classList.remove("warming");
}
const warmed = warmUp().catch(() => {}).then(lay);
Promise.all([pause(1200), Promise.race([warmed, pause(5000)])]).then(() => { if (!started && !phone.matches) turn(1); }); // on phones nothing moves until it is touched
