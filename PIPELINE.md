# Pipeline de Processamento de Eventos

> Documentação viva — atualizada sempre que o fluxo mudar.

---

## Visão geral

Cada mensagem recebida (WhatsApp, Instagram, Email ou Form) passa por **três fases**:

- **Fase 1 — Ingestion** (síncrona, dentro do handler HTTP): filtra ruído, deduplica, registra o evento e o lead.
- **Fase 2 — Pipeline** (assíncrona, via `setImmediate`): classifica o lead e gera sugestões de merge por nome.
- **Fase 3 — Conversa IA** (assíncrona com debounce, via `enqueueAICheck`): sustenta a conversa com o lead usando Gemini, executa operações estruturadas e responde via canal de origem.

---

## Fase 1 — Ingestion (`services/ingestion.js`)

```
Mensagem chega
      |
      v
Filtro de ruído  (msg vazia ou < 3 chars)
  É ruído? ── SIM ──> broadcast lead.noise_filtered (reason: 'empty') → retorna isFiltered
      | NÃO
      v
Normaliza IDs do payload (phone, email, psid, handle)
      |
      v
Filtro de repetição  (mesma mensagem do mesmo remetente recentemente)
  Evento repetido? ── SIM ──> broadcast lead.event_repeated → retorna isFiltered
      | NÃO
      v
Análise via IA  (extractAndCheckSpam)
  • Extrai do texto: nome, email, telefone, @instagram
  • Detecta spam (sofisticado)
  Fallback sem GEMINI_API_KEY: heurística + regex
      |
  É spam? ── SIM ──> broadcast lead.noise_filtered (reason: 'spam') → retorna isFiltered
      | NÃO
      v
Combina IDs do payload + IDs extraídos pela IA
      |
      v
Checagem de duplicação
  Telefone / email / instagram já existe no sistema?
    |
    NÃO ──> Cria lead novo (recebe tag 'IA' automaticamente)
    |
    SIM ──> Usa lead existente / acrescenta novos campos
      |
      v
Cria evento no histórico do lead
      |
      v
Insere identificadores
  Colisão com outro lead ──> createSuggestion (identifier_collision)
      |
      v
Atualiza nome do lead
      |
      v
broadcast lead.received (novo) | lead.event_added (existente)
broadcast lead.merge_suggested (para cada sugestão)
      |
      v
setImmediate → Fase 2 (pipeline.js)

Lead tem tag 'IA'? ── SIM ──> enqueueAICheck(leadId, eventId) → Fase 3
      |
      v
retorna { lead, event, isNew, mergeSuggestions }
```

---

## Fase 2 — Pipeline (`services/pipeline.js`)

Executada de forma assíncrona após a Fase 1.

```
Step 1 — Classificação via IA
  classify({ name, history })
  → classifica tipo jurídico e temperatura
  Retorna: legalType, temperature, confidence, reasoning
  Fallback sem GEMINI_API_KEY: heurística
      |
  Atualiza lead (legal_type, temperature, confidence, reasoning)
  broadcast lead.classified
      |
      v
Primeiro evento? ── NÃO ──> FIM
      | SIM
      v
Step 2 — Checagem de nome para merge
  O nome deste lead já existe em outro lead no sistema?
  SIM ──> createSuggestion (same_name)
          broadcast lead.merge_suggested
      |
      v
FIM
```

---

## Fase 3 — Conversa IA (`services/aiConversation.js`)

Ativada por `enqueueAICheck(leadId, eventId)`. Só executa se o lead tiver a tag `'IA'`.

### Debounce (8 segundos)

```
enqueueAICheck(leadId, eventId) chamado
      |
      v
setTimeout(checkAndRun, 8000)
      |
      v (8 s depois)
checkAndRun(leadId, eventId)
  getLastMessageEvent(leadId)
  lastEvent.id !== eventId? ── SIM ──> nova mensagem chegou → aborta (will run again)
      | NÃO
  hasTag(leadId, 'IA')? ── NÃO ──> lead transferido/finalizado → aborta
      | SIM
      v
runAIConversation(leadId, eventId)
```

### Execução da conversa

