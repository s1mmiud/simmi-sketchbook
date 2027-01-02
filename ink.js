"use strict";
// Phones: sketches a drawing without WebGL, in a worker, so that neither the page nor the graphics card is kept busy.
// The dots of a drawing are sorted once by the moment they are drawn. After that each frame only touches the ones the pen has just reached.
// It answers to the same calls as Curl. make() gives back null where the browser cannot do this, and Curl takes over.
const Ink = {
  make(book) {
    const canvas = document.createElement("canvas");
    if (!canvas.transferControlToOffscreen || !window.Worker) return null;
    const job = () => {
      const kept = new Map(); // id -> { w, h, alpha, dots, from }: from[v] is where the dots drawn at moment v (0 to 255) start
      let canvas, pen, picture, shown = null, past = 0, next = null, due = false;
      const pixels = async (src, w, h) => {
        const pic = await createImageBitmap(await (await fetch(src)).blob());
        w ||= pic.width; h ||= Math.round(w * pic.height / pic.width);
        const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
        x.imageSmoothingQuality = "high"; x.drawImage(pic, 0, 0, w, h); pic.close();
        return x.getImageData(0, 0, w, h);
      };
      const load = async ({ id, art, order, width }) => {
        const a = await pixels(art, width), { width: w, height: h } = a, o = await pixels(order, w, h);
        const alpha = new Uint8ClampedArray(w * h), from = new Uint32Array(257);
        for (let i = 0; i < alpha.length; i++) if ((alpha[i] = a.data[i * 4 + 3]) > 2) from[o.data[i * 4] + 1]++;
        for (let v = 0; v < 256; v++) from[v + 1] += from[v];
        const dots = new Uint32Array(from[256]), at = from.slice();
        for (let i = 0; i < alpha.length; i++) if (alpha[i] > 2) dots[at[o.data[i * 4]]++] = i;
        kept.set(id, { w, h, alpha, dots, from });
      };
      const draw = () => {
        due = false;
        const k = next && kept.get(next.id);
        if (!k) { if (shown !== null) { pen.clearRect(0, 0, canvas.width, canvas.height); shown = null; } return; }
        const { id, done, soft } = next, reach = done * (1 + soft) * 255, wide = soft * 255; // the pen has come as far as reach, and the ink behind it takes wide to dry
        if (shown !== id || reach < past) {
          if (canvas.width !== k.w || canvas.height !== k.h) { canvas.width = k.w; canvas.height = k.h; }
          picture = new ImageData(k.w, k.h);
          const d = picture.data; for (let i = 0; i < d.length; i += 4) { d[i] = 24; d[i + 1] = 22; d[i + 2] = 26; }
          shown = id; past = 0;
        }
        const d = picture.data, first = Math.max(0, Math.floor(past - wide)), last = Math.min(255, Math.floor(reach));
        let top = k.h, foot = -1;
        for (let v = first; v <= last; v++) {
          const wet = Math.min(1, (reach - v) / wide);
          for (let j = k.from[v]; j < k.from[v + 1]; j++) {
            const i = k.dots[j]; d[i * 4 + 3] = k.alpha[i] * wet;
            const y = i / k.w | 0; if (y < top) top = y; if (y > foot) foot = y;
          }
        }
        past = reach;
        if (foot >= top) pen.putImageData(picture, 0, 0, 0, top, k.w, foot - top + 1);
      };
      onmessage = async ({ data }) => {
        if (data.canvas) { canvas = data.canvas; pen = canvas.getContext("2d"); return; }
        if (data.drop) { kept.delete(data.drop); return; }
        if (data.art) { let fine = true; try { await load(data); } catch { fine = false; } postMessage({ id: data.id, fine }); return; }
        next = data.id ? data : null; // only the latest counts, should this phone fall behind
        if (!due) { due = true; setTimeout(draw, 0); }
      };
    };
    let worker, lost = false, busy = false, W = 0, H = 0, V = "";
    const waiting = new Map();
    try {
      worker = new Worker(URL.createObjectURL(new Blob([`(${job})()`], { type: "text/javascript" })));
      const sheet = canvas.transferControlToOffscreen(); worker.postMessage({ canvas: sheet }, [sheet]);
    } catch { return null; }
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.fine); waiting.delete(data.id); };
    worker.onerror = () => { lost = true; waiting.forEach((ok) => ok(false)); waiting.clear(); canvas.remove(); };
    canvas.className = "curl"; canvas.setAttribute("aria-hidden", "true"); book.append(canvas);
    let count = 0;
    return {
      get ok() { return !lost; },
      // resolves to what stands for the drawing here: its number in the worker
      load: (art, order, width) => new Promise((ok) => {
        const id = ++count, full = (src) => new URL(src, location.href).href;
        waiting.set(id, (fine) => ok(fine ? id : null)); worker.postMessage({ id, art: full(art), order: full(order), width });
      }),
      warm() {}, has: () => true,
      drop(id) { if (typeof id === "number") worker.postMessage({ drop: id }); },
      fit(w, h, view) {
        if (w === W && h === H && view === V) return;
        W = w; H = h; V = view;
        canvas.style.cssText = `width:${W}px;height:${W * 4 / 3}px;transform:translate(${view === "right" ? W : 0}px,${H - W * 4 / 3}px)`; // a drawing sits at the foot of its page
      },
      draw(flat) {
        const ink = flat[0]?.ink;
        if (ink) { busy = true; worker.postMessage({ id: ink.art, done: ink.done, soft: ink.soft }); } else this.clear();
      },
      clear() { if (busy) { busy = false; worker.postMessage({}); } },
      end() { lost = true; worker.terminate(); canvas.remove(); },
    };
  },
};
