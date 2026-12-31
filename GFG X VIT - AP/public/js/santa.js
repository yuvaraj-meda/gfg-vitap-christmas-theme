/**
 * GFG × VIT-AP — Interactive Flying Santa & Reindeer Sleigh
 * Whenever the user clicks or touches something on the page, Santa flies across
 * in a curved GSAP arc trailing golden stardust & snow puffs, then lands right there!
 */
(function () {
  const rig = document.getElementById('santa-rig');
  const trail = document.getElementById('santa-trail');
  const bubble = document.getElementById('santa-bubble');
  if (!rig || !trail || !bubble) return;

  const MESSAGES = [
    'HO HO CODE!',
    'SHIPPED ↗',
    'AC +100 ✓',
    'O(1) SLEIGH!',
    'STAY FROSTY!',
    'MERGED PR ★',
    'JOY.EXE',
    'GFG × VIT-AP',
  ];

  const RIG_W = 168;
  const RIG_H = 62;
  let curX = Math.max(40, window.innerWidth * 0.62);
  let curY = 112;
  let facing = 1; // 1 = right, -1 = left
  let flying = false;
  let bubbleTimer = null;
  let trailTimer = null;
  let activeTween = null;

  function applyTransform(x, y, rot = 0, scaleY = 1) {
    rig.style.transform = `translate3d(${x - RIG_W * 0.5}px, ${y - RIG_H * 0.85}px, 0) scaleX(${facing}) scaleY(${scaleY}) rotate(${rot}deg)`;
    // Keep speech bubble readable regardless of flip
    bubble.style.transform = `scaleX(${facing})`;
  }

  applyTransform(curX, curY, 0, 1);
  rig.classList.add('landed');

  function spawnSpark(x, y) {
    const el = document.createElement('span');
    el.className = 'santa-spark';
    el.style.left = `${x + (Math.random() - 0.5) * 18}px`;
    el.style.top = `${y + (Math.random() - 0.5) * 14}px`;
    trail.appendChild(el);
    const dx = (Math.random() - 0.5) * 28;
    const dy = 10 + Math.random() * 24;
    if (window.gsap) {
      gsap.to(el, {
        x: dx,
        y: dy,
        scale: 0,
        opacity: 0,
        duration: 0.75 + Math.random() * 0.35,
        ease: 'power2.out',
        onComplete: () => el.remove(),
      });
    } else {
      setTimeout(() => el.remove(), 650);
    }
  }

  function spawnSnowBurst(x, y) {
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('span');
      p.className = 'santa-puff';
      const sz = 5 + Math.random() * 8;
      p.style.width = `${sz}px`;
      p.style.height = `${sz}px`;
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      trail.appendChild(p);
      const angle = Math.PI + (Math.random() - 0.5) * Math.PI * 1.1;
      const dist = 20 + Math.random() * 44;
      if (window.gsap) {
        gsap.to(p, {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist * 0.6 + 8,
          scale: 0.1,
          opacity: 0,
          duration: 0.65 + Math.random() * 0.3,
          ease: 'power2.out',
          onComplete: () => p.remove(),
        });
      } else {
        setTimeout(() => p.remove(), 500);
      }
    }
  }

  function showBubble(text) {
    bubble.textContent = text || MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
    bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 2200);
  }

  function reportLanding() {
    fetch('/api/santa/visit', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.santa_landings === 'number') {
          const el = document.getElementById('stat-santa');
          if (el) el.textContent = String(data.santa_landings).padStart(3, '0');
        }
      })
      .catch(() => {});
  }

  function flyTo(targetX, targetY, label = null, countVisit = true) {
    const clampedX = Math.max(RIG_W * 0.45, Math.min(window.innerWidth - RIG_W * 0.45, targetX));
    const clampedY = Math.max(82, Math.min(window.innerHeight - 28, targetY));

    const startX = curX;
    const startY = curY;
    const dx = clampedX - startX;
    const dy = clampedY - startY;
    const dist = Math.hypot(dx, dy);
    if (dist < 14) {
      showBubble(label);
      spawnSnowBurst(clampedX, clampedY);
      return;
    }

    facing = dx >= 0 ? 1 : -1;
    flying = true;
    rig.classList.remove('landed');
    bubble.classList.remove('show');

    if (activeTween) activeTween.kill();
    clearInterval(trailTimer);

    const dur = Math.max(0.55, Math.min(1.25, dist / 620));
    const arcHeight = Math.min(165, Math.max(55, dist * 0.28));
    const state = { t: 0 };

    trailTimer = setInterval(() => {
      spawnSpark(curX - facing * 48, curY - 12);
    }, 45);

    const updatePos = () => {
      const p = state.t;
      const eased = 1 - Math.pow(1 - p, 3);
      curX = startX + dx * eased;
      // Smooth upward parabolic sleigh arc
      curY = startY + dy * eased - Math.sin(p * Math.PI) * arcHeight;
      // Gentle banking pitch along the curve
      const bank = Math.cos(p * Math.PI) * -14;
      applyTransform(curX, curY, bank, 1);
    };

    const finish = () => {
      clearInterval(trailTimer);
      flying = false;
      rig.classList.add('landed');
      applyTransform(curX, curY, 0, 0.88);
      setTimeout(() => applyTransform(curX, curY, 0, 1.04), 85);
      setTimeout(() => applyTransform(curX, curY, 0, 1), 185);
      spawnSnowBurst(curX, curY);
      if (window.SnowFX) window.SnowFX.splashAt(curX, curY);
      showBubble(label);
      if (countVisit) reportLanding();
    };

    if (window.gsap) {
      activeTween = gsap.to(state, {
        t: 1,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: updatePos,
        onComplete: finish,
      });
    } else {
      const t0 = performance.now();
      const step = (now) => {
        state.t = Math.min(1, (now - t0) / (dur * 1000));
        updatePos();
        if (state.t < 1) requestAnimationFrame(step);
        else finish();
      };
      requestAnimationFrame(step);
    }
  }

  // Click / touch ANY element on the page -> Santa lands RIGHT there!
  document.addEventListener(
    'pointerdown',
    (e) => {
      // Don't interrupt typing inside forms or modal controls
      const tag = e.target.closest('input, textarea, select, .modal-card, .admin-drawer');
      if (tag) return;

      // If user clicked a card, snap gracefully onto the top snow edge right above pointer X!
      const card = e.target.closest('.snow-card, .gallery-item');
      let tx = e.clientX;
      let ty = e.clientY;
      let label = null;
      if (card) {
        const r = card.getBoundingClientRect();
        ty = Math.max(88, Math.min(window.innerHeight - 36, r.top + 4));
        tx = Math.max(r.left + 44, Math.min(r.right - 44, e.clientX));
        if (card.classList.contains('event-card')) label = 'EVENT RSVP ★';
        else if (card.classList.contains('member-card')) label = 'HERO FOUND ✦';
        else if (card.classList.contains('pillar-card')) label = 'LEVEL UP!';
        else if (card.classList.contains('role-card')) label = 'APPLY NOW!';
      }
      flyTo(tx, ty, label, true);
    },
    { passive: true }
  );

  // Subtle idle greeting glide shortly after page load
  setTimeout(() => {
    if (!flying) {
      flyTo(window.innerWidth * 0.72, 138, 'HO HO CODE!', false);
    }
  }, 1100);

  // Gentle breathing bob when perched
  setInterval(() => {
    if (!flying) {
      curX = Math.max(RIG_W * 0.45, Math.min(window.innerWidth - RIG_W * 0.45, curX));
      applyTransform(curX, curY + Math.sin(performance.now() * 0.004) * 2.5, 0, 1);
    }
  }, 90);

  window.SantaFX = {
    summonRandom() {
      const rx = 120 + Math.random() * Math.max(200, window.innerWidth - 240);
      const ry = 120 + Math.random() * Math.min(340, window.innerHeight * 0.48);
      flyTo(rx, ry, 'BLIZZARD TIME! ❄', true);
    },
    flyTo,
  };
})();
