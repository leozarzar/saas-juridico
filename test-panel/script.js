'use strict';

const API    = 'http://localhost:7001';
const WS_URL = 'ws://localhost:7001/ws';

// ── Dados ─────────────────────────────────────────────────────────────────────

const FIRST = ['Ana','Carlos','Maria','João','Pedro','Juliana','Rafael','Fernanda',
  'Lucas','Camila','Marcos','Beatriz','Gabriel','Larissa','Rodrigo','Isabela',
  'Felipe','Amanda','Bruno','Letícia','Thiago','Natália','Diego','Priscila','Vitor'];
const LAST  = ['Silva','Santos','Oliveira','Souza','Lima','Ferreira','Costa',
  'Rodrigues','Almeida','Nascimento','Carvalho','Melo','Barbosa','Ribeiro','Martins',
  'Rocha','Pereira','Gomes','Araújo','Moura','Nunes','Cardoso','Correia','Teixeira'];
const DDDS    = ['11','21','31','41','51','61','71','81','85','19','47','48'];
const DOMAINS = ['gmail.com','hotmail.com','yahoo.com.br','outlook.com'];

const TEMPLATES = [
  { label: 'Trabalhista', text: 'Fui demitido sem justa causa há 2 semanas e a empresa não quer pagar as verbas rescisórias. Trabalhei lá por 3 anos.' },
  { label: 'Consumidor',  text: 'Comprei um notebook que veio com defeito. A loja se recusa a trocar ou devolver o dinheiro mesmo dentro do prazo.' },
  { label: 'Família',     text: 'Preciso de orientação sobre divórcio. Temos dois filhos e bens em comum. Como funciona a guarda compartilhada?' },
  { label: 'Previdência', text: 'Meu pedido de aposentadoria por tempo de contribuição foi negado pelo INSS. Quero entender como recorrer.' },
  { label: 'Civil',       text: 'Tenho um contrato de aluguel que o inquilino não está cumprindo. Ele está há 3 meses sem pagar e não quer sair.' },
  { label: 'Criminal',    text: 'Recebi uma notificação policial por um acidente de trânsito. Não entendi se preciso de advogado agora.' },
  { label: 'Tributário',  text: 'Recebi um auto de infração da Receita Federal por R$ 8.000 que considero indevido. O que posso fazer?' },
];

// ── State ─────────────────────────────────────────────────────────────────────

const persons      = new Map(); // personId -> { id, wa:{name,phone}, ig:{name,psid}, email:{name,address} }
const personByLead = new Map(); // leadId(str) -> personId
const msgs         = new Map(); // personId -> { wa:[], ig:[], email:[] }
const leadChannel  = new Map(); // leadId(str) -> 'wa'|'ig'|'email'

let activePerson   = null;
let activeTab      = 'wa';
let _personCounter = 0;

// ── Helpers ───────────────────────────────────────────────────────────────────

