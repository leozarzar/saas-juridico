# Setup WhatsApp + Evolution API — Guia Rápido

## 1️⃣ Instalar Evolution API

```bash
cd /Users/leonardoandrade/Documents/Projetos/JavaScript/saas-juridico

# Executar script de instalação
bash install-evolution.sh

# Seguir as instruções e editar evolution-api/.env
```

## 2️⃣ Iniciar Evolution API

Em um terminal separado:

```bash
cd evolution-api
npm run start
```

Vai aparecer:
```
✓ Evolution API listening on port 8080
✓ Database connected
```

## 3️⃣ Criar Instância WhatsApp

Em outro terminal:

```bash
# Substitua 'sua-chave' pela API_KEY que configurou em .env
API_KEY="sua-chave-super-secreta-aqui"

curl -X POST http://localhost:8080/instance/create \
  -H "Content-Type: application/json" \
  -H "apikey: $API_KEY" \
  -d '{
    "instanceName": "minha-instancia",
    "integration": "WHATSAPP-BAILEYS"
  }'
```

Copie o `qrCode` da resposta.

## 4️⃣ Escanear QR Code

```bash
# Ver QR code no terminal
API_KEY="sua-chave-super-secreta-aqui"

curl -s http://localhost:8080/instance/qrcode/minha-instancia \
  -H "apikey: $API_KEY" | jq -r '.qrCode' | qrencode -t UTF8
```

**Ou**, copie o valor de `qrCode` e use um gerador online: https://www.qr-code-generator.com/

Escaneie com seu WhatsApp (câmera ou qualquer app de QR code).

## 5️⃣ Configurar Webhook

```bash
API_KEY="sua-chave-super-secreta-aqui"

curl -X PUT http://localhost:8080/instance/webhook/minha-instancia \
  -H "Content-Type: application/json" \
  -H "apikey: $API_KEY" \
  -d '{
    "url": "http://localhost:3010/api/channels/whatsapp/webhook",
    "events": ["MESSAGES_UPSERT"]
  }'
```

## 6️⃣ Configurar no Dashboard

1. Abra http://localhost:3010/connections
2. Vá para seção **WhatsApp (Evolution API)**
3. Preencha:
   - **Webhook URL do Evolution API**: `http://localhost:8080`
   - **API Key do Evolution**: `sua-chave-super-secreta-aqui`
   - **Nome da instância**: `minha-instancia`
4. Clique em **Testar conexão**
5. Ative o toggle **Ativo**
6. Clique em **Salvar**

## 7️⃣ Testar

**Opção A: Mandar mensagem real no WhatsApp**

1. Abra seu WhatsApp (número pessoal diferente)
2. Procure pelo número conectado à Evolution
3. Mande: "Olá, preciso de um advogado"
4. Vá em http://localhost:3010/inbox
5. Lead deve aparecer com `source: whatsapp`

**Opção B: Simular webhook (sem mensagem real)**

```bash
bash test-whatsapp-webhook.sh
```

Ou customizado:

```bash
bash test-whatsapp-webhook.sh \
  "http://localhost:3010/api/channels/whatsapp/webhook" \
  "5511999999999" \
  "João Silva" \
  "Preciso de ajuda com rescisão"
```

## 🔧 Troubleshooting

**"QR code não aparece ou está vazio"**
```bash
# Verifique se a instância existe
API_KEY="sua-chave"
curl http://localhost:8080/instance/list -H "apikey: $API_KEY"
```

**"Webhook não recebe mensagens"**
```bash
# Verifique configuração do webhook
API_KEY="sua-chave"
curl http://localhost:8080/instance/webhook/minha-instancia \
  -H "apikey: $API_KEY"
```

**"Erro 404 no webhook test"**
- Verifique que seu servidor (`npm run dev` em `app/`) está rodando
- Verifique a URL: deve ser acessível da máquina onde Evolution roda

**"Evolution recusa conexão"**
```bash
# Verifique se está rodando
curl http://localhost:8080/health

# Reinicie
# Terminal do Evolution: Ctrl+C
# npm run start
```

## 📝 Próximas integrações

Depois de WhatsApp funcionar:
1. **Instagram**: Mesma seção, configure credenciais da Meta
2. **Email**: Configure IMAP e selecione intervalo de polling

## 🚀 Automação (opcional)

Para iniciar Evolution automaticamente ao iniciar o projeto, você pode:

```bash
# No package.json da raiz, altere o script dev:
"dev": "concurrently -n evolution,server,client -c cyan,blue,magenta \"cd evolution-api && npm run start\" \"npm:dev:server\" \"npm:dev:client\""
```

Assim tudo sobe com um único `npm run dev`.
