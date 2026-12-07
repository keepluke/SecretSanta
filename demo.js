// MODALITÀ DEMO: imita le stesse funzioni RPC del server salvando tutto in localStorage.
// Con ?slot=2 (3, 4...) si simula un'altra persona nella stessa scheda del browser.
// ATTENZIONE: qui i PIN sono in chiaro: serve solo per provare l'interfaccia.
(function () {
  const KEY = 'ss_demo_db', PW = 'natale2026';
  const load = () => JSON.parse(localStorage[KEY] || 'null') || { ev: { name: 'Secret Santa', budget: '20 €', date: '24 dicembre', message: 'Demo: password organizzatore natale2026', host_plays: true, status: 'open' }, people: [], assign: [], msgs: [], rate: [], oc: 0 };
  const E = (c, m) => { throw Object.assign(new Error(m), { code: c }); };
  const ev = d => ({ ...d.ev, count: d.people.length, people: d.people.map(p => ({ id: p.id, name: p.first + ' ' + p.last, avatar: p.avatar })) });
  const prof = p => ({ id: p.id, first: p.first, last: p.last, avatar: p.avatar, likes: p.likes });
  const me = (d, t) => { const p = d.people.find(x => 'P:' + x.id === t); if (!p) E('SESSIONE', 'Sessione scaduta: rientra con il tuo PIN.'); return p; };
  const org = (d, t) => { if (t !== 'O') E('SESSIONE', 'Sessione scaduta.'); };
  const chk = a => { if (!a.p_first?.trim() || !a.p_last?.trim()) E('DATI', 'Nome e cognome sono obbligatori.'); if (!a.p_avatar || a.p_avatar === '🎅') E('AVATAR', 'Scegli un avatar valido (🎅 è riservato).'); if ((a.p_likes || []).filter(x => x.trim()).length !== 3) E('GUSTI', 'Indica 3 cose che ti piacciono.'); if (a.p_pin != null && !/^\d{4}$/.test(a.p_pin)) E('PIN', 'Il PIN deve avere 4 cifre.'); };
  const conv = (d, p, c) => { if (c === 'b') return p.id; const a = d.assign.find(x => x.g === p.id); if (!a) E('NO_ESTRAZIONE', "L'estrazione non è ancora avvenuta."); return a.r; };
  const F = {
    sf_event_info: d => ev(d),
    sf_join(d, a) { if (d.ev.status !== 'open') E('CHIUSE', 'Le iscrizioni sono chiuse.'); chk(a); if (!a.p_pin) E('PIN', 'Il PIN deve avere 4 cifre.'); const p = { id: crypto.randomUUID(), first: a.p_first.trim(), last: a.p_last.trim(), avatar: a.p_avatar, likes: a.p_likes, pin: a.p_pin, failed: 0, lock: 0, notice: false }; d.people.push(p); return { ok: true, id: p.id, token: 'P:' + p.id }; },
    sf_login(d, a) { const p = d.people.find(x => x.id === a.p_id); const no = e => ({ ok: false, error: e }); if (!p) return no('NON_TROVATO|Persona non trovata.'); if (p.lock > Date.now()) return no('BLOCCATO|Troppi tentativi: riprova tra qualche minuto.'); if (p.pin === a.p_pin) { const n = p.notice; p.failed = 0; p.notice = false; return { ok: true, token: 'P:' + p.id, notice: n }; } if (++p.failed >= 5) { p.failed = 0; p.lock = Date.now() + 6e5; return no('BLOCCATO|Troppi tentativi: accesso bloccato per 10 minuti.'); } return no('PIN_ERRATO|PIN errato. Tentativi rimasti: ' + (5 - p.failed)); },
    sf_logout: () => ({ ok: true }),
    sf_me(d, a) { const p = me(d, a.p_token), as = d.assign.find(x => x.g === p.id), t = as && d.people.find(x => x.id === as.r); return { me: prof(p), event: ev(d), target: t ? { first: t.first, last: t.last, avatar: t.avatar, likes: t.likes } : null, unread_a: as ? d.msgs.filter(m => m.r === as.r && !m.fs && !m.seen).length : 0, unread_b: d.msgs.filter(m => m.r === p.id && m.fs && !m.seen).length }; },
    sf_update_me(d, a) { const p = me(d, a.p_token); chk(a); Object.assign(p, { first: a.p_first.trim(), last: a.p_last.trim(), avatar: a.p_avatar, likes: a.p_likes }); if (a.p_pin) p.pin = a.p_pin; return { ok: true }; },
    sf_delete_me(d, a) { const p = me(d, a.p_token); if (d.ev.status !== 'open') E('ESTRATTO', "Dopo l'estrazione non puoi cancellarti."); d.people = d.people.filter(x => x.id !== p.id); return { ok: true }; },
    sf_chat(d, a) { const p = me(d, a.p_token), rid = conv(d, p, a.p_chat), side = a.p_chat === 'a'; d.msgs.forEach(m => { if (m.r === rid && m.fs !== side) m.seen = true; }); return { title: side ? 'Scrivi a ' + d.people.find(x => x.id === rid).first : 'Il tuo Babbo Natale Segreto 🎅', msgs: d.msgs.filter(m => m.r === rid).map(m => ({ id: m.id, mine: m.fs === side, text: m.body, at: m.at })) }; },
    sf_chat_send(d, a) { const p = me(d, a.p_token), rid = conv(d, p, a.p_chat); if (!a.p_body?.trim()) E('VUOTO', 'Scrivi qualcosa.'); d.rate = d.rate.filter(t => t.t > Date.now() - 6e4); if (d.rate.filter(t => t.p === p.id).length >= 20) E('TROPPI', 'Troppi messaggi: aspetta un minuto.'); d.rate.push({ p: p.id, t: Date.now() }); d.msgs.push({ id: Date.now() + Math.random(), r: rid, fs: a.p_chat === 'a', body: a.p_body.trim().slice(0, 500), seen: false, at: new Date().toISOString() }); return { ok: true }; },
    sf_org_login(d, a) { if (a.p_password === PW) return { ok: true, token: 'O' }; return { ok: false, error: 'PASSWORD_ERRATA|Password errata (demo: ' + PW + ').' }; },
    sf_org_state(d, a) { org(d, a.p_token); const dr = d.ev.status === 'drawn', n = x => { const p = d.people.find(q => q.id === x); return p.first + ' ' + p.last; }; return { event: ev(d), stats: dr ? { messages: d.msgs.length, chats: new Set(d.msgs.map(m => m.r)).size } : null, pairs: dr && !d.ev.host_plays ? d.assign.map(x => ({ from: n(x.g), to: n(x.r) })) : null }; },
    sf_org_save(d, a) { org(d, a.p_token); if (d.ev.status === 'drawn' && a.p_host_plays !== d.ev.host_plays) E('ESTRATTO', "La regola Host si cambia solo prima dell'estrazione."); Object.assign(d.ev, { name: a.p_name, budget: a.p_budget, date: a.p_date, message: a.p_message, host_plays: a.p_host_plays }); return { ok: true }; },
    sf_org_remove(d, a) { org(d, a.p_token); if (d.ev.status !== 'open') E('ESTRATTO', 'Dopo l’estrazione non si può rimuovere nessuno.'); d.people = d.people.filter(x => x.id !== a.p_person); return { ok: true }; },
    sf_org_reset_pin(d, a) { org(d, a.p_token); if (!/^\d{4}$/.test(a.p_pin)) E('PIN', 'Il PIN deve avere 4 cifre.'); const p = d.people.find(x => x.id === a.p_person); Object.assign(p, { pin: a.p_pin, failed: 0, lock: 0, notice: true }); return { ok: true }; },
    sf_org_draw(d, a) { org(d, a.p_token); if (d.ev.status !== 'open') E('ESTRATTO', "L'estrazione è già stata fatta."); const ids = d.people.map(p => p.id); if (ids.length < 3) E('POCHI', 'Servono almeno 3 iscritti.'); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } d.assign = ids.map((g, i) => ({ g, r: ids[(i + 1) % ids.length] })); d.ev.status = 'drawn'; return { ok: true }; },
    sf_org_cancel(d, a) { org(d, a.p_token); d.assign = []; d.msgs = []; d.rate = []; d.ev.status = 'open'; return { ok: true }; },
    sf_org_password: (d, a) => { org(d, a.p_token); return { ok: true }; }
  };
  window.DemoRPC = async (fn, a) => { const d = load(); const r = F[fn](d, a || {}); localStorage[KEY] = JSON.stringify(d); return r; };
})();