function pick(arr)   { return arr[Math.floor(Math.random() * arr.length)]; }
function randomName() { return `${pick(FIRST)} ${pick(LAST)}`; }
function randomPhone() {
  const n = Math.floor(Math.random() * 90000000) + 10000000;
  return `55${pick(DDDS)}9${n}`;
}
function randomPsid() { return String(Math.floor(Math.random() * 9e9) + 1e9); }
function randomEmail(name) {
  const slug = name.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '.');
  return `${slug}${Math.floor(Math.random() * 90) + 10}@${pick(DOMAINS)}`;
}
function now() {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
function avatarLetter(name) { return (name || '?')[0].toUpperCase(); }

const CHANNEL_ICON = { wa: '💬', ig: '📸', email: '📧' };
const TEMP_CLASS   = { quente: 'hot', morno: 'warm', frio: 'cold' };

function channelFromSource(source) {
  if (source === 'whatsapp')  return 'wa';
  if (source === 'instagram') return 'ig';
  if (source === 'email')     return 'email';
  return null;
}

// ── People management ─────────────────────────────────────────────────────────

function addPerson() {
  const id   = ++_personCounter;
  const name = randomName();
  const person = {
    id,
    wa:    { name, phone: randomPhone() },
    ig:    { name, psid:  randomPsid() },
    email: { name, address: randomEmail(name) },
  };
  persons.set(id, person);
  msgs.set(id, { wa: [], ig: [], email: [] });
  renderPeopleList();
  selectPerson(id);
}

function selectPerson(personId) {
  activePerson = personId;
  const person = persons.get(personId);
  if (!person) return;

  document.getElementById('wa-name').value    = person.wa.name;
  document.getElementById('wa-phone').value   = person.wa.phone;
  document.getElementById('ig-name').value    = person.ig.name;
  document.getElementById('ig-psid').value    = person.ig.psid;
  document.getElementById('em-name').value    = person.email.name;
  document.getElementById('em-address').value = person.email.address;

  document.getElementById('personPlaceholder').style.display = 'none';
  document.getElementById('personDetail').style.display      = 'flex';

  switchTab(activeTab);
  renderPeopleList();
}

function refreshPerson(channel) {
  if (!activePerson) return;
  const person = persons.get(activePerson);
  if (!person) return;
  if (channel === 'wa') {
    person.wa.name  = randomName();
    person.wa.phone = randomPhone();
    document.getElementById('wa-name').value  = person.wa.name;
    document.getElementById('wa-phone').value = person.wa.phone;
  } else if (channel === 'ig') {
    person.ig.name = randomName();
    person.ig.psid = randomPsid();
    document.getElementById('ig-name').value = person.ig.name;
    document.getElementById('ig-psid').value = person.ig.psid;
  } else if (channel === 'email') {
    person.email.name    = randomName();
    person.email.address = randomEmail(person.email.name);
    document.getElementById('em-name').value    = person.email.name;
    document.getElementById('em-address').value = person.email.address;
  }
}

function renderPeopleList() {
  const list = document.getElementById('peopleList');
  list.innerHTML = '';
  if (persons.size === 0) {
    list.innerHTML = '<div class="people-empty">Clique em + para adicionar</div>';
    return;
  }
  for (const [id, person] of persons) {
    const el = document.createElement('div');
    el.className = 'person-item' + (id === activePerson ? ' active' : '');
    el.innerHTML = `
      <div class="person-item__avatar">${avatarLetter(person.wa.name)}</div>
      <div class="person-item__info">
        <div class="person-item__name">${person.wa.name}</div>
        <div class="person-item__sub">${person.wa.phone}</div>
      </div>
    `;
    el.onclick = () => selectPerson(id);
    list.appendChild(el);
  }
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.ptab').forEach(t => {
    t.classList.toggle('active', t.dataset.ptab === tab);
  });
  document.querySelectorAll('.ptab-pane').forEach(p => {
    p.classList.toggle('active', p.id === `ptab-${tab}`);
  });
  if (activePerson) renderConversation(activePerson, tab);
}

document.querySelectorAll('.ptab').forEach(tab => {
  tab.addEventListener('click', () => switchTab(tab.dataset.ptab));
});

// ── Message rendering ─────────────────────────────────────────────────────────

function renderConversation(personId, tab) {
  if (tab === 'email') renderEmailThread(personId);
  else renderChatMessages(personId, tab);
}

function renderChatMessages(personId, tab) {
  const container = document.getElementById(`${tab}-messages`);
  if (!container) return;
  const list = (msgs.get(personId) || {})[tab] || [];
  if (!list.length) {
    container.innerHTML = '<div class="chat-empty">Nenhuma mensagem ainda...</div>';
    return;
  }
  container.innerHTML = '';
  for (const m of list) {
    const bubble = document.createElement('div');
    bubble.className = `bubble bubble--${m.direction === 'outbound' ? 'out ' + tab : 'in'}`;
    bubble.innerHTML = `<span class="bubble__text">${m.content}</span><span class="bubble__time">${m.time}</span>`;
    container.appendChild(bubble);
  }
  container.scrollTop = container.scrollHeight;
}

function renderEmailThread(personId) {
  const container = document.getElementById('em-messages');
  if (!container) return;
  const list = (msgs.get(personId) || {}).email || [];
  if (!list.length) {
    container.innerHTML = '<div class="chat-empty">Nenhuma mensagem ainda...</div>';
    return;
  }
  container.innerHTML = '';
  for (const m of list) {
    const card = document.createElement('div');
    card.className = `email-card email-card--${m.direction === 'outbound' ? 'out' : 'in'}`;
    card.innerHTML = `
      <div class="email-card__header">
        <span class="email-card__from">${m.from || ''}</span>
        <span class="email-card__time">${m.time}</span>
      </div>
      ${m.subject ? `<div class="email-card__subject">${m.subject}</div>` : ''}
      <div class="email-card__body">${m.content}</div>
    `;
    container.appendChild(card);
  }
  container.scrollTop = container.scrollHeight;
}

