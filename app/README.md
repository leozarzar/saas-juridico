# Captação e Qualificação Inteligente de Leads

Camada de pré-qualificação entre formulários/landing pages e o CRM final. Recebe leads via webhook, filtra ruído, classifica via IA (tipo jurídico + temperatura), gera resposta automática e mini-conversa simulada, cria atividade e despacha ao CRM.

## Stack
- **Backend**: Node 20+, Express, SQLite (`better-sqlite3`), `ws`, Google Generative AI SDK (Gemini 1.5 Flash), Zod, Pino
- **Frontend**: React 18, Vite, Tailwind, Zustand, React Router

## Setup

```bash
cd app
cp .env.example .env       # opcional: preencha GEMINI_API_KEY
npm run install:all        # instala raiz + client
npm run migrate            # cria o banco SQLite
npm run seed               # popula com ~20 leads variados (executa o pipeline)
npm run dev                # sobe backend (3000) + frontend (5173)
```

Sem `GEMINI_API_KEY`, o classificador usa heurística local por palavras-chave (não é IA, mas funciona para demo).

Sem `CRM_WEBHOOK_URL`, o despacho ao CRM é mockado: gera um `crm_external_id` `MOCK-<uuid>` e marca o lead.

## Endpoints

```
POST   /api/leads                     — recebe lead (202, processa em background)
GET    /api/leads                     — lista leads (filtros: status, temperature, legalType, page, limit)
GET    /api/leads/:id                 — detalhe (lead + messages + activities + events)
GET    /api/leads/:id/conversation    — só as mensagens
GET    /api/leads/stats/summary       — KPIs do topo da tela "Status do fluxo"
GET    /api/activities                — lista atividades
WS     ws://localhost:3000/ws         — eventos em tempo real
```

### Eventos WebSocket
`lead.received`, `lead.noise_filtered`, `lead.classified`, `message.created`, `activity.created`, `lead.sent_to_crm`, `pipeline.failed`.

## Testar via curl

```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Maria Santos",
    "phone": "11988887777",
    "message": "Fui demitida ontem sem aviso prévio, posso processar?",
    "source": "google-ads",
    "submittedAt": "2026-05-01T15:00:00Z"
  }'
```

Abra `http://localhost:5173` e veja o lead atravessar o pipeline em tempo real.

## Pipeline

1. **Noise filter** — bloqueia vazio (<3 chars), spam (regex + razão alfa<50%), telefone <8 dígitos, duplicado por telefone+mensagem na janela de 24h. Se ruído: encerra, não vai ao CRM.
2. **Classify** — Claude Haiku retorna JSON `{legalType, temperature, confidence, reasoning}`. Fallback heurístico se a API falhar ou faltar key.
3. **Respond** — primeira mensagem template + pergunta qualificadora + resposta simulada do lead (3 mensagens com timestamps espaçados).
4. **Activity** — quente: 10min/high; morno: 2h/normal; frio: 24h/low.
5. **Dispatch CRM** — POST a `CRM_WEBHOOK_URL` ou gera `MOCK-<uuid>`.

Cada etapa registra `event_logs.started/success/failed` para alimentar a tela "Status do fluxo".

## Estrutura

```
server/
  config/         env + db
  migrations/     SQL
  repositories/   queries (lead, message, activity, eventLog)
  services/       pipeline, noiseFilter, classifier, responder, templates, activityCreator, crmDispatcher
  routes/         leads, conversations, activities
  ws/             broadcaster
  index.js        bootstrap
  migrate.js      roda migrations
  seed.js         insere ~20 leads
client/
  src/
    pages/        Inbox, Processing, Automations, FlowStatus
    components/   LeadCard, LeadDrawer, ConversationTimeline, EventLog, StatusBadge, TemperatureIndicator
    store/        Zustand
    hooks/        useWebSocket
```

## Observações

- O frontend usa proxy do Vite para `/api` e `/ws` apontando ao backend (3000). Em produção, sirva o build estático e deixe o Express atrás de reverse proxy.
- WAL mode habilitado no SQLite. O arquivo fica em `data/leads.db` (criado automaticamente).
- A classificação é assíncrona; a rota `POST /api/leads` retorna 202 imediatamente.