```
runAIConversation(leadId, eventId)
      |
      v
Carrega contexto completo do lead:
  • lead (campos + tags)
  • mensagens da conversa (exceto notas: author ≠ 'nota')
  • identificadores
  • atividades abertas
  • sugestões de merge pendentes
      |
      v
Monta systemInstruction:
  • prompt base (app_settings.ai_prompt, configurável na interface)
  • contexto do lead injetado no placeholder {{LEAD_CONTEXT}}
      |
      v
buildContents(messages):
  • inbound → role: 'user'
  • outbound → role: 'model'
  • mensagens consecutivas do mesmo papel são concatenadas
  injectFormatInstruction(contents):
    → acrescenta instrução de formato JSON ao último turno 'user'
      |
      v
Chama Gemini (gemini-2.0-flash) com responseMimeType: 'application/json'
      |
      v
Parse da resposta:
  {
    "resposta": "texto para o lead, ou null",
    "operacoes": [ ... ]
  }
      |
      v
executeOperations(leadId, eventId, lead, operacoes)
      |
      v
Se parsed.resposta ≠ null e lead tem telefone:
  sendWhatsAppText(phone, resposta)
```

### Operações estruturadas disponíveis

| `tipo`                | O que faz                                                                |
|-----------------------|--------------------------------------------------------------------------|
| `AtualizarLead`       | `updateLead` com os `campos` fornecidos; broadcast `lead.updated`        |
| `CriarAtividade`      | `createActivity` com título/descrição/prazo/prioridade; broadcast `activity.created` |
| `AtualizarAtividade`  | `updateActivity(id, campos)`; broadcast `activity.updated`               |
| `TransferirParaHumano`| Remove tag `'IA'`, status → `'aguardando_humano'`; broadcast `lead.transferred_to_human` |
| `EnviarParaCRM`       | `dispatch(lead)` → envia ao CRM externo; broadcast `lead.sent_to_crm`   |
| `TomarNota`           | Insere mensagem com `author: 'nota'` (excluída do histórico da IA)       |
| `ResolverMerge`       | `acceptMerge` ou `rejectMerge` conforme `acao`; broadcast `lead.merged` |

---

## Tags de lead

| Tag    | Significado                                                 |
|--------|-------------------------------------------------------------|
| `IA`   | Lead está no fluxo da IA; atribuída automaticamente ao criar |
| (livre)| Qualquer tag adicional pode ser adicionada manualmente       |

A tag `'IA'` é removida automaticamente pela operação `TransferirParaHumano`.

---

## Merge de dois leads

Quando um operador (ou a IA via `ResolverMerge`) aprova uma sugestão:
1. Os dados do lead B são fundidos no lead A (identifiers, events, messages, activities).
2. O lead B recebe `merged_into = leadA.id` e `status = 'merged'`.
3. Qualquer novo evento do lead B é redirecionado para o lead A.

---

## Broadcasts WebSocket emitidos

| Tipo                       | Quando                                                          |
|----------------------------|-----------------------------------------------------------------|
| `lead.noise_filtered`      | Mensagem vazia, spam ou repetida                                |
| `lead.event_repeated`      | Evento duplicado dentro da janela de repetição                  |
| `lead.received`            | Novo lead criado com sucesso                                    |
| `lead.event_added`         | Evento adicionado a lead existente                              |
| `lead.merge_suggested`     | Sugestão de merge gerada (colisão de id ou mesmo nome)          |
| `lead.classified`          | Classificação de tipo/temperatura concluída                     |
| `lead.merged`              | Dois leads fundidos                                             |
| `lead.updated`             | Operação `AtualizarLead` executada pela IA                      |
| `lead.transferred_to_human`| Operação `TransferirParaHumano` executada; tag `IA` removida    |
| `activity.created`         | Operação `CriarAtividade` executada                             |
| `activity.updated`         | Operação `AtualizarAtividade` executada                         |
| `lead.sent_to_crm`         | Operação `EnviarParaCRM` executada                              |
| `pipeline.failed`          | Erro em qualquer step do pipeline                               |

---

## Configuração do prompt da IA

O prompt base da IA é armazenado na tabela `app_settings` com a chave `ai_prompt`.
É editável em tempo real na página **Configurações** do frontend (`/settings`).

Use o placeholder `{{LEAD_CONTEXT}}` no prompt — ele é substituído automaticamente
pelo contexto completo do lead (dados, histórico, atividades, sugestões de merge) antes
de cada chamada ao Gemini.

---

## Canais suportados

| Canal     | Identificadores usados          |
|-----------|---------------------------------|
| WhatsApp  | `phone`                         |
| Instagram | `instagram_psid`                |
| Email     | `email`                         |
| Form/API  | `phone` e/ou `email`            |


