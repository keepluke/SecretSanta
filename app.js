// Secret Santa - logica dell'interfaccia. Tutto passa da rpc(): in modalità demo
// chiama demo.js, altrimenti le funzioni RPC di Supabase (solo header "apikey").
const CFG = window.SS_CONFIG || {};
const DEMO = !CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('IL-TUO-PROGETTO');
const SLOT = new URLSearchParams(location.search).get('slot') || '';
const AVATARS = ['🎄', '⭐', '🦌', '⛄', '🎁', '🔔', '🍪', '🧦', '🕯️', '❄️', '🧣', '🍷', '🦉', '🐧', '🧝', '🤶']; // 🎅 è riservato
const ICE = ['Qual è il tuo colore preferito?', 'Hai allergie o cose che non ti piacciono?', 'Meglio un regalo utile o divertente?', 'Che taglia porti? (se serve)', 'Di cosa hai bisogno in questo periodo?'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);

// ---- chiamata al server -------------------------------------------------
async function rpc(fn, args = {}) {
  if (DEMO) return window.DemoRPC(fn, args, SLOT);
  const r = await fetch(CFG.SUPABASE_URL + '/rest/v1/rpc/' + fn, {
    method: 'POST', headers: { apikey: CFG.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { // errori nel formato 'CODICE|Messaggio'
    const m = String(j.message || ''), i = m.indexOf('|');
    throw Object.assign(new Error(i > 0 ? m.slice(i + 1) : 'Qualcosa non ha funzionato, riprova.'), { code: i > 0 ? m.slice(0, i) : 'ERR' });
  }
  return j;
}
const msgOf = r => String(r.error || '').split('|').pop();
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); }
async function act(fn) { try { await fn(); } catch (e) { if (e.code === 'SESSIONE') logout(); toast(e.message); } }

// ---- stato --------------------------------------------------------------
const K = 'ss_tok' + SLOT, KO = 'ss_otok' + SLOT;
const S = { ev: null, me: null, target: null, ua: 0, ub: 0, view: location.hash === '#organizzatore' ? 'org' : 'home',
  tok: localStorage[K] || '', otok: localStorage[KO] || '', org: null, chat: null, msgs: null, title: '', pinFor: null, avatar: AVATARS[0], notice: false, sig: '' };

function logout() { S.tok = ''; delete localStorage[K]; S.me = S.target = null; S.view = 'home'; refresh(true); }
window.addEventListener('hashchange', () => { S.view = location.hash === '#organizzatore' ? 'org' : 'home'; refresh(true); });

// ---- aggiornamento "quasi in tempo reale" (polling, non è tempo reale vero) ----
async function refresh(force) {
  try {
    if (S.view === 'org') { if (S.otok) { S.org = await rpc('sf_org_state', { p_token: S.otok }); S.ev = S.org.event; } }
    else if (S.tok) { const r = await rpc('sf_me', { p_token: S.tok }); Object.assign(S, { me: r.me, ev: r.event, target: r.target, ua: r.unread_a, ub: r.unread_b }); }
    else S.ev = await rpc('sf_event_info');
    if (S.view === 'chat') { if (S.ev.status !== 'drawn') S.view = 'home'; else { const c = await rpc('sf_chat', { p_token: S.tok, p_chat: S.chat }); S.msgs = c.msgs; S.title = c.title; } }
  } catch (e) { if (e.code === 'SESSIONE') { if (S.view === 'org') { S.otok = ''; delete localStorage[KO]; } else return logout(); } }
  draw(force);
}
(async function loop() { if (!document.hidden) await refresh(); setTimeout(loop, S.view === 'chat' ? 4000 : 8000); })(); // 4s in chat, 8s altrove
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
if (DEMO) $('#demo').hidden = false;

// ---- disegno ------------------------------------------------------------
function draw(force) {
  const sig = JSON.stringify([S.view, S.ev, S.me, S.target, S.ua, S.ub, S.msgs, S.org, S.pinFor]);
  if (sig === S.sig && !force) return;
  const typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (S.view === 'chat' && $('#msgs') && !force) { S.sig = sig; return paintMsgs(); }       // in chat aggiorna solo i messaggi
  if (typing && !force) return;                                                              // non cancellare ciò che si sta scrivendo
  S.sig = sig;
  const v = S.view === 'home' && S.tok && S.me ? 'me' : S.view;
  $('#app').innerHTML = !S.ev ? '<p class="mute">Carico…</p>' : ({ home: vHome, join: vJoin, me: vMe, edit: vEdit, chat: vChat, org: vOrg }[v])() + (S.pinFor ? vPin() : '');
  if (v === 'chat') paintMsgs();
}
const wall = clickable => `<div class="wall">${S.ev.people.map(p => `<button ${clickable ? `data-act="pin" data-id="${p.id}"` : 'disabled'}><span class="av">${esc(p.avatar)}</span>${esc(p.name)}</button>`).join('') || '<p class="mute">Nessuno ancora: sii il primo!</p>'}</div>`;
const info = () => `<div class="card hero"><h1>🎄 ${esc(S.ev.name)}</h1><p><span class="pill">${S.ev.count} iscritti</span></p>
  <p>💰 Budget: <b>${esc(S.ev.budget)}</b>${S.ev.date ? ` · 📅 <b>${esc(S.ev.date)}</b>` : ''}</p>${S.ev.message ? `<p>${esc(S.ev.message)}</p>` : ''}
  <p class="mute">${S.ev.host_plays ? '🎁 L’organizzatore partecipa e non può vedere gli abbinamenti.' : '👀 L’organizzatore non partecipa e può vedere gli abbinamenti.'}</p></div>`;

const vHome = () => info() + `<div class="card">${S.ev.status === 'open' ? '<button class="full ok" data-act="join">Iscriviti</button><h2 style="margin-top:16px">Sei già iscritto?</h2>' : '<p>🎁 Le iscrizioni sono chiuse. Hai già un profilo?</p>'}<p class="mute">Tocca il tuo nome e inserisci il PIN.</p>${wall(true)}</div><p class="mute"><a href="#organizzatore">Area organizzatore</a></p>`;

const avPick = () => `<div class="pick">${AVATARS.map(a => `<button type="button" class="${a === S.avatar ? 'on' : ''}" data-act="av" data-a="${a}">${a}</button>`).join('')}</div>`;
const form = (p, edit) => `<div class="card"><h2>${edit ? 'Il tuo profilo' : 'Crea il tuo profilo'}</h2>
  <label>Nome</label><input id="f1" value="${esc(p.first)}" autocomplete="given-name"><label>Cognome</label><input id="f2" value="${esc(p.last)}">
  <label>Avatar</label>${avPick()}<p class="mute">🎅 è riservato al Babbo Natale anonimo.</p>
  <label>3 cose che ti piacciono</label>${[0, 1, 2].map(i => `<input id="l${i}" style="margin-bottom:6px" value="${esc((p.likes || [])[i])}" placeholder="Es. caffè, trekking, gialli">`).join('')}
  <label>${edit ? 'Nuovo PIN (lascia vuoto per non cambiarlo)' : 'PIN a 4 cifre'}</label><input id="p1" type="password" inputmode="numeric" maxlength="4" autocomplete="off">
  <label>${edit ? 'Ripeti il nuovo PIN' : 'Ripeti il PIN'}</label><input id="p2" type="password" inputmode="numeric" maxlength="4" autocomplete="off">
  <button class="full" data-act="${edit ? 'save' : 'create'}">${edit ? 'Salva' : 'Iscriviti'}</button>
  ${edit && S.ev.status === 'open' ? '<button class="full alt" data-act="del">Cancella il mio profilo</button>' : ''}<button class="full alt" data-act="back">Indietro</button></div>`;
const vJoin = () => form({ first: '', last: '', likes: [] }, false);
const vEdit = () => form(S.me, true);
const vPin = () => `<div class="modal"><div class="card"><h2>${esc(S.pinFor.avatar)} ${esc(S.pinFor.name)}</h2><label>Inserisci il tuo PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="4" autofocus autocomplete="off"><button class="full" data-act="login">Entra</button><button class="full alt" data-act="nopin">Annulla</button></div></div>`;

function vMe() {
  const e = S.ev, head = `<div class="card row"><span class="av">${esc(S.me.avatar)}</span><div style="flex:4"><b>${esc(S.me.first)} ${esc(S.me.last)}</b><br><span class="mute">${esc(S.me.likes.join(' · '))}</span></div><button class="sm alt" data-act="edit">Profilo</button><button class="sm alt" data-act="out">Esci</button></div>`;
  const notice = S.notice ? '<div class="card">🔑 L’organizzatore ha reimpostato il tuo PIN: usa quello nuovo. Puoi cambiarlo dal profilo.</div>' : '';
  if (e.status === 'open') return head + notice + info() + `<div class="card"><h2>Il muro</h2>${wall(false)}<p class="mute">⏳ Aspetta l’estrazione: questa schermata cambierà da sola (si aggiorna ogni pochi secondi).</p></div>`;
  const t = S.target;
  return head + notice + `<div class="card target"><p class="mute">Devi fare il regalo a…</p><div class="av">${esc(t.avatar)}</div><h1>${esc(t.first)} ${esc(t.last)}</h1><p>Le sue 3 passioni:<br><b>${esc(t.likes.join(' · '))}</b></p><p class="mute">💰 Budget ${esc(e.budget)}${e.date ? ' · 📅 ' + esc(e.date) : ''}</p></div>
  <div class="card"><h2>Chat anonime</h2><button class="big" data-act="chat" data-c="a"><span>✉️ Scrivi a ${esc(t.first)}</span>${S.ua ? `<span class="badge">${S.ua} nuovi</span>` : ''}</button>
  <button class="big alt" data-act="chat" data-c="b"><span>🎅 Il tuo Babbo Natale Segreto</span>${S.ub ? `<span class="badge">${S.ub} nuovi</span>` : ''}</button></div>`;
}
const vChat = () => `<div class="card"><div class="row"><button class="sm alt" data-act="back" style="flex:0">←</button><h2 style="flex:5;margin:0">${esc(S.title)}</h2></div>
  ${S.chat === 'a' ? `<div class="chips">${ICE.map(q => `<button data-act="ice" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div><p class="mute">Per ${esc(S.target.first)} sei solo «Il tuo Babbo Natale Segreto 🎅».</p>` : '<p class="mute">Non puoi sapere chi ti scrive: è il bello del gioco!</p>'}
  <div id="msgs"></div><div class="row" style="margin-top:8px"><textarea id="txt" rows="2" maxlength="500" placeholder="Scrivi un messaggio…" style="flex:5"></textarea><button data-act="send" style="flex:1">Invia</button></div></div>`;
function paintMsgs() {
  const m = $('#msgs'); if (!m) return; const bottom = m.scrollHeight - m.scrollTop - m.clientHeight < 60 || !m.children.length;
  m.innerHTML = (S.msgs || []).map(x => `<div class="b ${x.mine ? 'me' : ''}">${esc(x.text)}</div>`).join('') || '<p class="mute">Nessun messaggio: rompi il ghiaccio!</p>';
  if (bottom) m.scrollTop = m.scrollHeight;
}

function vOrg() {
  if (!S.otok) return `<div class="card"><h2>Area organizzatore</h2><label>Password</label><input id="opw" type="password"><button class="full" data-act="ologin">Entra</button><a href="#">← Home</a></div>`;
  const o = S.org; if (!o) return '<p class="mute">Carico…</p>'; const e = o.event, dr = e.status === 'drawn', link = location.origin + location.pathname;
  return `<div class="card"><h2>Evento</h2><label>Nome</label><input id="e1" value="${esc(e.name)}"><label>Budget</label><input id="e2" value="${esc(e.budget)}"><label>Data dello scambio</label><input id="e3" value="${esc(e.date)}">
  <label>Messaggio per tutti</label><textarea id="e4" rows="3">${esc(e.message)}</textarea><label><input type="checkbox" id="e5" ${e.host_plays ? 'checked' : ''} ${dr ? 'disabled' : ''}> Modalità Host Partecipante (l’organizzatore gioca e non vede gli abbinamenti)</label><button class="full" data-act="osave">Salva</button></div>
  <div class="card"><h2>Link d’invito</h2><input readonly value="${esc(link)}"><div class="row" style="margin-top:8px"><button data-act="copy">Copia</button><button class="ok" data-act="wa">WhatsApp</button></div></div>
  <div class="card"><h2>Iscritti (${e.count})</h2><table>${e.people.map(p => `<tr><td>${esc(p.avatar)} ${esc(p.name)}</td><td align="right"><button class="sm alt" data-act="oreset" data-id="${p.id}">PIN</button> ${dr ? '' : `<button class="sm alt" data-act="orem" data-id="${p.id}">Rimuovi</button>`}</td></tr>`).join('')}</table>
  ${dr ? `<p class="mute">📊 ${o.stats.messages} messaggi in ${o.stats.chats} chat attive (il contenuto non è mai visibile).</p>${o.pairs ? `<h2>Abbinamenti</h2><table>${o.pairs.map(x => `<tr><td>${esc(x.from)} → ${esc(x.to)}</td></tr>`).join('')}</table>` : ''}<button class="full alt" data-act="ocancel">Annulla estrazione</button>` : '<button class="full" data-act="odraw">🎲 Avvia estrazione</button>'}</div>
  <div class="card"><h2>Cambia password</h2><input id="w1" type="password" placeholder="Password attuale"><input id="w2" type="password" placeholder="Nuova password (min. 8)" style="margin-top:6px"><button class="full alt" data-act="opw">Cambia</button></div>
  <button class="full alt" data-act="oout">Esci</button>`;
}

// ---- azioni (un solo gestore dei tocchi) --------------------------------
const val = id => ($('#' + id) || {}).value || '';
function readForm(edit) {
  const likes = [0, 1, 2].map(i => val('l' + i).trim()), p1 = val('p1'), p2 = val('p2');
  if (p1 !== p2) throw new Error('I due PIN non coincidono.');
  return { p_first: val('f1'), p_last: val('f2'), p_avatar: S.avatar, p_likes: likes, ...(edit ? { p_pin: p1 || null } : { p_pin: p1 }) };
}
const A = {
  join() { S.avatar = AVATARS[0]; S.view = 'join'; },
  back() { S.view = 'home'; },
  av(d) { const k = ['f1', 'f2', 'l0', 'l1', 'l2'].map(i => val(i)); S.avatar = d.a; S.view = S.view; draw(true); ['f1', 'f2', 'l0', 'l1', 'l2'].forEach((i, n) => $('#' + i) && ($('#' + i).value = k[n])); throw { silent: 1 }; },
  async create() { const r = await rpc('sf_join', readForm(false)); S.tok = localStorage[K] = r.token; S.view = 'home'; },
  edit() { S.avatar = S.me.avatar; S.view = 'edit'; },
  async save() { await rpc('sf_update_me', { p_token: S.tok, ...readForm(true) }); S.view = 'home'; toast('Profilo aggiornato'); },
  async del() { if (!confirm('Cancellare il tuo profilo?')) throw { silent: 1 }; await rpc('sf_delete_me', { p_token: S.tok }); logout(); },
  out() { rpc('sf_logout', { p_token: S.tok }); logout(); throw { silent: 1 }; },
  pin(d) { S.pinFor = S.ev.people.find(p => p.id === d.id); },
  nopin() { S.pinFor = null; },
  async login() { const r = await rpc('sf_login', { p_id: S.pinFor.id, p_pin: val('pin') }); if (!r.ok) { toast(msgOf(r)); throw { silent: 1 }; } S.tok = localStorage[K] = r.token; S.notice = !!r.notice; S.pinFor = null; S.view = 'home'; },
  async chat(d) { S.chat = d.c; S.msgs = null; S.view = 'chat'; },
  ice(d) { $('#txt').value = d.q; throw { silent: 1 }; },
  async send() { const t = val('txt').trim(); if (!t) throw { silent: 1 }; await rpc('sf_chat_send', { p_token: S.tok, p_chat: S.chat, p_body: t }); $('#txt').value = ''; S.view = 'chat'; },
  async ologin() { const r = await rpc('sf_org_login', { p_password: val('opw') }); if (!r.ok) { toast(msgOf(r)); throw { silent: 1 }; } S.otok = localStorage[KO] = r.token; },
  oout() { rpc('sf_logout', { p_token: S.otok }); S.otok = ''; delete localStorage[KO]; S.org = null; },
  async osave() { await rpc('sf_org_save', { p_token: S.otok, p_name: val('e1'), p_budget: val('e2'), p_date: val('e3'), p_message: val('e4'), p_host_plays: $('#e5').checked }); toast('Salvato'); },
  async copy() { try { await navigator.clipboard.writeText(location.origin + location.pathname); toast('Link copiato'); } catch { toast('Copia il link a mano'); } throw { silent: 1 }; },
  wa() { open('https://wa.me/?text=' + encodeURIComponent('🎅 Partecipa al nostro Secret Santa! ' + location.origin + location.pathname)); throw { silent: 1 }; },
  async orem(d) { if (!confirm('Rimuovere questa persona?')) throw { silent: 1 }; await rpc('sf_org_remove', { p_token: S.otok, p_person: d.id }); },
  async oreset(d) { const p = prompt('Nuovo PIN (4 cifre) per questa persona:'); if (!p) throw { silent: 1 }; await rpc('sf_org_reset_pin', { p_token: S.otok, p_person: d.id, p_pin: p }); toast('PIN reimpostato: la persona è stata disconnessa'); },
  async odraw() { if (!confirm('Avviare l’estrazione? Le iscrizioni si chiuderanno.')) throw { silent: 1 }; await rpc('sf_org_draw', { p_token: S.otok }); toast('Estrazione fatta! 🎁'); },
  async ocancel() { if (!confirm('Annullare l’estrazione? Verranno cancellati abbinamenti E messaggi.')) throw { silent: 1 }; await rpc('sf_org_cancel', { p_token: S.otok }); },
  async opw() { await rpc('sf_org_password', { p_token: S.otok, p_old: val('w1'), p_new: val('w2') }); toast('Password cambiata'); }
};
document.addEventListener('click', ev => {
  const home = ev.target.closest('[data-home]'); if (home) { S.view = 'home'; location.hash = ''; return; }
  const b = ev.target.closest('[data-act]'); if (!b || !A[b.dataset.act]) return;
  (async () => { try { await A[b.dataset.act](b.dataset); } catch (e) { if (e.silent) return; if (e.code === 'SESSIONE') { S.otok = ''; delete localStorage[KO]; } toast(e.message); return; } refresh(true); })();
});
