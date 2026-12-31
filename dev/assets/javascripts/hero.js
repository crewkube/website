/* CrewKube landing page scene: a cluster floor made of hexagons, with agents
 * (blue) and existing services (grey) standing on it. Light travels along the
 * floor when one of them calls another, and a mint reply travels back.
 * No dependencies. */
;(() => {
  const NAVY = [8, 18, 64], BLUE = [64, 112, 255], MINT = [14, 230, 153], GREY = [124, 142, 196]
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
  const S = Math.sqrt(3)

  // [q, r, height, isAgent, label]: names follow the blueprints on crewkube.com
  const PODS = [
    [0, 0, 1.9, 1, "triage"], [2, -2, 1.3, 1, "log-summary"], [-2, 1, 1.5, 1, "pr-review"],
    [1, 2, 1.2, 1, "chat-assistant"], [3, 0, 1.6, 1, "log-monitor"], [-1, 3, 1.0, 1], [-1, -2, 1.2, 1],
    [4, -3, 1.0, 1], [-4, 2, 0.9, 1], [1, -4, 0.55, 0, "incident-api"], [5, -4, 0.5, 0], [3, 2, 0.5, 0],
    [5, -1, 0.5, 0], [-3, 4, 0.5, 0], [0, 5, 0.5, 0], [-5, 4, 0.45, 0], [3, -5, 0.45, 0], [-1, 1, 0.45, 0],
  ]

  function build() {
    const N = 8, verts = new Map(), edges = [], cells = new Map()
    const vid = (x, z) => {
      const k = `${Math.round(x * 50)},${Math.round(z * 50)}`
      if (!verts.has(k)) verts.set(k, { x, z, n: [], i: verts.size })
      return verts.get(k)
    }
    const seen = new Set()
    for (let q = -N; q <= N; q++) for (let r = Math.max(-N, -q - N); r <= Math.min(N, -q + N); r++) {
      const cx = S * (q + r / 2), cz = 1.5 * r, c = []
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3
        c.push(vid(cx + Math.cos(a), cz + Math.sin(a)))
      }
      cells.set(`${q},${r}`, { cx, cz, c })
      for (let k = 0; k < 6; k++) {
        const a = c[k], b = c[(k + 1) % 6], id = a.i < b.i ? `${a.i}-${b.i}` : `${b.i}-${a.i}`
        if (seen.has(id)) continue
        seen.add(id); edges.push([a, b]); a.n.push(b); b.n.push(a)
      }
    }
    const pods = PODS.map(([q, r, h, agent, label]) => ({ ...cells.get(`${q},${r}`), h, agent, label, glow: 0, mint: 0 }))
    return { edges, pods }
  }

  function route(from, to) { // shortest way along the hexagon edges
    const goal = new Set(to.c), prev = new Map(from.c.map((v) => [v, null])), queue = [...from.c]
    while (queue.length) {
      const v = queue.shift()
      if (goal.has(v)) { const p = []; for (let u = v; u; u = prev.get(u)) p.push(u); return p.reverse() }
      for (const n of v.n) if (!prev.has(n)) { prev.set(n, v); queue.push(n) }
    }
    return []
  }

  function start(hero) {
    const canvas = hero.querySelector("canvas"), ctx = canvas.getContext("2d")
    const header = document.querySelector(".md-header")
    // Paused while the phone menu covers the hero: a canvas redrawn every frame under the blurred menu kept Chrome from painting the menu
    const drawer = document.getElementById("__drawer")
    const shown = () => visible && !document.hidden && !drawer?.checked
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const { edges, pods } = build()
    const agents = pods.filter((p) => p.agent)
    let W = 0, H = 0, angle = 0.35, calls = [], frame = 0, last = 0, next = 0, visible = true, alive = true

    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 2)
      W = hero.clientWidth; H = hero.clientHeight
      canvas.width = W * d; canvas.height = H * d
      ctx.setTransform(d, 0, 0, d, 0, 0)
      if (header) hero.style.setProperty("--ck-header", header.offsetHeight + "px")
      if (still) draw()
    }
    const pitch = 0.62, sp = Math.sin(pitch), cp = Math.cos(pitch)
    const project = (x, y, z) => {
      const ca = Math.cos(angle), sa = Math.sin(angle)
      const X = x * ca - z * sa, Z = x * sa + z * ca
      const depth = 21 + Z * cp - y * sp
      const wide = W > 900, f = (wide ? Math.min(W * 0.95, H * 1.45) : Math.min(W * 1.5, H * 0.95)) / depth
      return [W * (wide ? 0.68 : 0.56) + X * f, H * (wide ? 0.54 : 0.34) - (y * cp + Z * sp) * f, depth, f]
    }
    const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke() }
    const face = (pts, fill, stroke) => {
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath()
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.stroke()
    }
    const halo = (x, y, r, c, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0))
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }

    function drawPod(p) {
      const col = p.agent ? mix(BLUE, MINT, p.mint) : mix(GREY, MINT, p.mint * 0.7)
      const lit = (p.agent ? 0.34 : 0.1) + p.glow * 0.4, k = 0.74
      const ring = (y) => p.c.map((v) => project(p.cx + (v.x - p.cx) * k, y, p.cz + (v.z - p.cz) * k))
      const low = ring(0), top = ring(p.h), mid = project(p.cx, p.h * 0.5, p.cz)
      if (p.agent) { ctx.globalCompositeOperation = "lighter"; halo(mid[0], mid[1], mid[3] * (2.1 + p.glow), col, 0.2 + p.glow * 0.25); ctx.globalCompositeOperation = "source-over" }
      ctx.lineWidth = 1.2
      const sides = [0, 1, 2, 3, 4, 5].map((i) => [i, (i + 1) % 6]).sort((a, b) => low[b[0]][2] + low[b[1]][2] - low[a[0]][2] - low[a[1]][2])
      sides.slice(3).forEach(([i, j], n) => face([low[i], low[j], top[j], top[i]], rgba(mix(NAVY, col, lit * (0.55 + n * 0.18)), 0.94), rgba(col, 0.55)))
      face(top, rgba(mix(NAVY, col, Math.min(1, lit * 1.7)), 0.97), rgba(mix(col, [255, 255, 255], 0.35), 0.95))
    }

    function drawLabel(p) { // drawn last, so no pod covers a name
      const t = project(p.cx, p.h, p.cz), y = t[1] - t[3] * 0.62 - 8
      ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace'; ctx.textAlign = "center"
      const w = ctx.measureText(p.label).width + 14
      ctx.fillStyle = "rgba(4,9,34,.78)"; ctx.beginPath(); ctx.roundRect(t[0] - w / 2, y - 14, w, 20, 6); ctx.fill()
      ctx.fillStyle = p.agent ? "#e2e9ff" : "#aab8e2"; ctx.fillText(p.label, t[0], y)
    }

    function drawCall(c) { // a bright head with a fading tail
      const n = c.path.length - 1, tail = 3.2
      ctx.lineCap = "round"
      for (let i = 0; i < n; i++) {
        const a0 = Math.max(i, c.t - tail), b0 = Math.min(i + 1, c.t)
        if (b0 <= a0) continue
        const A = c.path[i], B = c.path[i + 1], at = (t) => project(A.x + (B.x - A.x) * (t - i), 0.02, A.z + (B.z - A.z) * (t - i))
        const alpha = 1 - (c.t - b0) / tail, p = at(a0), q = at(b0)
        ctx.strokeStyle = rgba(c.col, alpha * 0.25); ctx.lineWidth = 7; line(p, q)
        ctx.strokeStyle = rgba(mix(c.col, [255, 255, 255], 0.35), alpha); ctx.lineWidth = 2; line(p, q)
        if (b0 === c.t) halo(q[0], q[1], 16, c.col, 0.7)
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H)
      ctx.lineWidth = 1
      for (const [a, b] of edges) {
        const d = Math.hypot((a.x + b.x) / 2, (a.z + b.z) / 2), al = 0.42 * Math.max(0, 1 - d / 13)
        if (al < 0.01) continue
        ctx.strokeStyle = rgba(BLUE, al); line(project(a.x, 0, a.z), project(b.x, 0, b.z))
      }
      ctx.globalCompositeOperation = "lighter"; calls.forEach(drawCall); ctx.globalCompositeOperation = "source-over"
      pods.map((p) => [project(p.cx, 0, p.cz)[2], p]).sort((a, b) => b[0] - a[0]).forEach(([, p]) => drawPod(p))
      if (W > 900) pods.forEach((p) => p.label && drawLabel(p))
    }

    function call() {
      const from = pods[(Math.random() * pods.length) | 0]
      const to = agents[(Math.random() * agents.length) | 0]
      if (from === to || calls.some((c) => c.to === to)) return
      const path = route(from, to)
      if (path.length > 2) { calls.push({ from, to, path, t: 0, col: BLUE }); from.glow = 1 }
    }

    function step(now) {
      if (!alive) return
      if (!canvas.isConnected) { alive = false; removeEventListener("scroll", onScroll); return }
      frame = shown() ? requestAnimationFrame(step) : 0
      const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now
      angle = 0.35 + Math.sin(now / 9000) * 0.28
      if (now > next) { call(); next = now + 420 }
      for (const c of calls) c.t += dt * 6.5
      calls = calls.filter((c) => {
        if (c.t < c.path.length - 1 + 3.2) { if (!c.hit && c.t >= c.path.length - 1) { c.hit = 1; c.to.glow = 1; if (c.col === MINT) c.to.mint = 1 } return true }
        if (c.col === BLUE) calls.back = (calls.back || []).concat({ from: c.to, to: c.from, path: [...c.path].reverse(), t: 0, col: MINT })
        return false
      }).concat(calls.back || [])
      for (const p of pods) { p.glow *= 1 - dt * 1.6; p.mint *= 1 - dt * 1.1 }
      draw()
    }
    const wake = () => { if (!still && !frame && shown()) { last = performance.now(); frame = requestAnimationFrame(step) } }

    function onScroll() { // light or dark header, depending on what is below it
      if (!header || !hero.isConnected) return // the page was swapped by instant navigation
      wake() // the menu may have closed without a change event
      if (hero.getBoundingClientRect().bottom > header.offsetHeight * 0.6) header.dataset.mdColorScheme = "slate"
      else delete header.dataset.mdColorScheme
    }
    new ResizeObserver(fit).observe(hero)
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake() }).observe(hero)
    document.addEventListener("visibilitychange", wake)
    drawer?.addEventListener("change", wake)
    addEventListener("scroll", onScroll, { passive: true })
    fit(); onScroll()
    if (still) { // one finished frame, no movement
      calls = [[9, 0], [10, 2], [4, 1]].map(([a, b], i) => ({ path: route(pods[a], pods[b]), t: 3 + i, col: i ? MINT : BLUE })); draw()
      document.fonts?.ready.then(draw)
    } else wake()
  }

  const init = () => {
    const hero = document.querySelector(".ck-hero")
    if (hero && !hero.dataset.ready) { hero.dataset.ready = "1"; start(hero) }
    if (!hero) delete document.querySelector(".md-header")?.dataset.mdColorScheme
  }
  // Works with and without navigation.instant
  if (window.document$) document$.subscribe(init); else init()
})()