function addMsg(personId, channel, msg) {
  if (!msgs.has(personId)) return;
  msgs.get(personId)[channel].push(msg);
  if (activePerson === personId && activeTab === channel) {
    renderConversation(personId, channel);
  }
}

// ── Identifier matching ───────────────────────────────────────────────────────

function findPersonByIdentifier(identifiers, source) {
  for (const [id, person] of persons) {
    for (const ident of (identifiers || [])) {
      if (ident.kind === 'phone'          && person.wa.phone    === ident.value) return { personId: id, channel: 'wa' };
      if (ident.kind === 'instagram_psid' && person.ig.psid     === ident.value) return { personId: id, channel: 'ig' };
      if (ident.kind === 'email'          && person.email.address === ident.value) return { personId: id, channel: 'email' };
    }
  }
  return null;
}

// ── Send ──────────────────────────────────────────────────────────────────────

async function sendWA() {
  if (!activePerson) return alert('Crie uma pessoa primeiro.');
  const person  = persons.get(activePerson);
  const name    = document.getElementById('wa-name').value.trim()  || person.wa.name;
  const phone   = document.getElementById('wa-phone').value.trim() || person.wa.phone;
  const message = document.getElementById('wa-text').value.trim();
  if (!message) return alert('Digite uma mensagem.');

  person.wa.name  = name;
  person.wa.phone = phone;
  addMsg(activePerson, 'wa', { direction: 'inbound', content: message, time: now() });
  document.getElementById('wa-text').value = '';
  document.getElementById('wa-chips').querySelectorAll('.chip').forEach(c => c.classList.remove('active'));

  try {
    const res  = await fetch(`${API}/api/channels/whatsapp/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mock: true,
        event: 'MESSAGES_UPSERT',
        data: {
          key: { remoteJid: `${phone}@s.whatsapp.net`, fromMe: false },
          pushName: name,
          message: { conversation: message },
        },
      }),
    });
    const data = await res.json();
    if (data.leadId) {
      const lid = String(data.leadId);
      personByLead.set(lid, activePerson);
      leadChannel.set(lid, 'wa');
    }
    openLog();
  } catch (err) { logError(err.message); }
}

async function sendIG() {
  if (!activePerson) return alert('Crie uma pessoa primeiro.');
  const person  = persons.get(activePerson);
  const name    = document.getElementById('ig-name').value.trim() || person.ig.name;
  const psid    = document.getElementById('ig-psid').value.trim() || person.ig.psid;
  const message = document.getElementById('ig-text').value.trim();
  if (!message) return alert('Digite uma mensagem.');

  person.ig.name = name;
  person.ig.psid = psid;
  addMsg(activePerson, 'ig', { direction: 'inbound', content: message, time: now() });
  document.getElementById('ig-text').value = '';
  document.getElementById('ig-chips').querySelectorAll('.chip').forEach(c => c.classList.remove('active'));

  try {
    const res  = await fetch(`${API}/api/channels/instagram/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mock: true,
        entry: [{ messaging: [{ sender: { id: psid }, message: { text: message } }] }],
      }),
    });
    const data = await res.json();
    if (data.leadId) {
      const lid = String(data.leadId);
      personByLead.set(lid, activePerson);
      leadChannel.set(lid, 'ig');
    }
    openLog();
  } catch (err) { logError(err.message); }
}

