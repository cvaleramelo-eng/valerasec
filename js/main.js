/*
  Renders the page from content/resume.json and one lens from content/lenses/, then starts the kit's
  scripts (they read the DOM once, so they load after the content is in place).

  ?for=<lens>  loads content/lenses/<lens>.json; a missing or unknown lens falls back to the default
  (content/lenses/index.json "default"). The "View as" switch changes lens in place and updates the URL.
*/

const LENS_DIR = 'content/lenses/';
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (sel, root = document) => root.querySelector(sel);

/* ------------------------------------------------------------ URL allowlists
   Every link and image address from the JSON passes one of these before it reaches the page, so a
   mistyped or tampered value ("javascript:...", "data:...", a mailto with extra headers) is dropped
   instead of becoming a clickable script. */
// a file on this site: a relative path, no scheme, no "//" host, no ".." step out of the site
const SAFE_PATH = /^(?!.*\.\.)(?![a-z][a-z0-9+.-]*:)(?!\/\/)[\w\-./]+$/i;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
function safeLocal(path) { return typeof path === 'string' && SAFE_PATH.test(path) ? path : null; }
function safeHttps(url, hosts) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (!hosts || hosts.includes(u.hostname)) ? u.href : null;
  } catch { return null; }
}
function safeMailto(email) { return typeof email === 'string' && EMAIL.test(email) ? `mailto:${email}` : null; }
const slot = (name) => $(`[data-slot="${name}"]`);

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

const lensCache = new Map();
async function loadLens(id, index) {
  const want = SAFE_ID.test(id || '') ? id : index.default;
  for (const tryId of [want, index.default]) {
    if (lensCache.has(tryId)) return lensCache.get(tryId);
    try {
      const lens = await getJSON(`${LENS_DIR}${tryId}.json`);
      lens.id = tryId;
      lensCache.set(tryId, lens);
      return lens;
    } catch { /* unknown lens: fall through to the default */ }
  }
  throw new Error('no lens could be loaded');
}

/* ------------------------------------------------------------ order helpers */
const byOrder = (list, order, key = 'id') => {
  const pos = new Map((order || []).map((id, i) => [id, i]));
  return [...list].sort((a, b) => (pos.has(a[key]) ? pos.get(a[key]) : 99) - (pos.has(b[key]) ? pos.get(b[key]) : 99));
};

/* ------------------------------------------------------------ renderers */
function renderFacts(R) {
  slot('facts').innerHTML = R.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('');
}

function renderH1(R, lens) {
  slot('h1').firstChild.textContent = `${R.person.name}, `;
  slot('role').textContent = lens.role;
}

function renderAbout(R) {
  const a = R.about;
  let text = esc(a.statement);
  if (a.accent && a.statement.includes(a.accent)) text = text.replace(esc(a.accent), `<strong>${esc(a.accent)}</strong>`);
  slot('statement').innerHTML = text;
  // the portrait slot: set "photo": "photo.jpg" in resume.json and the About section shows it
  const photo = safeLocal(R.person.photo);
  if (photo) {
    const wrap = slot('about');
    wrap.classList.add('about--photo');
    const fig = document.createElement('figure');
    fig.className = 'about__photo frame frame--photo';
    const img = document.createElement('img');
    Object.assign(img, { className: 'frame__img', src: photo, alt: R.person.photoAlt || R.person.name, loading: 'lazy' });
    img.dataset.source = 'client'; img.dataset.subject = 'portrait';
    fig.append(img);
    wrap.append(fig);
  } else if (R.person.photo) console.warn('main.js: "photo" must be a file on this site, like photo.jpg');
}

function xpHTML(list) {
  return list.map((x) => {
    const open = !!x.open;
    const roles = x.roles.map((r) => `<div><dt>${esc(r.title)}</dt><dd>${esc(r.dates)}</dd></div>`).join('');
    // the heading names the role and the employer; the dates, the place and the fold switch sit on the split line
    return `<li class="xp__item${open ? ' is-open' : ''}">
      <h3 class="xp__head">${esc(x.heading)}</h3>
      <div class="xp__side">
        <dl class="xp__meta">${roles}<div><dt>Where</dt><dd>${esc(x.place)}</dd></div></dl>
        <button class="xp__toggle" type="button" aria-expanded="${open}" aria-controls="xp-${esc(x.id)}">
          <span class="xp__label">${open ? 'Hide' : 'Show'} the ${x.points.length} duties</span>
          <svg class="xp__chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="xp__body" id="xp-${esc(x.id)}"><ul class="xp__points">${x.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
    </li>`;
  }).join('');
}

