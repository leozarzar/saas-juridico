#!/bin/bash

# Script para testar o webhook do WhatsApp sem precisar mandar mensagem real

echo "🧪 Testando WhatsApp Webhook"
echo "============================"
echo ""

# Verificar se URL foi passada
WEBHOOK_URL="${1:-http://localhost:3010/api/channels/whatsapp/webhook}"
PHONE="${2:-5511999999999}"
NAME="${3:-João Silva}"
MESSAGE="${4:-Olá, preciso de um advogado para rescisão}"

echo "Enviando para: $WEBHOOK_URL"
echo "Telefone: $PHONE"
echo "Nome: $NAME"
echo "Mensagem: $MESSAGE"
echo ""

curl -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "{
    \"event\": \"MESSAGES_UPSERT\",
    \"data\": {
      \"key\": {
        \"remoteJid\": \"${PHONE}@s.whatsapp.net\",
        \"fromMe\": false
      },
      \"pushName\": \"$NAME\",
      \"message\": {
        \"conversation\": \"$MESSAGE\"
      }
    }
  }"

echo ""
echo ""
echo "✓ Teste enviado!"
echo "Verifique http://localhost:3010/inbox para ver o lead criado"
