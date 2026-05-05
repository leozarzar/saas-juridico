# ⚖️ Captação Jurídica — CRM com IA para Escritórios de Advocacia

Sistema de captação e gestão de leads jurídicos com triagem automática por IA. Recebe contatos via WhatsApp, Instagram, Email e formulário web; classifica o tipo jurídico e a temperatura do lead; e pode conduzir toda a conversa inicial de forma autônoma antes de transferir para um humano.

---

## Funcionalidades

- **Multi-canal**: WhatsApp (via Evolution API), Instagram (Meta Business API), Email (IMAP/SMTP) e formulário web
- **Pipeline de triagem IA**: filtra spam, extrai contatos do texto, deduplica leads e classifica tipo jurídico + temperatura
- **Conversa autônoma por IA**: Gemini conduz o atendimento inicial do lead e executa operações estruturadas (criar atividade, agendar, enviar ao CRM, transferir para humano)
- **Deduplicação inteligente**: detecta o mesmo lead chegando por canais diferentes e sugere (ou executa automaticamente) o merge
- **Dashboard em tempo real**: inbox, CRM simplificado, automações e configurações — atualização via WebSocket

---

## Stack

| Camada | Tecnologia |
|---|---|
| Backend | Node.js 22 + Express + SQLite (better-sqlite3) |
| Frontend | React 18 + Vite + TailwindCSS |
| IA | Google Gemini 2.0 Flash (`@google/generative-ai`) |
| WhatsApp | Evolution API (self-hosted) |
| Tempo real | WebSocket nativo (`ws`) |
| Email | IMAP (imapflow) + SMTP (nodemailer) |

---

## Fluxo de Automação

```mermaid
flowchart TD
    A([Mensagem chega]) --> B{Canal}
    B -- WhatsApp --> C[POST /api/channels/whatsapp/webhook]
    B -- Instagram --> D[POST /api/channels/instagram/webhook]
    B -- Email --> E[IMAP Poller ativo]
    B -- Formulário/API --> F[POST /api/channels/form]

    C & D & E & F --> G

    subgraph FASE1["Fase 1 — Ingestion (síncrona)"]
        G[Filtro de ruído\nmsg vazia ou < 3 chars] -->|ruído| Z1([broadcast: lead.noise_filtered])
        G -->|ok| H[Filtro de repetição\njanela 10 min]
        H -->|repetido| Z2([broadcast: lead.event_repeated])
        H -->|ok| I[Análise IA: extractAndCheckSpam\nGemini extrai nome, email, tel, @instagram\ne detecta spam sofisticado]
        I -->|spam| Z3([broadcast: lead.noise_filtered])
        I -->|ok| J[Combina IDs do payload\n+ IDs extraídos pela IA]
        J --> K{Lead já existe\npor tel/email/instagram?}
        K -- não --> L[Cria lead novo\ntag 'IA' automática]
        K -- sim --> M[Usa lead existente\nacrescenta campos novos]
        L & M --> N[Cria evento no histórico]
        N --> O[Insere identificadores\nColisão? → sugere merge]
        O --> P[broadcast: lead.received\nou lead.event_added]
        P --> Q[setImmediate → Fase 2]
        P --> R{Lead tem\ntag 'IA'?}
        R -- sim --> S[enqueueAICheck\ndebounce 8s → Fase 3]
    end

    subgraph FASE2["Fase 2 — Pipeline (assíncrona)"]
        Q --> T[Classificação IA\nlegalType + temperature\n+ confidence + reasoning]
        T --> U[broadcast: lead.classified\natualiza lead no DB]
        U --> V{1º evento\ndo lead?}
        V -- sim --> W[Checagem de nome\nmesmo nome em outro lead?]
        W -->|sim| X([broadcast: lead.merge_suggested])
        V -- não --> FIM2([FIM])
    end

    subgraph FASE3["Fase 3 — Conversa IA (debounce 8s)"]
        S --> AA{8s depois:\nnova msg chegou?}
        AA -- sim --> AB([aborta — próximo ciclo])
        AA -- não --> AC{Lead ainda\ntem tag 'IA'?}
        AC -- não --> AD([aborta — transferido])
        AC -- sim --> AE[Carrega contexto completo\ndo lead]
        AE --> AF[Monta prompt com\nai_prompt configurável]
        AF --> AG[Chama Gemini\nresposta JSON estruturada]
        AG --> AH[Executa operações\nestruturadas]
        AH --> AI{resposta ≠ null\ne lead tem telefone?}
        AI -- sim --> AJ[sendWhatsAppText]
    end

    style FASE1 fill:#f0f9ff,stroke:#0ea5e9
    style FASE2 fill:#f0fdf4,stroke:#22c55e
    style FASE3 fill:#fdf4ff,stroke:#a855f7
```