function setOpen(item, open) {
  const btn = item.querySelector('.xp__toggle');
  btn.setAttribute('aria-expanded', String(open));
  item.classList.toggle('is-open', open);
  const n = item.querySelectorAll('.xp__points > li').length;
  btn.querySelector('.xp__label').textContent = `${open ? 'Hide' : 'Show'} the ${n} duties`;
}

function renderExperience(R) {
  // the first employer on the section's first screen, the rest on its second
  slot('xp-a').innerHTML = xpHTML(R.experience.slice(0, 1));
  slot('xp-b').innerHTML = xpHTML(R.experience.slice(1));
  // on a phone every role starts folded, so the section holds one screen until a role is opened
  if (matchMedia('(max-width: 639px)').matches) document.querySelectorAll('#experience .xp__item').forEach((item) => setOpen(item, false));
  document.getElementById('experience').addEventListener('click', (e) => {
    const btn = e.target.closest('.xp__toggle');
    if (btn) setOpen(btn.closest('.xp__item'), btn.getAttribute('aria-expanded') !== 'true');
  });
}

function caseHTML(c) {
  const m = c.metrics || {};
  const metrics = (m.before != null && m.after != null)
    ? `<p class="case__metrics"><span>${esc(m.before)} ${esc(m.unit || '')}</span><span aria-hidden="true">→</span><span>${esc(m.after)} ${esc(m.unit || '')}</span>${m.note ? `<span class="muted">${esc(m.note)}</span>` : ''}</p>`
    : '';
  return `<li class="case card card--open" data-id="${esc(c.id)}">
    <div class="case__head"><p class="t-label case__sector">${esc(c.sector)}</p><h3 class="case__title">${esc(c.title)}</h3></div>
    <dl class="case__steps">
      <div><dt>Problem</dt><dd>${esc(c.problem)}</dd></div>
      <div><dt>What I did</dt><dd>${esc(c.did)}</dd></div>
      <div><dt>Outcome</dt><dd>${esc(c.outcome)}</dd></div>
    </dl>${metrics}
  </li>`;
}

function renderCases(R, lens) {
  const list = byOrder(R.cases, lens.caseOrder);
  const half = Math.ceil(list.length / 2);
  slot('cases-a').innerHTML = list.slice(0, half).map(caseHTML).join('');
  slot('cases-b').innerHTML = list.slice(half).map(caseHTML).join('');
  slot('cases-b').start = half + 1;
}

function renderSkills(R, lens) {
  const key = new Set(lens.highlightSkills || []);
  slot('skill-groups').innerHTML = byOrder(R.skills, lens.skillOrder).map((g) => `
    <div class="skill-group">
      <p class="t-label">${esc(g.group)}</p>
      <ul class="chips">${g.items.map((s) => `<li class="chip${key.has(s) ? ' is-key' : ''}">${esc(s)}</li>`).join('')}</ul>
    </div>`).join('');
}

function renderSkillsDiagram() {
  diagram(slot('skills-diagram'), {
    layout: 'fanin',
    alt: 'Windows event logs, endpoint telemetry, network logs and email headers flow into Stellar Cyber and SentinelOne, where each alert gets a verdict mapped to MITRE ATT&CK.',
    ground: 'none', motion: { pulse: 'none' },
    sources: [
      { label: 'Windows events', icon: 'ui:monitor', sub: 'Event logs' },
      { label: 'Endpoints', icon: 'ui:cpu', sub: 'Telemetry' },
      { label: 'Network', icon: 'ui:network', sub: 'Logs' },
      { label: 'Email', icon: 'ui:mail', sub: 'Headers, .eml' }
    ],
    target: { label: 'Stellar Cyber, SentinelOne', icon: 'ui:radar' },
    then: { label: 'Verdict', icon: 'ui:shield-check', meta: 'ATT&CK' }
  });
}

function renderCerts(R) {
  slot('certs').innerHTML = R.certifications.map((c) => `
    <li><span class="rows__name">${esc(c.name)}<small>${esc(c.issuer)}</small></span><span class="rows__value">${esc(c.date)}</span></li>`).join('');
  const e = R.education[0];
  slot('edu').innerHTML = `
    <div class="edu__block">
      <p class="t-label">Education</p>
      ${R.education.map((x) => `<p class="edu__name">${esc(x.degree)}</p><p class="muted">${esc(x.school)}, ${esc(x.dates)}</p>`).join('')}
    </div>
    <div class="edu__block">
      <p class="t-label">Languages</p>
      <p>${R.languages.map((l) => `${esc(l.name)} <span class="muted">(${esc(l.level.toLowerCase())})</span>`).join(', ')}</p>
    </div>
    <div class="edu__block">
      <p class="t-label">Training</p>
      <ul class="edu__list">${R.training.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </div>`;
  void e;
}

