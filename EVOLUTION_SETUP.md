# Guia de Instalação: Evolution API + Integração WhatsApp

## Pré-requisitos
- Node.js ≥ 18 instalado (`node -v`)
- npm ≥ 9 (`npm -v`)
- Uma conta WhatsApp (número pessoal ou business)

## Passo 1: Clonar e instalar Evolution API

```bash
# Navegue para a pasta do projeto
cd /Users/leonardoandrade/Documents/Projetos/JavaScript/saas-juridico

# Clone o Evolution API
git clone https://github.com/EvolutionAPI/evolution-api.git evolution-api
cd evolution-api

# Instale as dependências
npm install

# Configure as variáveis de ambiente
cp .env.example .env
```

## Passo 2: Configurar Evolution API

Edite o arquivo `evolution-api/.env`:

```env
# Porta onde Evolution rodará
SERVER_PORT=8080

# Chave API (você escolhe uma senha forte)
API_KEY=sua-chave-super-secreta-aqui

# Banco de dados (SQLite é padrão)
DATABASE_URL=sqlite:./database.sqlite

# Outros configs padrão
SESSION_FOLDER=./sessions
WEBHOOK_URL=http://localhost:3010/api/channels/whatsapp/webhook
```

## Passo 3: Iniciar Evolution API

```bash
cd evolution-api
npm run start
```

Se tudo der certo, verá:
```
✓ Evolution API listening on port 8080
✓ Swagger docs available at http://localhost:8080/docs
```

**Deixe rodando em um terminal separado.**

## Passo 4: Gerar QR Code e Conectar WhatsApp

Abra em outro terminal:

```bash
# Criar uma instância
curl -X POST http://localhost:8080/instance/create \
  -H "Content-Type: application/json" \
  -H "apikey: sua-chave-super-secreta-aqui" \
  -d '{
    "instanceName": "minha-instancia",
    "integration": "WHATSAPP-BAILEYS"
  }'
```

Resposta:
```json
{
  "instance": {
    "instanceName": "minha-instancia",
    "status": "connected",
    "qrCode": "..."
  }
}
```

Copie o `qrCode` e abra em um QR code viewer, ou acesse direto:

```bash
# Ver QR code via terminal (instale qrencode antes)
brew install qrencode

curl -s http://localhost:8080/instance/qrcode/minha-instancia \
  -H "apikey: sua-chave-super-secreta-aqui" | jq -r '.qrCode' | qrencode -t UTF8
```

**Escaneie o QR code com seu WhatsApp (câmera ou app).**

Quando conectado, verá `"status": "connected"`.

## Passo 5: Configurar Webhook no Evolution

```bash
curl -X PUT http://localhost:8080/instance/webhook/minha-instancia \
  -H "Content-Type: application/json" \
  -H "apikey: sua-chave-super-secreta-aqui" \
  -d '{
    "url": "http://localhost:3010/api/channels/whatsapp/webhook",
    "events": ["MESSAGES_UPSERT", "MESSAGES_UPDATE"]
  }'
```

Resposta:
```json
{
  "webhook": {
    "url": "http://localhost:3010/api/channels/whatsapp/webhook",
    "events": ["MESSAGES_UPSERT", "MESSAGES_UPDATE"]
  }
}
```

## Passo 6: Configurar na Interface (Conexões)

Abra `http://localhost:3010/connections` no navegador e na seção **WhatsApp**:

- **Webhook URL do Evolution API**: `http://localhost:8080`
- **API Key do Evolution**: `sua-chave-super-secreta-aqui`
- **Nome da instância**: `minha-instancia`

Clique em **Testar conexão** — deve retornar `✓ 200 — Xms`

Clique em **Salvar** e ative o toggle.

## Passo 7: Teste!

1. Abra seu WhatsApp pessoal (número diferente do conectado)
2. Procure pelo nome do seu número conectado
3. Mande uma mensagem: "Olá, preciso de um advogado para rescisão"
4. Vá em `http://localhost:3010/inbox` — o lead deve aparecer com `source: whatsapp`

---

## Troubleshooting

**"QR code não aparece"**
- Evolution API pode estar desconectado. Reinicie: `npm run start`
- Verifique que o WhatsApp esteja aberto e ativo

**"Webhook não está recebendo mensagens"**
- Verifique que o webhook está configurado: `curl http://localhost:8080/instance/webhook/minha-instancia -H "apikey: ..."`
- Teste o webhook manualmente:
  ```bash
  curl -X POST http://localhost:3010/api/channels/whatsapp/webhook \
    -H "Content-Type: application/json" \
    -d '{
      "event": "MESSAGES_UPSERT",
      "data": {
        "key": { "remoteJid": "5511999999999@s.whatsapp.net", "fromMe": false },
        "pushName": "Teste",
        "message": { "conversation": "Mensagem de teste" }
      }
    }'
  ```

**"Erro de autenticação (401)"**
- Verifique a `api_key` está correta

**"Conexão recusada na porta 8080"**
- Evolution não está rodando. Inicie com `npm run start`

---

## Links úteis

- **Docs Evolution API**: https://github.com/EvolutionAPI/evolution-api
- **Swagger (quando rodando)**: http://localhost:8080/docs
- **Webhook Tester**: https://webhook.site (para testar webhooks)

## Próximos passos

Após conectar e testar:
1. Crie uma chave de API em `/connections` → **Fontes de Entrada**
2. Use `X-Source-Key` em suas requisições para identificar origem
3. Configure canais Instagram e Email para múltiplas fontes