### Operações que a IA pode executar autonomamente

| Operação | Efeito |
|---|---|
| `AtualizarLead` | Atualiza campos do lead (nome, email, tel, etc.) |
| `CriarAtividade` | Cria tarefa com título, descrição, prazo e prioridade |
| `AtualizarAtividade` | Edita uma atividade existente |
| `TransferirParaHumano` | Remove tag `IA`, muda status para `aguardando_humano` |
| `EnviarParaCRM` | Despacha o lead para o CRM externo via webhook |
| `TomarNota` | Insere nota interna (invisível ao lead e à IA) |
| `ResolverMerge` | Aceita ou rejeita sugestão de merge pendente |

---

## Estrutura do Projeto

```
saas-juridico/
├── app/
│   ├── server/              # API Express + SQLite
│   │   ├── config/          # env.js, db.js, migrations.js
│   │   ├── migrations/      # SQLite migrations (001–006)
│   │   ├── repositories/    # Acesso ao banco (leads, eventos, mensagens…)
│   │   ├── routes/          # Endpoints REST
│   │   ├── services/        # Lógica de negócio
│   │   │   ├── ingestion.js       # Fase 1
│   │   │   ├── pipeline.js        # Fase 2
│   │   │   ├── aiConversation.js  # Fase 3
│   │   │   ├── classifier.js      # Gemini classificador
│   │   │   ├── mergeService.js    # Deduplicação
│   │   │   └── channels/          # whatsapp/instagram/email senders + IMAP poller
│   │   └── ws/              # WebSocket broadcaster
│   └── client/              # React + Vite frontend
│       └── src/
│           ├── pages/       # Inbox, Leads, Automações, Conexões, Configurações
│           ├── components/
│           ├── hooks/
│           └── store/       # Zustand
├── evolution-api/           # Evolution API (WhatsApp) — submódulo/clone
└── crm-mock/                # CRM receptor de teste (opcional)
```

---

## Pré-requisitos

