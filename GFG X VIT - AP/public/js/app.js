/**
 * GFG × VIT-AP — Winter Edition 2026 Frontend Controller
 * Smooth Lenis scrolling + GSAP ScrollTrigger + live Starlette SQLite APIs.
 */
(function () {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  function toast(msg, isErr = false) {
    const box = document.getElementById('toast-container');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  // -------------------------------------------------------------------------
  // 1. Lenis Smooth Scroll + GSAP Choreography
  // -------------------------------------------------------------------------
  let lenis = null;
  if (window.Lenis) {
    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      function raf(t) {
        lenis.raf(t);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }
  }

  // Smooth anchor scrolling
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-scroll-to]');
    if (!trigger) return;
    const sel = trigger.getAttribute('data-scroll-to');
    const target = document.querySelector(sel);
    if (!target) return;
    e.preventDefault();
    document.getElementById('mobile-drawer')?.classList.remove('open');
    if (lenis) lenis.scrollTo(target, { offset: -64 });
    else target.scrollIntoView({ behavior: 'smooth' });
  });

  // Mobile nav drawer
  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    document.getElementById('mobile-drawer')?.classList.toggle('open');
  });

  // Snow & Shake controls
  document.getElementById('snow-toggle')?.addEventListener('click', () => {
    const mode = window.SnowFX?.cycleMode();
    toast(`Snowfall set to ${mode?.toUpperCase()}`);
  });
  document.getElementById('shake-snow')?.addEventListener('click', () => {
    window.SnowFX?.shake();
    window.SantaFX?.summonRandom();
    toast('Snowglobe shaken! ❄');
  });

  // Hero & scroll reveals via GSAP
  if (window.gsap) {
    gsap.from('.hero-meta-strip > *', {
      y: -14,
      opacity: 0,
      duration: 0.7,
      stagger: 0.08,
      ease: 'power3.out',
    });
    gsap.from('.hero-kicker, .hero-row', {
      y: 36,
      opacity: 0,
      duration: 0.95,
      stagger: 0.12,
      ease: 'power4.out',
      delay: 0.1,
    });
    gsap.from('.stats-fragment-grid .stat-card', {
      y: 24,
      opacity: 0,
      duration: 0.75,
      stagger: 0.08,
      ease: 'power3.out',
      delay: 0.35,
    });
    if (window.ScrollTrigger) {
      document.querySelectorAll('.section-header, .about-bento .bento-card, .pillars-grid .pillar-card').forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.75,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        });
      });
    }
  }

  // -------------------------------------------------------------------------
  // 2. Modals Helper
  // -------------------------------------------------------------------------
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    if (lenis) lenis.stop();
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    if (lenis) lenis.start();
  }
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close]');
    if (closeBtn) closeModal(closeBtn.getAttribute('data-close'));
    if (e.target.classList.contains('modal-backdrop')) {
      closeModal(e.target.id);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.open').forEach((m) => closeModal(m.id));
      document.getElementById('admin-drawer')?.classList.remove('open');
    }
  });

  // -------------------------------------------------------------------------
  // 3. Load Health Stats
  // -------------------------------------------------------------------------
  async function loadStats() {
    try {
      const r = await fetch('/api/health');
      const d = await r.json();
      const s = d.stats || {};
      document.getElementById('stat-events').textContent = String(s.events ?? 0).padStart(2, '0');
      document.getElementById('stat-members').textContent = String(s.core_members ?? 0).padStart(2, '0');
      document.getElementById('stat-regs').textContent = String(s.registrations ?? 0).padStart(2, '0');
      document.getElementById('stat-santa').textContent = String(s.santa_landings ?? 0).padStart(3, '0');
    } catch (e) {
      console.warn('Stats load failed:', e);
    }
  }

  // -------------------------------------------------------------------------
  // 4. Events (Filter + Live Registration)
  // -------------------------------------------------------------------------
  let cachedEvents = [];
  async function loadEvents(cat = 'all') {
    const grid = document.getElementById('events-grid');
    try {
      const url = cat && cat !== 'all' ? `/api/events?category=${encodeURIComponent(cat)}` : '/api/events';
      const r = await fetch(url);
      const d = await r.json();
      cachedEvents = d.events || [];
      if (!cachedEvents.length) {
        grid.innerHTML = `<p class="side-copy">No events found in this category yet.</p>`;
        return;
      }
      grid.innerHTML = cachedEvents
        .map((ev) => {
          const pct = Math.min(100, Math.round((ev.registered / Math.max(1, ev.capacity)) * 100));
          const featCls = ev.featured && cat === 'all' ? ' featured' : '';
          return `
            <article class="event-card snow-card${featCls}" data-snow-height="${ev.featured ? 15 : 11}">
              <div class="event-media">
                <img src="${esc(ev.image)}" alt="${esc(ev.title)}" loading="lazy" />
                <div class="event-date-badge">
                  <span class="m">${esc(ev.month_short)}</span>
                  <span class="d">${esc(ev.day_num)}</span>
                </div>
              </div>
              <div class="event-body">
                <div class="frag-top">
                  <span class="frag-chip ${ev.featured ? 'gold' : 'emerald'}">${esc(ev.category)}</span>
                  <span class="frag-idx">${ev.featured ? 'FLAGSHIP ✦' : esc(ev.status.toUpperCase())}</span>
                </div>
                <h3 class="event-title">${esc(ev.title)}</h3>
                <p class="event-desc">${esc(ev.description)}</p>
                <div class="event-meta">
                  <span>◷ ${esc(ev.date_label)}</span>
                  <span>◎ ${esc(ev.venue)}</span>
                </div>
                <div class="seat-bar"><div class="seat-bar-fill" style="width:${Math.max(4, pct)}%"></div></div>
                <div class="event-foot">
                  <span class="seats-txt">${ev.seats_left} / ${ev.capacity} seats open</span>
                  <button class="btn ${ev.seats_left > 0 ? 'btn-emerald' : 'btn-ghost'}" data-reg-id="${ev.id}" ${ev.seats_left === 0 ? 'disabled' : ''}>
                    ${ev.seats_left > 0 ? 'Register ↗' : 'Full'}
                  </button>
                </div>
              </div>
            </article>`;
        })
        .join('');
      window.SnowFX?.mount(grid);
    } catch (e) {
      grid.innerHTML = `<p class="side-copy">Could not load events from backend.</p>`;
    }
  }

  document.getElementById('event-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    document.querySelectorAll('#event-filters .filter-chip').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    loadEvents(btn.dataset.cat);
  });

  document.getElementById('events-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-reg-id]');
    if (!btn) return;
    const ev = cachedEvents.find((x) => x.id === Number(btn.dataset.regId));
    if (!ev) return;
    document.getElementById('reg-event-id').value = ev.id;
    document.getElementById('event-modal-cat').textContent = `${ev.category.toUpperCase()} · REGISTRATION`;
    document.getElementById('event-modal-title').textContent = ev.title;
    document.getElementById('event-modal-meta').textContent = `${ev.date_label} · ${ev.venue} · ${ev.seats_left} seats remaining`;
    document.getElementById('reg-feedback').textContent = '';
    document.getElementById('reg-pass-box').hidden = true;
    document.getElementById('event-reg-form').hidden = false;
    openModal('event-modal');
  });

  document.getElementById('event-reg-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('reg-event-id').value;
    const fb = document.getElementById('reg-feedback');
    fb.className = 'form-feedback';
    fb.textContent = 'Reserving your seat...';
    const payload = {
      full_name: document.getElementById('reg-name').value.trim(),
      reg_no: document.getElementById('reg-no').value.trim(),
      email: document.getElementById('reg-email').value.trim(),
      branch: document.getElementById('reg-branch').value.trim(),
      year: document.getElementById('reg-year').value,
    };
    try {
      const r = await fetch(`/api/events/${id}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) {
        fb.className = 'form-feedback err';
        fb.textContent = d.error || 'Registration failed.';
        return;
      }
      document.getElementById('event-reg-form').hidden = true;
      document.getElementById('reg-pass-box').hidden = false;
      document.getElementById('reg-pass-code').textContent = d.pass_code;
      document.getElementById('reg-pass-msg').textContent = d.message;
      e.target.reset();
      toast(`Seat confirmed! Pass: ${d.pass_code}`);
      loadEvents(document.querySelector('#event-filters .active')?.dataset.cat || 'all');
      loadStats();
    } catch {
      fb.className = 'form-feedback err';
      fb.textContent = 'Network error. Please retry.';
    }
  });

  // -------------------------------------------------------------------------
  // 5. Flashback Gallery + Lightbox
  // -------------------------------------------------------------------------
  async function loadGallery() {
    const grid = document.getElementById('gallery-grid');
    try {
      const r = await fetch('/api/gallery');
      const d = await r.json();
      grid.innerHTML = (d.items || [])
        .map(
          (item) => `
          <figure class="gallery-item" data-src="${esc(item.src)}" data-cap="${esc(item.caption)} · ${esc(item.year)}">
            <img src="${esc(item.src)}" alt="${esc(item.caption)}" loading="lazy" />
            <figcaption class="gallery-cap">
              <span>${esc(item.caption)}</span>
              <span style="color:var(--gold)">${esc(item.year)}</span>
            </figcaption>
          </figure>`
        )
        .join('');
    } catch {
      grid.innerHTML = '';
    }
  }

  document.getElementById('gallery-grid')?.addEventListener('click', (e) => {
    const fig = e.target.closest('.gallery-item');
    if (!fig) return;
    document.getElementById('lightbox-img').src = fig.dataset.src;
    document.getElementById('lightbox-caption').textContent = fig.dataset.cap;
    openModal('lightbox-modal');
  });

  // -------------------------------------------------------------------------
  // 6. Team Directory (All 23 real members + Search + Drawer)
  // -------------------------------------------------------------------------
  let cachedMembers = [];
  let curDept = 'all';
  let searchTimer = null;

  async function loadTeam() {
    const grid = document.getElementById('team-grid');
    const q = document.getElementById('team-search')?.value.trim() || '';
    const params = new URLSearchParams();
    if (curDept !== 'all') params.set('department', curDept);
    if (q) params.set('q', q);
    try {
      const r = await fetch(`/api/team?${params.toString()}`);
      const d = await r.json();
      cachedMembers = d.members || [];
      if (!cachedMembers.length) {
        grid.innerHTML = `<p class="side-copy">No team members match your filter.</p>`;
        return;
      }
      grid.innerHTML = cachedMembers
        .map(
          (m) => `
          <article class="member-card snow-card ${m.is_lead ? 'is-lead' : ''}" data-snow-height="${m.is_lead ? 12 : 9}" data-mid="${m.id}">
            <div class="member-photo-wrap">
              <img src="${esc(m.photo)}" alt="${esc(m.name)}" loading="lazy" />
              ${m.is_lead ? '<span class="lead-tag">LEAD</span>' : ''}
            </div>
            <div>
              <h3 class="member-name">${esc(m.name)}</h3>
              <div class="member-role">${esc(m.role)} · ${esc(m.department)}</div>
            </div>
            <div class="member-skills">
              ${m.skills.slice(0, 3).map((s) => `<span class="skill-pill">${esc(s)}</span>`).join('')}
            </div>
          </article>`
        )
        .join('');
      window.SnowFX?.mount(grid);
    } catch {
      grid.innerHTML = `<p class="side-copy">Unable to load team directory.</p>`;
    }
  }

  document.getElementById('team-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    document.querySelectorAll('#team-filters .filter-chip').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    curDept = btn.dataset.dept;
    loadTeam();
  });

  document.getElementById('team-search')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadTeam, 220);
  });

  document.getElementById('team-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-mid]');
    if (!card) return;
    const m = cachedMembers.find((x) => x.id === Number(card.dataset.mid));
    if (!m) return;
    const links = [
      m.linkedin ? `<a class="social-tile" href="${esc(m.linkedin)}" target="_blank" rel="noopener">LinkedIn <span>↗</span></a>` : '',
      m.github ? `<a class="social-tile" href="${esc(m.github)}" target="_blank" rel="noopener">GitHub <span>↗</span></a>` : '',
      m.instagram ? `<a class="social-tile" href="${esc(m.instagram)}" target="_blank" rel="noopener">Instagram <span>↗</span></a>` : '',
    ].filter(Boolean).join('');

    document.getElementById('member-modal-body').innerHTML = `
      <div class="member-profile-top">
        <img src="${esc(m.photo)}" alt="${esc(m.name)}" />
        <div>
          <span class="frag-chip ${m.is_lead ? 'gold' : 'emerald'}">${esc(m.department)}</span>
          <h3 class="modal-title">${esc(m.name)}</h3>
          <div class="member-role">${esc(m.role)}</div>
          <div class="member-skills" style="margin-top:12px;">
            ${m.skills.map((s) => `<span class="skill-pill">${esc(s)}</span>`).join('')}
          </div>
        </div>
      </div>
      <p class="side-copy">${esc(m.bio)}</p>
      <div class="member-stats-row">
        <div class="m-stat"><strong>${m.contributions}</strong><span>Contributions</span></div>
        <div class="m-stat"><strong>${m.projects}</strong><span>Projects</span></div>
        <div class="m-stat"><strong>${m.experience_months}m</strong><span>Experience</span></div>
      </div>
      ${links ? `<div class="social-links-grid">${links}</div>` : ''}
    `;
    openModal('member-modal');
  });

  // -------------------------------------------------------------------------
  // 7. Recruiting Roles & Apply Modal
  // -------------------------------------------------------------------------
  let cachedRoles = [];
  async function loadRoles() {
    const grid = document.getElementById('roles-grid');
    try {
      const r = await fetch('/api/roles');
      const d = await r.json();
      cachedRoles = d.roles || [];
      grid.innerHTML = cachedRoles
        .map(
          (role) => `
          <article class="role-card snow-card" data-snow-height="12">
            <div class="frag-top">
              <span class="frag-chip emerald">${esc(role.department)}</span>
              <span class="frag-idx">${role.openings} OPENINGS</span>
            </div>
            <h3>${esc(role.title)}</h3>
            <p>${esc(role.summary)}</p>
            <div class="member-skills">
              ${role.tags.map((t) => `<span class="skill-pill">${esc(t)}</span>`).join('')}
            </div>
            <div class="role-foot">
              <span class="seats-txt">Winter ’26 Intake</span>
              <button class="btn btn-outline-emerald" data-apply-id="${role.id}">Apply Now ↗</button>
            </div>
          </article>`
        )
        .join('');
      window.SnowFX?.mount(grid);
    } catch {
      grid.innerHTML = `<p class="side-copy">Open roles temporarily unavailable.</p>`;
    }
  }

  document.getElementById('roles-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-apply-id]');
    if (!btn) return;
    const role = cachedRoles.find((x) => x.id === Number(btn.dataset.applyId));
    if (!role) return;
    document.getElementById('apply-role-id').value = role.id;
    document.getElementById('apply-dept').value = role.department;
    document.getElementById('apply-modal-title').textContent = role.title;
    document.getElementById('apply-feedback').textContent = '';
    openModal('apply-modal');
  });

  document.getElementById('apply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('apply-feedback');
    const payload = {
      role_id: document.getElementById('apply-role-id').value,
      department: document.getElementById('apply-dept').value,
      full_name: document.getElementById('apply-name').value.trim(),
      reg_no: document.getElementById('apply-regno').value.trim(),
      email: document.getElementById('apply-email').value.trim(),
      portfolio: document.getElementById('apply-portfolio').value.trim(),
      pitch: document.getElementById('apply-pitch').value.trim(),
    };
    try {
      const r = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) {
        fb.className = 'form-feedback err';
        fb.textContent = d.error || 'Could not submit application.';
        return;
      }
      fb.className = 'form-feedback ok';
      fb.textContent = d.message;
      e.target.reset();
      toast('Application submitted!');
      setTimeout(() => closeModal('apply-modal'), 1400);
    } catch {
      fb.className = 'form-feedback err';
      fb.textContent = 'Network error. Please retry.';
    }
  });

  // -------------------------------------------------------------------------
  // 8. Newsletter & Contact Forms
  // -------------------------------------------------------------------------
  document.getElementById('newsletter-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('newsletter-feedback');
    const email = document.getElementById('newsletter-email').value.trim();
    try {
      const r = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await r.json();
      fb.className = 'form-feedback ' + (r.ok ? 'ok' : 'err');
      fb.textContent = d.message || d.error;
      if (r.ok) {
        e.target.reset();
        toast(d.message);
      }
    } catch {
      fb.className = 'form-feedback err';
      fb.textContent = 'Connection failed.';
    }
  });

  document.getElementById('contact-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('contact-feedback');
    const payload = {
      first_name: document.getElementById('cf-first').value.trim(),
      last_name: document.getElementById('cf-last').value.trim(),
      email: document.getElementById('cf-email').value.trim(),
      phone: document.getElementById('cf-phone').value.trim(),
      department_type: document.getElementById('cf-dept').value.trim(),
      message: document.getElementById('cf-msg').value.trim(),
    };
    try {
      const r = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      fb.className = 'form-feedback ' + (r.ok ? 'ok' : 'err');
      fb.textContent = d.message || d.error;
      if (r.ok) {
        e.target.reset();
        toast('Message sent to chapter desk!');
      }
    } catch {
      fb.className = 'form-feedback err';
      fb.textContent = 'Connection failed.';
    }
  });

  // -------------------------------------------------------------------------
  // 9. Admin Console Drawer (Live SQLite Overview + Event CRUD)
  // -------------------------------------------------------------------------
  let adminToken = sessionStorage.getItem('gfg_admin_token') || '';
  let adminData = null;
  let adminTab = 'events';

  const adminDrawer = document.getElementById('admin-drawer');
  document.getElementById('open-admin')?.addEventListener('click', () => {
    adminDrawer.classList.add('open');
    if (adminToken) fetchAdminOverview();
  });
  document.getElementById('close-admin')?.addEventListener('click', () => {
    adminDrawer.classList.remove('open');
  });

  document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('admin-login-feedback');
    const passcode = document.getElementById('admin-pass').value;
    try {
      const r = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const d = await r.json();
      if (!r.ok) {
        fb.className = 'form-feedback err';
        fb.textContent = d.error || 'Denied.';
        return;
      }
      adminToken = d.token;
      sessionStorage.setItem('gfg_admin_token', adminToken);
      fb.textContent = '';
      fetchAdminOverview();
    } catch {
      fb.className = 'form-feedback err';
      fb.textContent = 'Server unreachable.';
    }
  });

  async function fetchAdminOverview() {
    try {
      const r = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (r.status === 401) {
        adminToken = '';
        sessionStorage.removeItem('gfg_admin_token');
        document.getElementById('admin-login-view').hidden = false;
        document.getElementById('admin-dash-view').hidden = true;
        return;
      }
      adminData = await r.json();
      document.getElementById('admin-login-view').hidden = true;
      document.getElementById('admin-dash-view').hidden = false;
      renderAdminTab();
    } catch {
      toast('Could not load admin overview', true);
    }
  }

  function renderAdminTab() {
    if (!adminData) return;
    const box = document.getElementById('admin-tab-content');
    if (adminTab === 'events') {
      box.innerHTML = adminData.events
        .map(
          (ev) => `
          <div class="admin-row">
            <div>
              <strong>${esc(ev.title)}</strong>
              <small>${esc(ev.category)} · ${esc(ev.date_label)} · ${ev.registered}/${ev.capacity} reg</small>
            </div>
            <button class="del-btn" data-del-ev="${ev.id}">DEL</button>
          </div>`
        )
        .join('');
    } else if (adminTab === 'regs') {
      box.innerHTML = adminData.registrations.length
        ? adminData.registrations
            .map(
              (x) => `<div class="admin-row"><div><strong>${esc(x.full_name)} (${esc(x.reg_no)})</strong><small>${esc(x.event_title)} · ${esc(x.email)} · ${esc(x.branch)}</small></div></div>`
            )
            .join('')
        : `<p class="side-copy">No registrations yet — try registering for an event!</p>`;
    } else if (adminTab === 'apps') {
      box.innerHTML = adminData.applications.length
        ? adminData.applications
            .map(
              (x) => `<div class="admin-row"><div><strong>${esc(x.full_name)} · ${esc(x.role_title || x.department)}</strong><small>${esc(x.reg_no)} · ${esc(x.email)} — ${esc(x.pitch.slice(0, 80))}</small></div></div>`
            )
            .join('')
        : `<p class="side-copy">No applications submitted yet.</p>`;
    } else if (adminTab === 'msgs') {
      box.innerHTML = adminData.contacts.length
        ? adminData.contacts
            .map(
              (x) => `<div class="admin-row"><div><strong>${esc(x.first_name)} ${esc(x.last_name)}</strong><small>${esc(x.email)} · ${esc(x.department_type)}</small><small>${esc(x.message)}</small></div></div>`
            )
            .join('')
        : `<p class="side-copy">No contact messages yet.</p>`;
    } else {
      box.innerHTML = adminData.subscribers.length
        ? adminData.subscribers
            .map((x) => `<div class="admin-row"><div><strong>${esc(x.email)}</strong><small>${esc(x.created_at)}</small></div></div>`)
            .join('')
        : `<p class="side-copy">No newsletter subscribers yet.</p>`;
    }
  }

  document.querySelector('.admin-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-atab]');
    if (!btn) return;
    document.querySelectorAll('.admin-tabs .filter-chip').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    adminTab = btn.dataset.atab;
    renderAdminTab();
  });

  document.getElementById('admin-tab-content')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-ev]');
    if (!btn) return;
    const id = btn.dataset.delEv;
    const r = await fetch(`/api/events/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (r.ok) {
      toast('Event deleted');
      await fetchAdminOverview();
      loadEvents();
      loadStats();
    }
  });

  document.getElementById('admin-new-event-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById('ae-title').value.trim(),
      category: document.getElementById('ae-cat').value,
      date_label: document.getElementById('ae-date').value.trim(),
      venue: document.getElementById('ae-venue').value.trim(),
      capacity: Number(document.getElementById('ae-cap').value) || 150,
      description: document.getElementById('ae-desc').value.trim(),
    };
    const r = await fetch('/api/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      e.target.reset();
      toast('New event published!');
      await fetchAdminOverview();
      loadEvents();
      loadStats();
    } else {
      const d = await r.json();
      toast(d.error || 'Could not publish event', true);
    }
  });

  // Boot all live sections
  loadStats();
  loadEvents();
  loadGallery();
  loadTeam();
  loadRoles();
})();
