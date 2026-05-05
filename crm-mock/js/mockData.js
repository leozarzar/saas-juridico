// Mock data generator — leads, deals, activities, calendar

const FIRST = ['Alice','Bob','Carlos','Diana','Eduardo','Fernanda','Gustavo','Helena','Igor','Julia','Kai','Larissa','Marcelo','Nina','Otavio','Paula','Quentin','Rafael','Sofia','Thiago','Ursula','Victor','Wendy','Xavier','Yara','Zeca','Amanda','Bruno','Camila','Daniel'];
const LAST  = ['Silva','Santos','Oliveira','Costa','Pereira','Lima','Souza','Ferreira','Almeida','Rodrigues','Martins','Ribeiro','Carvalho','Gomes','Lopes','Mendes','Castro','Dias','Cardoso','Reis','Moreira','Cunha'];
const SOURCES = ['ORGANIC','SB2024','AFF20','DTJ25','SUMMER2','REF2024','GOOGLE','LINKEDIN'];
const STATUSES = ['novo_lead','em_contato','reuniao_marcada','em_analise','proposta_enviada','contratado','em_execucao','encerrado'];
const COMPANIES = ['Acme','Globex','Initech','Umbrella','Wayne','Stark','Tyrell','Weyland','Soylent','Cyberdyne'];

const STATUS_LABELS = {
  novo_lead:        'Novo Lead',
  em_contato:       'Em Contato',
  reuniao_marcada:  'Reunião Marcada',
  em_analise:       'Em Análise',
  proposta_enviada: 'Proposta Enviada',
  contratado:       'Contratado',
  em_execucao:      'Em Execução',
  encerrado:        'Encerrado',
};

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randId() { return 'l_' + Math.random().toString(36).slice(2, 10); }

function makeName() {
  return `${rand(FIRST)} ${rand(LAST)}`;
}

function makeEmail(name) {
  const parts = name.toLowerCase().replace(/\s/g, '.');
  return `${parts}@${rand(COMPANIES).toLowerCase()}.com`;
}

function makeSparkData() {
  const arr = [];
  let v = 50;
  for (let i = 0; i < 12; i++) {
    v += randInt(-15, 15);
    v = Math.max(5, Math.min(95, v));
    arr.push(v);
  }
  return arr;
}

function makeLead(overrides = {}) {
  const name = makeName();
  return {
    id: randId(),
    name,
    email: makeEmail(name),
    source: rand(SOURCES),
    status: rand(STATUSES),
    size: randInt(5, 2500) * 1000,
    interest: makeSparkData(),
    probability: rand(['low','mid','high']),
    lastAction: new Date(Date.now() - randInt(0, 30) * 86400000).toISOString(),
    createdAt: new Date(Date.now() - randInt(0, 90) * 86400000).toISOString(),
    ...overrides,
  };
}

export const leads = Array.from({ length: 50 }, () => makeLead());

const ACTIVITY_TYPES = ['call','email','meeting','note'];
const ACTIVITY_TEMPLATES = {
  call:    'Discovery call with',
  email:   'Sent proposal email to',
  meeting: 'Scheduled product demo with',
  note:    'Added internal note about',
};

export const activities = Array.from({ length: 20 }, () => {
  const type = rand(ACTIVITY_TYPES);
  const lead = rand(leads);
  return {
    id: 'a_' + Math.random().toString(36).slice(2, 10),
    type,
    leadId: lead.id,
    leadName: lead.name,
    description: `${ACTIVITY_TEMPLATES[type]} ${lead.name}`,
    timestamp: new Date(Date.now() - randInt(0, 7) * 86400000 - randInt(0, 86400000)).toISOString(),
  };
}).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

export const deals = Array.from({ length: 10 }, () => {
  const lead = rand(leads);
  return {
    id: 'd_' + Math.random().toString(36).slice(2, 10),
    name: `${rand(COMPANIES)} ${rand(['Q1','Q2','Q3','Q4'])} Deal`,
    leadId: lead.id,
    leadName: lead.name,
    stage: rand(STATUSES),
    value: randInt(20, 500) * 1000,
    closeDate: new Date(Date.now() + randInt(7, 90) * 86400000).toISOString(),
  };
});

const EVENT_TITLES = ['Product demo','Discovery call','Follow-up','Contract review','Quarterly check-in','Strategy session','Pricing discussion','Onboarding kickoff'];

export const calendarEvents = Array.from({ length: 8 }, () => {
  const lead = rand(leads);
  const day = randInt(1, 28);
  return {
    id: 'e_' + Math.random().toString(36).slice(2, 10),
    title: rand(EVENT_TITLES),
    leadId: lead.id,
    leadName: lead.name,
    date: new Date(new Date().getFullYear(), new Date().getMonth(), day).toISOString(),
    time: `${randInt(9, 17)}:${rand(['00','30'])}`,
  };
});

const SUBJECTS = [
  'Re: Proposal review',
  'Quick question about pricing',
  'Follow-up on our call',
  'Demo recording attached',
  'Contract clarification needed',
  'Thank you for the meeting',
];

export const inboxMessages = leads.slice(0, 12).map((lead, i) => ({
  id: 'm_' + i,
  leadId: lead.id,
  from: lead.name,
  email: lead.email,
  subject: rand(SUBJECTS),
  preview: 'Thanks for sending over the details. I had a chance to review the proposal and wanted to share some thoughts...',
  body: `Hi team,\n\nThanks for sending over the details. I had a chance to review the proposal and wanted to share some thoughts.\n\nOverall the structure looks solid, but I have a few questions about the implementation timeline and pricing tiers. Could we schedule a 30-minute call this week to walk through it?\n\nLet me know what works.\n\nBest,\n${lead.name}`,
  time: new Date(Date.now() - i * 3600000).toISOString(),
  unread: i < 4,
}));

export { makeLead, STATUS_LABELS, STATUSES, SOURCES };