- **Node.js 22+**
- **npm 10+**
- **Chave de API do Google Gemini** — gratuita em [aistudio.google.com](https://aistudio.google.com)
- *(Opcional)* Evolution API para WhatsApp real

---

## Instalação e execução

### 1. Clone o repositório

```bash
git clone https://github.com/seu-usuario/saas-juridico.git
cd saas-juridico
```

### 2. Instale as dependências

```bash
cd app
npm run install:all   # instala server + client de uma vez
```

### 3. Configure as variáveis de ambiente

```bash
cp app/server/config/env.js.example app/.env   # se existir exemplo
```

Ou crie o arquivo `app/.env` na pasta `app/`:

```env
# Obrigatório
GEMINI_API_KEY=sua_chave_do_gemini_aqui

# Opcional — padrões já funcionam para desenvolvimento
PORT=3010
DATABASE_PATH=./data/leads.db
LOG_LEVEL=info

# Janela de filtro de repetição (minutos)
REPETITION_WINDOW_MINUTES=10

# Janela de deduplicação de ruído (horas)
NOISE_DUPLICATE_WINDOW_HOURS=24

# CRM externo (opcional)
CRM_WEBHOOK_URL=
CRM_BASE_URL=http://localhost:7003
```

> **Sem `GEMINI_API_KEY`** o sistema ainda funciona — a classificação e o filtro de spam caem para heurística local, e a conversa autônoma fica desativada.

### 4. Execute as migrations

```bash
cd app
npm run migrate
```

### 5. Inicie a aplicação

```bash
npm run dev
```

Isso sobe em paralelo:
- **API** → `http://localhost:3010`
- **Frontend** → `http://localhost:5173`

Acesse `http://localhost:5173` no navegador.

---

## Configurando os Canais

### WhatsApp (Evolution API)

> Necessário para receber mensagens reais. Para testar sem WhatsApp, use o script de mock abaixo.

Consulte o [WHATSAPP_SETUP.md](WHATSAPP_SETUP.md) para o guia completo. Resumo:

1. Instale e inicie a Evolution API (`cd evolution-api && npm run start`)
2. Crie uma instância e escaneie o QR Code
3. Configure o webhook para `http://localhost:3010/api/channels/whatsapp/webhook`
4. No dashboard, vá em **Conexões → WhatsApp** e preencha `webhook_url`, `api_key` e `instance`

**Testar sem Evolution API:**
```bash
bash test-whatsapp-webhook.sh
# Ou com dados customizados:
bash test-whatsapp-webhook.sh "" "5511999990000" "João Silva" "Fui demitido ontem, preciso de ajuda"
```

### Instagram

1. Configure um app Meta Business com permissões `pages_messaging` e `instagram_basic`
2. No dashboard → **Conexões → Instagram**, preencha `page_token` e `verify_token`
3. Configure o webhook do Meta para `https://seu-dominio/api/channels/instagram/webhook`

### Email (IMAP)

1. No dashboard → **Conexões → Email**, preencha servidor IMAP, porta, usuário e senha
2. O poller verifica a caixa a cada 2 minutos

### Formulário / API

Qualquer sistema pode enviar leads diretamente:

```bash
curl -X POST http://localhost:3010/api/channels/form \
  -H "Content-Type: application/json" \
  -H "X-Api-Key: sua-chave-criada-no-dashboard" \
  -d '{
    "name": "Maria Souza",
    "phone": "5511988887777",
    "message": "Preciso de ajuda com causa trabalhista"
  }'
```

Chaves de API são geradas no dashboard em **Conexões → Chaves de API**.

---

## Prompt da IA (configurável)

O comportamento da conversa autônoma é definido por um prompt editável no dashboard em **Configurações → Prompt da IA**. O placeholder `{{LEAD_CONTEXT}}` é substituído automaticamente pelo contexto completo do lead em cada chamada.

Exemplo de prompt base:

```
Você é um assistente de captação do escritório Jurídico Exemplo.
Seu objetivo é qualificar o lead, entender o problema jurídico
e coletar nome, telefone e email antes de transferir para um advogado.

Contexto atual do lead:
{{LEAD_CONTEXT}}
```

---

## Testes

```bash
# Simular webhook WhatsApp
bash test-whatsapp-webhook.sh

# Ver leads criados
curl http://localhost:3010/api/leads | jq .

# Health check
curl http://localhost:3010/health
```

---

## Produção

Para rodar em produção (sem hot-reload do Vite):

```bash
# Build do frontend
cd app/client
npm run build

# Servir os arquivos estáticos pelo Express
# (configure express.static apontando para client/dist)

# Iniciar o servidor
cd app
npm start
```

> Configure um proxy reverso (nginx/caddy) na frente para HTTPS e exposição do Evolution API.

---

## Variáveis de ambiente — referência completa

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3010` | Porta da API |
| `DATABASE_PATH` | `./data/leads.db` | Caminho do arquivo SQLite |
| `GEMINI_API_KEY` | — | Chave da API do Google Gemini (obrigatória para IA) |
| `CRM_WEBHOOK_URL` | — | URL do webhook do CRM externo |
| `CRM_BASE_URL` | `http://localhost:7003` | Base URL do CRM (para mock local) |
| `REPETITION_WINDOW_MINUTES` | `10` | Janela de filtro de repetição de mensagem |
| `NOISE_DUPLICATE_WINDOW_HOURS` | `24` | Janela de deduplicação de ruído |
| `LOG_LEVEL` | `info` | Nível de log do pino (`debug`, `info`, `warn`, `error`) |

---

## Licença

MIT
