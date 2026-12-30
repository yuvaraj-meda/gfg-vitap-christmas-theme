/**
 * GFG × VIT-AP — Interactive Claude-Style Card Snow & Ambient Snowfall Engine
 * 1) Full-screen soft Canvas 2D falling snow (calm / flurry / blizzard).
 * 2) Every `.snow-card` gets an organic snowdrift heightfield canvas sitting
 *    right across its top edge. Moving/touching the cursor over the card
 *    physically BRUSHES the snow aside, launching sparkling airborne puffs!
 *    Snow slowly re-accumulates over time, or bursts when shaking the snowglobe.
 */
(function () {
  const SNOW_MODES = ['flurry', 'blizzard', 'calm'];
  let modeIdx = 0;

  // -------------------------------------------------------------------------
  // 1. Ambient Falling Snow Canvas
  // -------------------------------------------------------------------------
  const ambCanvas = document.getElementById('ambient-snow');
  const ambCtx = ambCanvas ? ambCanvas.getContext('2d') : null;
  let W = window.innerWidth;
  let H = window.innerHeight;
  let flakes = [];
  let wind = 0.25;
  let gust = 0;

  function resizeAmb() {
    if (!ambCanvas) return;
    W = window.innerWidth;
    H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ambCanvas.width = W * dpr;
    ambCanvas.height = H * dpr;
    ambCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeFlake(randomY = true) {
    const r = 1.0 + Math.random() * 2.8;
    return {
      x: Math.random() * (W + 80) - 40,
      y: randomY ? Math.random() * H : -10 - Math.random() * 40,
      r,
      vy: 0.45 + r * 0.48 + Math.random() * 0.4,
      vx: (Math.random() - 0.5) * 0.45,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.01 + Math.random() * 0.025,
      alpha: 0.28 + Math.random() * 0.62,
    };
  }

  function syncFlakeCount() {
    const mode = SNOW_MODES[modeIdx];
    const target = mode === 'blizzard' ? 180 : mode === 'calm' ? 28 : 88;
    while (flakes.length < target) flakes.push(makeFlake(true));
    if (flakes.length > target) flakes.length = target;
  }

  if (ambCanvas && ambCtx) {
    resizeAmb();
    syncFlakeCount();
    window.addEventListener('resize', resizeAmb);

    (function loopAmb() {
      ambCtx.clearRect(0, 0, W, H);
      const mode = SNOW_MODES[modeIdx];
      const speedMult = mode === 'blizzard' ? 2.15 : mode === 'calm' ? 0.5 : 1.0;
      gust *= 0.96;
      const effWind = (mode === 'blizzard' ? 1.45 : wind) + gust;

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.wobble += f.wobbleSpeed;
        f.x += (f.vx + effWind + Math.sin(f.wobble) * 0.45) * speedMult;
        f.y += f.vy * speedMult;

        if (f.y > H + 12) {
          flakes[i] = makeFlake(false);
          continue;
        }
        if (f.x > W + 40) f.x = -30;
        if (f.x < -40) f.x = W + 30;

        ambCtx.beginPath();
        ambCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ambCtx.fillStyle = `rgba(244, 250, 248, ${f.alpha})`;
        ambCtx.fill();
      }
      requestAnimationFrame(loopAmb);
    })();
  }

  // -------------------------------------------------------------------------
  // 2. Interactive Claude-Style Snow Caps on Every `.snow-card`
  // -------------------------------------------------------------------------
  const capRegistry = new WeakMap();
  const activeCaps = new Set();

  class SnowCap {
    constructor(card) {
      this.card = card;
      this.baseHeight = parseFloat(card.dataset.snowHeight || '11');
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'snow-cap-canvas';
      this.canvas.setAttribute('aria-hidden', 'true');
      card.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');
      this.puffs = [];
      this.bins = 48;
      this.heights = new Float32Array(this.bins);
      this.targets = new Float32Array(this.bins);
      this.seed = Math.random() * 100;
      this.dirty = true;
      this.resize();
      this.resetDrift(0.85);
      this.bind();
      activeCaps.add(this);
    }

    resize() {
      const w = Math.max(80, this.card.clientWidth + 4);
      const h = 44;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = w;
      this.h = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.bins = Math.max(26, Math.min(68, Math.round(w / 9)));
      this.heights = new Float32Array(this.bins);
      this.targets = new Float32Array(this.bins);
      this.computeTargets();
      this.dirty = true;
    }

    computeTargets() {
      for (let i = 0; i < this.bins; i++) {
        const u = i / (this.bins - 1);
        // Taper gracefully near card corners (rounded radius feel)
        const edge = Math.sin(u * Math.PI);
        const edgeMask = Math.pow(Math.max(0, edge), 0.46);
        const lump =
          0.62 +
          0.26 * Math.sin(u * Math.PI * 3.1 + this.seed) +
          0.14 * Math.cos(u * Math.PI * 6.8 + this.seed * 1.7);
        this.targets[i] = this.baseHeight * edgeMask * lump;
      }
    }

    resetDrift(fill = 1.0) {
      for (let i = 0; i < this.bins; i++) {
        this.heights[i] = this.targets[i] * fill;
      }
      this.dirty = true;
    }

    brush(clientX, clientY, radiusPx = 38, force = 1.0) {
      const rect = this.card.getBoundingClientRect();
      // Only disturb strongly if pointer is near top half / snow edge of card
      if (clientY > rect.bottom + 10 || clientY < rect.top - 34) return;
      const localX = clientX - rect.left;
      const centerRatio = Math.max(0, Math.min(1, localX / Math.max(rect.width, 1)));
      const proximity = clientY - rect.top;
      if (proximity > 90 && force < 1.2) return;

      const rNorm = radiusPx / Math.max(rect.width, 1);
      let disturbed = 0;

      for (let i = 0; i < this.bins; i++) {
        const u = i / (this.bins - 1);
        const dist = Math.abs(u - centerRatio);
        if (dist < rNorm) {
          const k = Math.cos((dist / rNorm) * (Math.PI / 2));
          const cut = Math.min(this.heights[i], (this.baseHeight * 0.52) * k * force);
          if (cut > 0.25) {
            this.heights[i] -= cut;
            // Push small berm to shoulders for satisfying realistic brushing
            const side = u < centerRatio ? i - 1 : i + 1;
            if (side >= 0 && side < this.bins) {
              this.heights[side] = Math.min(this.targets[side] * 1.38, this.heights[side] + cut * 0.22);
            }
            disturbed += cut;
          }
        }
      }

      if (disturbed > 0.6) {
        const spawnCount = Math.min(9, Math.max(2, Math.round(disturbed * 0.9)));
        for (let p = 0; p < spawnCount; p++) {
          this.puffs.push({
            x: localX + (Math.random() - 0.5) * 28,
            y: 16 + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 2.8,
            vy: -1.4 - Math.random() * 2.4,
            r: 1.5 + Math.random() * 2.6,
            life: 1,
          });
        }
        this.dirty = true;
      }
    }

    bind() {
      this.card.addEventListener('pointermove', (e) => {
        this.brush(e.clientX, e.clientY, 42, 0.72);
      }, { passive: true });
      this.card.addEventListener('pointerenter', (e) => {
        this.brush(e.clientX, e.clientY, 48, 0.9);
      }, { passive: true });
      this.card.addEventListener('pointerdown', (e) => {
        this.brush(e.clientX, e.clientY, 64, 1.35);
      }, { passive: true });
    }

    tick(dt, snowMode) {
      const regrowRate = snowMode === 'blizzard' ? 1.8 : snowMode === 'calm' ? 0.15 : 0.65;
      let changed = false;

      for (let i = 0; i < this.bins; i++) {
        const diff = this.targets[i] - this.heights[i];
        if (Math.abs(diff) > 0.04) {
          this.heights[i] += diff * Math.min(1, dt * regrowRate);
          changed = true;
        }
      }

      for (let p = this.puffs.length - 1; p >= 0; p--) {
        const pf = this.puffs[p];
        pf.x += pf.vx;
        pf.y += pf.vy;
        pf.vy += 0.12;
        pf.life -= dt * 1.9;
        if (pf.life <= 0) this.puffs.splice(p, 1);
        changed = true;
      }

      if (changed || this.dirty) {
        this.draw();
        this.dirty = false;
      }
    }

    draw() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      const baseY = 18; // aligns right onto top border of the card
      ctx.clearRect(0, 0, w, h);

      // Soft bottom frost shadow clinging under the card rim
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let i = 0; i < this.bins; i++) {
        const x = (i / (this.bins - 1)) * w;
        const y = baseY - this.heights[i];
        if (i === 0) ctx.lineTo(x, y);
        else {
          const prevX = ((i - 1) / (this.bins - 1)) * w;
          const prevY = baseY - this.heights[i - 1];
          const midX = (prevX + x) * 0.5;
          const midY = (prevY + y) * 0.5;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
        }
      }
      ctx.lineTo(w, baseY);

      // Soft scalloped drip underneath top border (Claude winter card charm!)
      for (let i = this.bins - 1; i >= 0; i--) {
        const x = (i / (this.bins - 1)) * w;
        const edge = Math.pow(Math.sin((i / (this.bins - 1)) * Math.PI), 0.7);
        const overhang = (this.heights[i] > 1.2 ? 3.2 : 0.4) * edge * (0.7 + 0.35 * Math.sin(i * 1.7 + this.seed));
        ctx.lineTo(x, baseY + overhang);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, baseY - this.baseHeight, 0, baseY + 5);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#eef6f5');
      grad.addColorStop(1, '#c8dbd8');
      ctx.shadowColor = 'rgba(220, 242, 240, 0.35)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // Subtle crystalline rim glint
      ctx.beginPath();
      for (let i = 1; i < this.bins - 1; i++) {
        const x = (i / (this.bins - 1)) * w;
        const y = baseY - this.heights[i] + 1.4;
        if (i === 1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Airborne brushed snow puffs
      for (const pf of this.puffs) {
        ctx.beginPath();
        ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 253, 252, ${Math.max(0, pf.life)})`;
        ctx.fill();
      }
    }
  }

  function mountSnowCards(root = document) {
    root.querySelectorAll('.snow-card').forEach((card) => {
      if (!capRegistry.has(card)) {
        capRegistry.set(card, new SnowCap(card));
      }
    });
  }

  let lastTs = performance.now();
  function tickCaps(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    const mode = SNOW_MODES[modeIdx];
    activeCaps.forEach((cap) => {
      if (!document.body.contains(cap.card)) {
        activeCaps.delete(cap);
        return;
      }
      cap.tick(dt, mode);
    });
    requestAnimationFrame(tickCaps);
  }
  requestAnimationFrame(tickCaps);

  window.addEventListener('resize', () => {
    activeCaps.forEach((cap) => cap.resize());
  });

  // Expose helper API for app.js & Santa!
  window.SnowFX = {
    mount: mountSnowCards,
    cycleMode() {
      modeIdx = (modeIdx + 1) % SNOW_MODES.length;
      const mode = SNOW_MODES[modeIdx];
      document.body.dataset.snow = mode;
      const label = document.getElementById('snow-label');
      if (label) label.textContent = `SNOW: ${mode.toUpperCase()}`;
      syncFlakeCount();
      return mode;
    },
    shake() {
      gust = 4.2;
      flakes.forEach((f) => { f.vx = (Math.random() - 0.35) * 3.8; });
      activeCaps.forEach((cap) => cap.resetDrift(1.25));
      for (let i = 0; i < 40; i++) flakes.push(makeFlake(true));
      setTimeout(syncFlakeCount, 2600);
    },
    splashAt(x, y) {
      activeCaps.forEach((cap) => {
        const r = cap.card.getBoundingClientRect();
        if (x >= r.left - 40 && x <= r.right + 40 && y >= r.top - 50 && y <= r.bottom + 20) {
          cap.brush(x, r.top, 70, 1.45);
        }
      });
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountSnowCards());
  } else {
    mountSnowCards();
  }
})();
