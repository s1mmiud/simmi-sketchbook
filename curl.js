"use strict";
// The turning page: one sheet of paper, bent and lit on the graphics card, laid exactly over the real pages.
// It also sketches the drawings, on the sheet while it turns and on the pages lying flat.
// Curl.make() resolves to null where WebGL is missing, and main.js then turns the page as a flat sheet.
const Curl = {
  async make(book, small) { // small: a phone, where it only sketches, on one page lying still
    const canvas = document.createElement("canvas");
    canvas.className = "curl"; canvas.setAttribute("aria-hidden", "true");
    const how = { alpha: true, antialias: !small, premultipliedAlpha: true, powerPreference: "high-performance" };
    const gl2 = canvas.getContext("webgl2", how), gl = gl2 ?? canvas.getContext("webgl", how);
    if (!gl) return null;
    const ALONG = 56, ACROSS = 10, EYE = 2600; // EYE matches the perspective of #book in style.css
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, `
      attribute vec4 spot; attribute vec2 uv; // spot: x, y, z and the angle the paper has reached there
      uniform vec2 half_; uniform float shift; varying vec2 at; varying float angle;
      void main() {
        at = uv; angle = spot.w;
        float w = 1.0 - spot.z / ${EYE}.0;
        gl_Position = vec4((spot.x + shift * w) / half_.x, -spot.y / half_.y, -spot.z / 6000.0, w);
      }`));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      ${small ? "#define SMALL" : ""}
      uniform sampler2D front, back, frontArt, frontOrder, backArt, backOrder;
      uniform float frontDone, backDone, frontSoft, backSoft, only, tall; // how much is drawn, 0 to 1. only: just the ink, for a page lying flat
      varying vec2 at; varying float angle;
      float drawn(sampler2D art, sampler2D order, vec2 p, float done, float soft) {
        p.y = (p.y - 1.0) * tall + 1.0; // a page can be taller than its drawing, which sits at the foot of it
        return step(0.0, p.y) * texture2D(art, p).a * clamp((done * (1.0 + soft) - texture2D(order, p).r) / soft, 0.0, 1.0);
      }
      void main() {
        bool facing = gl_FrontFacing;
        vec2 p = facing ? at : vec2(1.0 - at.x, at.y);
        float ink = facing ? drawn(frontArt, frontOrder, p, frontDone, frontSoft) : drawn(backArt, backOrder, p, backDone, backSoft);
        vec3 pen = vec3(.094, .086, .102);
        #ifdef SMALL
        gl_FragColor = vec4(pen * ink, ink);
        #else
        if (only > .5) { gl_FragColor = vec4(pen * ink, ink); return; }
        vec3 page = mix(facing ? texture2D(front, p).rgb : texture2D(back, p).rgb, pen, ink);
        float s = sin(angle), c = abs(cos(angle));
        // light comes from the upper left: the front catches it as it lifts, the back is turned from it
        float light = facing ? min(1.0, c + .62 * s) : c + .46 * s;
        light = mix(1.0, light, .52) - .05 * s * (1.0 - at.x);
        gl_FragColor = vec4(page * light + .035 * s * s * (facing ? 1.0 : 0.0), 1.0);
        #endif
      }`));
    gl.linkProgram(prog);
    // Asking how it went makes the browser stop everything until the graphics card has compiled it, a second or more. So wait until it is done, and only then ask.
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), quiet = gl.getExtension("KHR_parallel_shader_compile");
    if (!quiet) await wait(400); else for (let i = 0; i < 200 && !gl.isContextLost() && !gl.getProgramParameter(prog, quiet.COMPLETION_STATUS_KHR); i++) await wait(40);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const where = (n) => gl.getUniformLocation(prog, n);
    const spot = {}; for (const n of ["half_", "frontDone", "backDone", "frontSoft", "backSoft", "only", "tall", "shift"]) spot[n] = where(n);
    ["front", "back", "frontArt", "frontOrder", "backArt", "backOrder"].forEach((n, i) => gl.uniform1i(where(n), i));
    const count = (ALONG + 1) * (ACROSS + 1), spots = new Float32Array(count * 4), uvs = new Float32Array(count * 2), tris = new Uint16Array(ALONG * ACROSS * 6);
    for (let j = 0, t = 0; j < ACROSS; j++) for (let i = 0; i < ALONG; i++) {
      const a = j * (ALONG + 1) + i, b = a + ALONG + 1;
      tris.set([a, b, a + 1, a + 1, b, b + 1], t); t += 6;
    }
    const bind = (name, size) => { const b = gl.createBuffer(), l = gl.getAttribLocation(prog, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b; };
    const uvBuffer = bind("uv", 2), spotBuffer = bind("spot", 4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tris, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const textures = new Map(); // page picture -> texture
    const texture = (pic) => {
      let t = textures.get(pic);
      if (t) return t;
      t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
      const sharp = gl2 && pic instanceof HTMLImageElement; // only where the browser could not shrink a drawing to the size of the page
      if (sharp) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, sharp ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      textures.set(pic, t);
      return t;
    };
    const none = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, none);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const soft = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * x * (x * (x * 6 - 15) + 10); };
    const STIFF = .15; // how far the spine side trails behind the free edge: small for card, large for tissue
    // the angle of the paper, u of the way from spine to free edge and v of the way down. The lower corner is picked up first
    const bend = (u, v, t, forward) => {
      const go = t, late = STIFF * (1 - u) + .025 - .05 * (v - .5) * u;
      const a = go >= 1 ? Math.PI : Math.PI * soft((go - late) / (1 - STIFF - .05));
      return forward ? a : Math.PI - a;
    };
    let W = 0, H = 0, K = 0, V = 0, shape = "", lost = false;
    canvas.addEventListener("webglcontextlost", () => { lost = true; canvas.remove(); });
    book.append(canvas);
    return {
      get ok() { return !lost; },
      warm: texture, // hand a picture to the graphics card before it is needed
      has: (pic) => textures.has(pic),
      drop(pic) { const t = textures.get(pic); if (t) { gl.deleteTexture(t); textures.delete(pic); } pic?.close?.(); },
      // width and height of one page. view: on phones, the one page the canvas covers, "left" or "right"
      fit(width, height, view) {
        const k = Math.min(2, devicePixelRatio || 1);
        if (W === width && H === height && K === k && V === view) return;
        W = width; H = height; K = k; V = view;
        const mx = view ? 0 : Math.round(W * .28), my = view ? 0 : Math.round(H * .14);
        const cw = (view ? W : W * 2) + mx * 2, ch = H + my * 2, pw = Math.round(cw * k), ph = Math.round(ch * k);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        canvas.style.cssText = `width:${cw}px;height:${ch}px;transform:translate(${view === "right" ? W : -mx}px,${-my}px)`; // moved, not laid out anew
        gl.viewport(0, 0, pw, ph);
        gl.uniform2f(spot.half_, cw / 2, ch / 2); gl.uniform1f(spot.tall, H / W * .75);
        gl.uniform1f(spot.shift, view ? (view === "right" ? -W / 2 : W / 2) : 0);
        for (let j = 0, n = 0; j <= ACROSS; j++) for (let i = 0; i <= ALONG; i++) { uvs[n++] = i / ALONG; uvs[n++] = j / ACROSS; }
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer); gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
      },
      // flat: pages being sketched where they lie, { left, ink }. sheets: the ones turning, top one first, each { front, back, frontInk, backInk, t, forward }.
      // ink: { art, order, done }. t: how far the turn has come, 0 to 1.
      draw(flat, sheets) {
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        for (const { left, ink } of flat) this.mesh(left ? 1 : 0, true, 0, { [left ? "backInk" : "frontInk"]: ink });
        sheets.forEach((s, i) => this.mesh(s.t, s.forward, .4 * (sheets.length - i), s));
      },
      mesh(t, forward, lift, { front, back, frontInk, backInk }) {
        gl.uniform1f(spot.only, front ? 0 : 1);
        gl.uniform1f(spot.frontSoft, frontInk?.soft ?? .04); gl.uniform1f(spot.backSoft, backInk?.soft ?? .04);
        gl.uniform1f(spot.frontDone, frontInk ? frontInk.done : 0); gl.uniform1f(spot.backDone, backInk ? backInk.done : 0);
        [front, back, frontInk?.art, frontInk?.order, backInk?.art, backInk?.order].forEach((pic, i) => {
          const t = pic ? texture(pic) : none;
          gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        });
        const step = W / ALONG, now = [t, forward, lift, W, H].join();
        if (now !== shape) for (let j = 0, n = 0; j <= ACROSS; j++) {
          const v = j / ACROSS;
          let along = 0, up = 0, last = 0;
          for (let i = 0; i <= ALONG; i++) {
            const a = bend(i / ALONG, v, t, forward);
            if (i) { const m = (a + last) / 2; along += Math.cos(m) * step; up += Math.sin(m) * step; }
            last = a;
            spots[n++] = along; spots[n++] = (v - .5) * H; spots[n++] = up + lift; spots[n++] = a;
          }
        }
        if (now !== shape) { gl.bindBuffer(gl.ARRAY_BUFFER, spotBuffer); gl.bufferData(gl.ARRAY_BUFFER, spots, gl.DYNAMIC_DRAW); shape = now; }
        gl.drawElements(gl.TRIANGLES, tris.length, gl.UNSIGNED_SHORT, 0);
      },
      // where the free edge is, as a share of the way across: 0 on the right, 1 on the left
      edge(t, forward) {
        let along = 0;
        for (let i = 0; i < 24; i++) along += Math.cos(bend((i + .5) / 24, .5, t, forward)) / 24;
        return (1 - along) / 2;
      },
      end() { lost = true; gl.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); },
      clear() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    };
  },
};