async function sendEM() {
  if (!activePerson) return alert('Crie uma pessoa primeiro.');
  const person  = persons.get(activePerson);
  const name    = document.getElementById('em-name').value.trim()    || person.email.name;
  const address = document.getElementById('em-address').value.trim() || person.email.address;
  const subject = document.getElementById('em-subject').value.trim();
  const message = document.getElementById('em-text').value.trim();
  if (!message) return alert('Digite uma mensagem.');

  person.email.name    = name;
  person.email.address = address;
  addMsg(activePerson, 'email', {
    direction: 'inbound', from: `${name} <${address}>`, subject, content: message, time: now(),
  });
  document.getElementById('em-text').value    = '';
  document.getElementById('em-subject').value = '';
  document.getElementById('em-chips').querySelectorAll('.chip').forEach(c => c.classList.remove('active'));

  try {
    await fetch(`${API}/api/channels/email/mock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromName: name, from: address, subject, body: message }),
    });
    addLogEntry({ badge: 'send', badgeLabel: 'Na caixa', icon: '📧', name,
      body: `Email depositado${subject ? ` · <strong>${subject}</strong>` : ''}` });
    openLog();
  } catch (err) { logError(err.message); }
}

async function pollEmail() {
  const btn = document.getElementById('em-poll-btn');
  btn.disabled = true;
  btn.textContent = 'Verificando...';
  try {
    const res  = await fetch(`${API}/api/channels/email/poll`, { method: 'POST' });
    const data = await res.json();
    addLogEntry({
      badge: data.ok ? 'received' : 'error',
      badgeLabel: data.ok ? 'Poll' : 'Erro',
      icon: '📧', name: 'Email poller',
      body: data.ok ? `${data.processed} email(s) processado(s)` : `Falha: ${data.error}`,
    });
    openLog();
  } catch (err) { logError(err.message); }
  finally {
    btn.disabled = false;
    btn.textContent = 'Verificar agora';
  }
}

// ── Log ───────────────────────────────────────────────────────────────────────

function openLog() {
  document.getElementById('logDrawer').classList.add('open');
  document.getElementById('logToggle').classList.add('active');
}

function toggleLog() {
  document.getElementById('logDrawer').classList.toggle('open');
  document.getElementById('logToggle').classList.toggle('active');
}

function clearLog() {
  document.getElementById('logBody').innerHTML = '<div class="log-empty">Aguardando eventos...</div>';
}

function logError(msg) {
  addLogEntry({ badge: 'error', badgeLabel: 'Erro', icon: '⚠️', name: 'Falha', body: msg });
  openLog();
}

function addLogEntry({ badge, badgeLabel, icon, name, body }) {
  const logBody = document.getElementById('logBody');
  const empty   = logBody.querySelector('.log-empty');
  if (empty) empty.remove();
  const el = document.createElement('div');
  el.className = 'log-entry';
  el.innerHTML = `
    <div class="log-entry__header">
      <span class="log-entry__time">${now()}</span>
      <span class="log-entry__type badge-${badge}">${badgeLabel}</span>
      <span class="log-entry__channel">${icon}</span>
      <span class="log-entry__name">${name}</span>
    </div>
    <div class="log-entry__body">${body}</div>
  `;
  logBody.prepend(el);
}

// ── WebSocket ─────────────────────────────────────────────────────────────────

function connectWS() {
  const statusEl = document.getElementById('wsStatus');
  const labelEl  = statusEl.querySelector('.ws-label');
  let ws;
  function connect() {
    ws = new WebSocket(WS_URL);
    ws.onopen  = () => { statusEl.className = 'ws-status connected'; labelEl.textContent = 'Conectado'; };
    ws.onclose = () => { statusEl.className = 'ws-status error'; labelEl.textContent = 'Desconectado — reconectando...'; setTimeout(connect, 3000); };
    ws.onerror = () => { statusEl.className = 'ws-status error'; labelEl.textContent = 'Erro de conexão'; };
    ws.onmessage = (ev) => {
      try { const { type, payload } = JSON.parse(ev.data); handleEvent(type, payload); } catch {}
    };
  }
  connect();
}

function handleEvent(type, payload) {
  const lead   = payload?.lead || payload;
  const source = lead?.source || '?';
  const name   = lead?.name || '—';

  switch (type) {

    case 'lead.received': {
      const lid   = String(payload.lead?.id || payload.leadId || lead.id || '');
      const rcvCh = channelFromSource(source);
      const found = findPersonByIdentifier(payload.identifiers || [], source);
      if (found && !personByLead.has(lid)) {
        personByLead.set(lid, found.personId);
        if (!leadChannel.has(lid)) leadChannel.set(lid, found.channel);
      }
      addLogEntry({ badge: 'received', badgeLabel: 'Recebido', icon: CHANNEL_ICON[rcvCh] || '📩', name,
        body: `Lead <strong>#${lid}</strong> criado · canal: <strong>${rcvCh || source}</strong>` });
      openLog();
      break;
    }

    case 'lead.event_added': {
      const lid   = String(payload.leadId || payload.lead?.id || '');
      const rcvCh = channelFromSource(source);
      const found = findPersonByIdentifier(payload.identifiers || [], source);
      if (found && !personByLead.has(lid)) {
        personByLead.set(lid, found.personId);
        if (!leadChannel.has(lid)) leadChannel.set(lid, found.channel);
      }
      addLogEntry({ badge: 'received', badgeLabel: 'Evento', icon: CHANNEL_ICON[rcvCh] || '📩', name,
        body: `Lead <strong>#${lid}</strong> · evento <strong>#${payload.event?.id || '?'}</strong>` });
      break;
    }

    case 'lead.classified': {
      const temp = payload.temperature || '—';
      const cls  = TEMP_CLASS[temp] || '';
      const lid  = String(payload.leadId || payload.lead?.id || '?');
      const ch   = leadChannel.get(lid);
      addLogEntry({ badge: 'classified', badgeLabel: 'Classificado', icon: CHANNEL_ICON[ch] || '📩', name,
        body: `<strong>${payload.legalType || '—'}</strong> · ${Math.round((payload.confidence || 0) * 100)}% <span class="tag ${cls}">${temp}</span>` });
      break;
    }

    case 'lead.noise_filtered': {
      addLogEntry({ badge: 'noise', badgeLabel: 'Filtrado', icon: '🔇', name,
        body: `Descartado · motivo: <strong>${payload.reason || '—'}</strong>` });
      openLog();
      break;
    }

    case 'message.created': {
      // Ignorar notas internas — não são mensagens enviadas ao lead.
      if (payload.author === 'nota') break;
      const mlid = String(payload.leadId || payload.lead?.id || '');
      // Prefere o canal informado pelo servidor (campo channel); fallback para leadChannel.
      const SOURCE_TO_CH = { whatsapp: 'wa', instagram: 'ig', email: 'email' };
      const ch = (payload.channel && SOURCE_TO_CH[payload.channel]) || leadChannel.get(mlid);
      const pid = ch ? personByLead.get(mlid) : null;
      if (pid && ch) {
        addMsg(pid, ch, {
          direction: 'outbound',
          content: payload.content || payload.message?.content || '',
          from: 'Bot',
          time: now(),
        });
      }
      // Log sempre — ajuda a ver se o evento chegou mesmo sem mapeamento
      const chLabel = ch || payload.channel || '?';
      addLogEntry({ badge: 'send', badgeLabel: 'IA respondeu', icon: CHANNEL_ICON[ch] || '🤖', name: name || `Lead #${mlid}`,
        body: `Resposta enviada via <strong>${chLabel}</strong>${pid ? '' : ' (lead não mapeado)'}` });
      break;
    }

    case 'lead.merged': {
      const wid = String(payload.winnerId);
      const aid = String(payload.absorbedId);
      const pid = personByLead.get(aid);
      const pch = leadChannel.get(aid);
      if (pid) { personByLead.set(wid, pid); personByLead.delete(aid); }
      if (pch) { leadChannel.set(wid, pch); leadChannel.delete(aid); }
      addLogEntry({ badge: 'merged', badgeLabel: 'Fundidos', icon: '🔀', name,
        body: `Lead <strong>#${aid}</strong> fundido em <strong>#${wid}</strong>` });
      openLog();
      break;
    }

    case 'lead.merge_suggested': {
      const s = payload.suggestion;
      addLogEntry({ badge: 'merge', badgeLabel: 'Merge?', icon: '🔀', name,
        body: `Sugestão: lead <strong>#${s?.lead_a_id}</strong> + <strong>#${s?.lead_b_id}</strong>` });
      break;
    }

    case 'pipeline.failed': {
      addLogEntry({ badge: 'error', badgeLabel: 'Erro', icon: '⚠️', name: `Lead #${payload.leadId}`,
        body: `Falha em <strong>${payload.step}</strong>: ${payload.error}` });
      openLog();
      break;
    }

    default: break;
  }
}

// ── Templates ─────────────────────────────────────────────────────────────────

function buildChips(containerId, textareaId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  TEMPLATES.forEach(t => {
    const btn = document.createElement('button');
    btn.className = 'chip';
    btn.textContent = t.label;
    btn.onclick = () => {
      document.getElementById(textareaId).value = t.text;
      container.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
    };
    container.appendChild(btn);
  });
}

// ── Init ──────────────────────────────────────────────────────────────────────

buildChips('wa-chips', 'wa-text');
buildChips('ig-chips', 'ig-text');
buildChips('em-chips', 'em-text');

connectWS();