---

## Fase 1 — Ingestion (`services/ingestion.js`)

```
Mensagem chega
      |
      v
Filtro de ruído  (msg vazia ou < 3 chars)
  É ruído? ── SIM ──> broadcast lead.noise_filtered (reason: 'empty') → retorna isFiltered
      | NÃO
      v
  Normaliza IDs do payload (phone, email, psid, handle)
      |
      v
Filtro de repetição  (mesma mensagem do mesmo remetente recentemente)
  Evento repetido? ── SIM ──> broadcast lead.event_repeated → retorna isFiltered
      | NÃO
      v
Análise via IA  (extractAndCheckSpam — mensagem única)
  • Extrai do texto: nome, email, telefone, @instagram
  • Detecta spam (sofisticado)
  Fallback sem GEMINI_API_KEY: heurística + regex
      |
  É spam? ── SIM ──> broadcast lead.noise_filtered (reason: 'spam') → retorna isFiltered
      | NÃO
      v
  Combina IDs do payload + IDs extraídos pela IA
      |
      v
Checagem de duplicação
  Telefone / email / instagram já existe no sistema?
    |
    NÃO ──> Cria lead novo
    |
    SIM ──> O nome é igual?
              SIM ──> Usa lead existente / acrescenta novos campos
              NÃO ──> Cria lead novo
                      (colisão de identificador ao inserir
                       gera merge_suggestion automaticamente)
      |
      v
  Cria evento no histórico do lead
      |
      v
  Insere identificadores
    Colisão com outro lead ──> createSuggestion (identifier_collision)
      |
      v
  Atualiza nome do lead
      |
      v
  broadcast lead.received (novo) | lead.event_added (existente)
  broadcast lead.merge_suggested (para cada sugestão)
      |
      v
  setImmediate → Fase 2
  retorna { lead, event, isNew, mergeSuggestions }
```

---

## Fase 2 — Pipeline (`services/pipeline.js`)

Executada de forma assíncrona após a Fase 1.

```
Step 1 — Análise via IA de todo o histórico do lead
  classify({ name, history })
  → classifica tipo jurídico e temperatura
  Retorna: legalType, temperature, confidence, reasoning
  Fallback sem GEMINI_API_KEY: heurística
      |
  Atualiza lead (legal_type, temperature, confidence, reasoning)
  broadcast lead.classified
      |
      v
Primeiro contato? ── NÃO ──> FIM
      | SIM
      v
Step 2 — Enviar resposta inicial
  generateConversation
  sendWhatsAppText (se canal = WA)
      |
  Atualiza lead (status: 'responded')
      |
      v
Step 3 — Checagem de nome
  O nome deste lead já existe em outro lead no sistema?
  SIM ──> createSuggestion (same_name)
          broadcast lead.merge_suggested
      |
      v
Step 4 — Criar atividade
  createForLead
      |
  Atualiza lead (status: 'activity_created')
      |
      v
Step 5 — Enviar para CRM
  dispatch(lead, activity)
      |
  FIM: lead cadastrado no CRM
```

---

## Merge de dois leads

Quando um operador aprova uma sugestão de merge:
1. Os dados do lead B são fundidos no lead A (identifiers, events, messages, activities).
2. O lead B recebe `merged_into = leadA.id` e `status = 'merged'`.
3. Qualquer novo evento do lead B é redirecionado para o lead A.

---

## Broadcasts WebSocket emitidos

| Tipo                  | Quando                                              |
|-----------------------|-----------------------------------------------------|
| `lead.noise_filtered` | Mensagem vazia, spam, ou repetida                   |
| `lead.event_repeated` | Evento duplicado dentro da janela de repetição      |
| `lead.received`       | Novo lead criado com sucesso                        |
| `lead.event_added`    | Evento adicionado a lead existente                  |
| `lead.merge_suggested`| Sugestão de merge gerada (colisão ou mesmo nome)    |
| `lead.classified`     | Classificação de tipo/temperatura concluída         |
| `lead.merged`         | Dois leads fundidos                                 |
| `pipeline.failed`     | Erro em qualquer step do pipeline                   |

---

## Canais suportados

| Canal     | Identificadores usados          |
|-----------|---------------------------------|
| WhatsApp  | `phone`                         |
| Instagram | `instagram_psid`                |
| Email     | `email`                         |
| Form/API  | `phone` e/ou `email`            |
