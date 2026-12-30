/**
 * GFG × VIT-AP — Hybrid API Adapter
 * Uses the real Starlette + SQLite backend when running on localhost/Render/Railway.
 * When deployed statically on GitHub Pages (no Python backend), transparently falls
 * back to `./data/seed.json` + localStorage so EVERY interactive feature still works!
 */
(function () {
  const nativeFetch = window.fetch.bind(window);
  const STORE_KEY = 'gfg_vitap_static_state_v1';
  const DEMO_PASS = 'gfg-winter-2026';
  let staticMode = false;
  let statePromise = null;

  async function loadState() {
    if (statePromise) return statePromise;
    statePromise = (async () => {
      try {
        const saved = localStorage.getItem(STORE_KEY);
        if (saved) return JSON.parse(saved);
      } catch {}
      const r = await nativeFetch('./data/seed.json');
      const seed = await r.json();
      const fresh = {
        events: seed.events || [],
        members: seed.members || [],
        roles: seed.roles || [],
        gallery: seed.gallery || [],
        registrations: [],
        applications: [],
        contacts: [],
        subscribers: [],
        santa_landings: seed.santa_landings || 148,
      };
      saveState(fresh);
      return fresh;
    })();
    return statePromise;
  }

  function saveState(st) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(st));
    } catch {}
  }

  function jsonResp(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  function eventWithCounts(st, ev) {
    const regCount = st.registrations.filter((x) => x.event_id === ev.id).length;
    return {
      ...ev,
      registered: regCount,
      seats_left: Math.max(0, ev.capacity - regCount),
    };
  }

  function isStaticToken(headers) {
    const auth =
      headers instanceof Headers
        ? headers.get('Authorization') || ''
        : (headers && (headers.Authorization || headers.authorization)) || '';
    return auth.startsWith('Bearer static-demo-');
  }

  async function handleStatic(rawUrl, options = {}) {
    const st = await loadState();
    const u = new URL(rawUrl, window.location.href);
    const path = u.pathname.replace(/^.*?(\/api\/)/, '/api/');
    const method = (options.method || 'GET').toUpperCase();
    let body = {};
    if (options.body && typeof options.body === 'string') {
      try {
        body = JSON.parse(options.body);
      } catch {}
    }

    if (path === '/api/health' && method === 'GET') {
      return jsonResp({
        ok: true,
        mode: 'static-pages',
        chapter: 'GeeksforGeeks × VIT-AP',
        theme: 'Winter Editorial 2026',
        stats: {
          events: st.events.length,
          core_members: st.members.length,
          registrations: st.registrations.length,
          subscribers: st.subscribers.length,
          santa_landings: st.santa_landings,
        },
      });
    }

    if (path === '/api/events' && method === 'GET') {
      const cat = (u.searchParams.get('category') || '').trim().toLowerCase();
      let list = st.events.map((e) => eventWithCounts(st, e));
      if (cat && cat !== 'all') {
        list = list.filter((e) => e.category.toLowerCase() === cat);
      }
      return jsonResp({ events: list });
    }

    if (path === '/api/events' && method === 'POST') {
      if (!isStaticToken(options.headers)) return jsonResp({ error: 'Unauthorized' }, 401);
      const title = String(body.title || '').trim();
      if (title.length < 3) return jsonResp({ error: 'Event title must be at least 3 characters.' }, 400);
      const dateLabel = String(body.date_label || 'TBD').trim();
      const parts = dateLabel.replace(/,/g, '').split(/\s+/);
      const newEv = {
        id: Math.max(0, ...st.events.map((e) => e.id)) + 1,
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        title,
        subtitle: body.category || 'Workshop',
        description: String(body.description || 'Community technical session at VIT-AP.').trim(),
        category: body.category || 'Workshop',
        date_label: dateLabel,
        month_short: (parts[0] || 'DEC').slice(0, 3).toUpperCase(),
        day_num: String(parts.find((p) => /^\d+$/.test(p)) || '01').padStart(2, '0'),
        venue: String(body.venue || 'VIT-AP Campus').trim(),
        capacity: Math.max(10, Math.min(2000, Number(body.capacity) || 120)),
        image: './assets/gallery/6.jpg',
        featured: false,
        status: 'upcoming',
      };
      st.events.push(newEv);
      saveState(st);
      return jsonResp({ event: eventWithCounts(st, newEv) }, 201);
    }

    const delEv = path.match(/^\/api\/events\/(\d+)$/);
    if (delEv && method === 'DELETE') {
      if (!isStaticToken(options.headers)) return jsonResp({ error: 'Unauthorized' }, 401);
      const id = Number(delEv[1]);
      st.events = st.events.filter((e) => e.id !== id);
      st.registrations = st.registrations.filter((r) => r.event_id !== id);
      saveState(st);
      return jsonResp({ ok: true });
    }

    const regEv = path.match(/^\/api\/events\/(\d+)\/register$/);
    if (regEv && method === 'POST') {
      const id = Number(regEv[1]);
      const ev = st.events.find((e) => e.id === id);
      if (!ev) return jsonResp({ error: 'Event not found.' }, 404);
      const fullName = String(body.full_name || '').trim();
      const regNo = String(body.reg_no || '').trim().toUpperCase();
      const email = String(body.email || '').trim().toLowerCase();
      if (fullName.length < 2) return jsonResp({ error: 'Please enter your full name.' }, 400);
      if (regNo.length < 4) return jsonResp({ error: 'Please enter your VIT-AP registration number.' }, 400);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return jsonResp({ error: 'Please enter a valid email address.' }, 400);
      if (st.registrations.some((r) => r.event_id === id && r.email === email)) {
        return jsonResp({ error: 'This email is already registered for this event.' }, 409);
      }
      st.registrations.unshift({
        id: Date.now(),
        event_id: id,
        event_title: ev.title,
        full_name: fullName,
        reg_no: regNo,
        email,
        branch: String(body.branch || 'CSE').trim(),
        year: String(body.year || '2nd Year'),
        created_at: new Date().toISOString(),
      });
      saveState(st);
      const code = `GFG-${ev.month_short}-${Math.abs(
        [...`${id}:${email}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)
      )
        .toString(16)
        .slice(0, 6)
        .toUpperCase()}`;
      return jsonResp(
        {
          ok: true,
          message: `You're registered for ${ev.title}! (Demo saved in browser)`,
          pass_code: code,
          event: eventWithCounts(st, ev),
        },
        201
      );
    }

    if (path === '/api/team' && method === 'GET') {
      const dept = (u.searchParams.get('department') || '').trim().toLowerCase();
      const q = (u.searchParams.get('q') || '').trim().toLowerCase();
      let list = st.members;
      if (dept && dept !== 'all') list = list.filter((m) => m.department.toLowerCase() === dept);
      if (q) {
        list = list.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.role.toLowerCase().includes(q) ||
            (m.skills || []).some((s) => s.toLowerCase().includes(q))
        );
      }
      const depts = [...new Set(st.members.map((m) => m.department))].sort();
      return jsonResp({ departments: depts, members: list });
    }

    if (path === '/api/gallery' && method === 'GET') {
      return jsonResp({ items: st.gallery });
    }

    if (path === '/api/roles' && method === 'GET') {
      return jsonResp({ roles: st.roles });
    }

    if (path === '/api/applications' && method === 'POST') {
      const fullName = String(body.full_name || '').trim();
      const regNo = String(body.reg_no || '').trim().toUpperCase();
      const email = String(body.email || '').trim().toLowerCase();
      const pitch = String(body.pitch || '').trim();
      if (fullName.length < 2 || regNo.length < 4 || !email.includes('@') || pitch.length < 10) {
        return jsonResp(
          { error: 'Please complete your name, reg no, valid email, and a short intro (10+ chars).' },
          400
        );
      }
      const role = st.roles.find((r) => r.id === Number(body.role_id));
      st.applications.unshift({
        id: Date.now(),
        full_name: fullName,
        reg_no: regNo,
        email,
        department: body.department || 'Technology',
        role_title: role ? role.title : body.department,
        portfolio: body.portfolio || '',
        pitch,
        status: 'pending',
        created_at: new Date().toISOString(),
      });
      saveState(st);
      return jsonResp({ ok: true, message: 'Application received! (Saved in browser demo)' }, 201);
    }

    if (path === '/api/contact' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const msg = String(body.message || '').trim();
      if (!String(body.first_name || '').trim() || !email.includes('@') || msg.length < 5) {
        return jsonResp({ error: 'Please provide your name, a valid email, and a short message.' }, 400);
      }
      st.contacts.unshift({
        id: Date.now(),
        first_name: body.first_name,
        last_name: body.last_name || '',
        email,
        phone: body.phone || '',
        department_type: body.department_type || 'SCOPE',
        message: msg,
        created_at: new Date().toISOString(),
      });
      saveState(st);
      return jsonResp({ ok: true, message: 'Message delivered! (Saved in browser demo)' }, 201);
    }

    if (path === '/api/newsletter' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return jsonResp({ error: 'Please enter a valid email address.' }, 400);
      }
      if (st.subscribers.some((s) => s.email === email)) {
        return jsonResp({ ok: true, already: true, message: "You're already on the GFG Winter Dispatch list!" });
      }
      st.subscribers.unshift({ id: Date.now(), email, created_at: new Date().toISOString() });
      saveState(st);
      return jsonResp({ ok: true, message: 'Subscribed! Watch your inbox for festive coding drops.' }, 201);
    }

    if (path === '/api/santa/visit' && method === 'POST') {
      st.santa_landings = (st.santa_landings || 148) + 1;
      saveState(st);
      return jsonResp({ santa_landings: st.santa_landings });
    }

    if (path === '/api/admin/login' && method === 'POST') {
      if (body.passcode !== DEMO_PASS) {
        return jsonResp({ error: 'Incorrect chapter passcode.' }, 401);
      }
      return jsonResp({ ok: true, token: 'static-demo-' + Date.now() });
    }

    if (path === '/api/admin/overview' && method === 'GET') {
      if (!isStaticToken(options.headers)) return jsonResp({ error: 'Unauthorized' }, 401);
      return jsonResp({
        events: st.events.map((e) => eventWithCounts(st, e)),
        registrations: st.registrations,
        applications: st.applications,
        contacts: st.contacts,
        subscribers: st.subscribers,
      });
    }

    return jsonResp({ error: 'Endpoint not found' }, 404);
  }

  // Intercept only `/api/*` calls; fall back automatically when on GitHub Pages!
  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : input?.url || '';
    if (!urlStr.startsWith('/api/')) {
      return nativeFetch(input, init);
    }
    if (staticMode) {
      return handleStatic(urlStr, init);
    }
    try {
      const resp = await nativeFetch(input, init);
      const ct = resp.headers.get('content-type') || '';
      // On GitHub Pages, unknown `/api/*` routes return 404/405 HTML instead of JSON
      if ((resp.status === 404 || resp.status === 405) && !ct.includes('application/json')) {
        staticMode = true;
        return handleStatic(urlStr, init);
      }
      return resp;
    } catch {
      staticMode = true;
      return handleStatic(urlStr, init);
    }
  };
})();
