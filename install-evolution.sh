#!/bin/bash
set -e

echo "🚀 Evolution API Setup para WhatsApp"
echo "===================================="
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js não encontrado. Instale com: brew install node"
    exit 1
fi

echo "✓ Node.js encontrado: $(node -v)"
echo ""

# Clone Evolution API
echo "📦 Clonando Evolution API..."
if [ -d "evolution-api" ]; then
    echo "⚠️  Pasta evolution-api já existe. Usando versão existente."
else
    git clone https://github.com/EvolutionAPI/evolution-api.git evolution-api
fi

cd evolution-api

# Install dependencies
echo "📥 Instalando dependências..."
npm install --legacy-peer-deps

# Create .env
echo "⚙️  Criando arquivo .env..."
if [ ! -f .env ]; then
    cat > .env << 'EOF'
SERVER_PORT=8080
API_KEY=your-super-secret-api-key-change-this
DATABASE_URL=sqlite:./database.sqlite
SESSION_FOLDER=./sessions
LOG_LEVEL=info
WEBHOOK_URL=http://localhost:3010/api/channels/whatsapp/webhook
EOF
    echo "⚠️  Arquivo .env criado. Atualize a API_KEY!"
else
    echo "✓ .env já existe"
fi

echo ""
echo "✅ Setup concluído!"
echo ""
echo "Próximos passos:"
echo "1. Edite evolution-api/.env e altere API_KEY para algo seguro"
echo "2. Execute: cd evolution-api && npm run start"
echo "3. Em outro terminal, crie uma instância:"
echo "   curl -X POST http://localhost:8080/instance/create -H 'apikey: SEU_API_KEY' -H 'Content-Type: application/json' -d '{\"instanceName\": \"minha-instancia\", \"integration\": \"WHATSAPP-BAILEYS\"}'"
echo "4. Escaneie o QR code com seu WhatsApp"
echo "5. Configure em http://localhost:3010/connections"
echo ""
echo "📖 Guia completo: veja EVOLUTION_SETUP.md"