function renderLensSwitch(index, lenses, current) {
  const box = slot('lens');
  const buttons = index.toggle.filter((id) => lenses[id]).map((id) =>
    `<button class="lens__btn" type="button" data-lens="${esc(id)}" aria-pressed="${id === current}"><span class="lens__long">${esc(lenses[id].label)}</span><span class="lens__short">${esc(lenses[id].short || lenses[id].label)}</span></button>`);
  box.insertAdjacentHTML('beforeend', buttons.join('<span class="lens__dot" aria-hidden="true">·</span>'));
}

function bindContacts(R) {
  // a value that fails its allowlist leaves the address written in index.html in place
  const cv = safeLocal(R.person.cv), mail = safeMailto(R.person.email);
  const linkedin = safeHttps(R.person.linkedin, ['www.linkedin.com', 'linkedin.com']);
  if (cv) document.querySelectorAll('[data-bind="cv"]').forEach((a) => a.setAttribute('href', cv));
  if (mail) document.querySelectorAll('[data-bind="email"]').forEach((a) => { a.href = mail; a.textContent = R.person.email; });
  if (linkedin) document.querySelectorAll('[data-bind="linkedin"]').forEach((a) => { a.href = linkedin; });
  if (!cv || !mail || !linkedin) console.warn('main.js: a contact address in resume.json was rejected (cv must be a file on this site, email an address, linkedin an https linkedin.com URL)');
}

/* ------------------------------------------------------------ diagrams (assets/diagrams reads data-diagram) */
function diagram(host, spec) {
  if (!host) return;
  host.innerHTML = '';
  const d = document.createElement('div');
  d.className = 'dg';
  d.setAttribute('data-diagram', '');
  const s = document.createElement('script');
  s.type = 'application/json';
  s.textContent = JSON.stringify(spec);
  d.append(s);
  host.append(d);
}

/* ------------------------------------------------------------ lens switching in place */
function fadeSwap(nodes, update) {
  if (reduced()) { update(); return Promise.resolve(); }
  nodes.forEach((n) => n.classList.add('is-swapping'));
  return new Promise((res) => setTimeout(() => {
    update();
    requestAnimationFrame(() => { nodes.forEach((n) => n.classList.remove('is-swapping')); res(); });
  }, 180));
}

function setRole(role) {
  const el = slot('role');
  if (reduced()) { el.textContent = role; return; }
  el.classList.add('is-swapping');
  setTimeout(() => { el.textContent = role; requestAnimationFrame(() => el.classList.remove('is-swapping')); }, 180);
}

async function main() {
  const [R, index] = await Promise.all([getJSON('content/resume.json'), getJSON(`${LENS_DIR}index.json`)]);
  const params = new URLSearchParams(location.search);
  let lens = await loadLens((params.get('for') || '').toLowerCase(), index);

  // every lens in the switch, so roles and labels are known up front
  const lenses = {};
  await Promise.all(index.toggle.map(async (id) => { try { lenses[id] = await loadLens(id, index); } catch { /* skip */ } }));
  lenses[lens.id] = lens;

  bindContacts(R);
  renderFacts(R);
  renderH1(R, lens);
  slot('summary').textContent = lens.summary;
  renderAbout(R);
  renderExperience(R);
  renderCases(R, lens);
  renderSkills(R, lens);
  renderSkillsDiagram();
  renderCerts(R);
  renderLensSwitch(index, lenses, lens.id);
  document.documentElement.dataset.lens = lens.id;

  // the kit reads the finished DOM
  await import('../assets/system.js');
  await import('../assets/motion/motion.js');
  await import('../assets/layout/layout.js');
  await import('../assets/diagrams/mount.js');

  slot('lens').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-lens]');
    if (!btn || btn.getAttribute('aria-pressed') === 'true') return;
    const next = await loadLens(btn.dataset.lens, index);
    lens = next;
    slot('lens').querySelectorAll('[data-lens]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lens === next.id)));
    const url = new URL(location.href);
    if (next.id === index.default) url.searchParams.delete('for'); else url.searchParams.set('for', next.id);
    history.replaceState(null, '', url);
    document.documentElement.dataset.lens = next.id;
    setRole(next.role);
    await fadeSwap([slot('summary'), slot('cases-a'), slot('cases-b'), slot('skill-groups')], () => {
      slot('summary').textContent = next.summary;
      renderCases(R, next);
      renderSkills(R, next);
    });
  });
}

main().catch((err) => {
  console.error('main.js:', err);
  document.documentElement.classList.add('content-failed');
});
