#!/bin/bash
# EDUCA.AI — Script de inicio para Linux/Mac/WSL

set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║       EDUCA.AI — Instituto Creator Platform          ║${NC}"
echo -e "${BLUE}║           Iniciando sistema completo...              ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════╝${NC}"
echo ""

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ─── Verificar Docker ────────────────────────────────────────
if ! docker info >/dev/null 2>&1; then
    echo -e "${RED}[ERROR] Docker no está corriendo. Inicialo primero.${NC}"
    exit 1
fi
echo -e "${GREEN}[OK] Docker detectado${NC}"

# ─── Red ollama_net ───────────────────────────────────────────
if ! docker network inspect ollama_net >/dev/null 2>&1; then
    echo -e "${YELLOW}[INFO] Creando red ollama_net...${NC}"
    docker network create ollama_net >/dev/null
    echo -e "${GREEN}[OK] Red creada${NC}"
else
    echo -e "${GREEN}[OK] Red ollama_net existe${NC}"
fi

# ─── .env ─────────────────────────────────────────────────────
if [ ! -f .env ]; then
    cp .env.example .env
    echo -e "${GREEN}[OK] .env creado desde .env.example${NC}"
fi

# ─── Build + Up ───────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[INFO] Construyendo e iniciando servicios...${NC}"
docker compose up -d --build

echo ""
echo -e "${YELLOW}[INFO] Esperando PostgreSQL...${NC}"
for i in {1..30}; do
    if docker exec educaai-postgres pg_isready -U educaai -d educaai >/dev/null 2>&1; then
        echo -e "${GREEN}[OK] PostgreSQL listo${NC}"
        break
    fi
    sleep 2
done

echo -e "${YELLOW}[INFO] Esperando API...${NC}"
for i in {1..30}; do
    if curl -s http://localhost:3001/health >/dev/null 2>&1; then
        echo -e "${GREEN}[OK] API lista${NC}"
        break
    fi
    sleep 3
done

# ─── Super Admin ─────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[INFO] Configurando Super Admin...${NC}"
curl -s -X POST http://localhost:3001/api/admin/super-admin-setup \
  -H "Content-Type: application/json" \
  -d '{"email":"missnoeflourish@gmail.com","password":"Admin1234!","name":"Ariel","setup_key":"educaai_setup_2024"}' >/dev/null

echo -e "${GREEN}[OK] Super Admin configurado!${NC}"

# ─── Estado final ─────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║           EDUCA.AI ESTÁ CORRIENDO! 🚀                ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║                                                      ║${NC}"
echo -e "${GREEN}║  Frontend:  http://localhost:3000                    ║${NC}"
echo -e "${GREEN}║  API:       http://localhost:3001                    ║${NC}"
echo -e "${GREEN}║  MinIO:     http://localhost:9011                    ║${NC}"
echo -e "${GREEN}║                                                      ║${NC}"
echo -e "${GREEN}║  LOGIN:                                              ║${NC}"
echo -e "${GREEN}║  Email:    missnoeflourish@gmail.com                 ║${NC}"
echo -e "${GREEN}║  Password: Admin1234!                                ║${NC}"
echo -e "${GREEN}║                                                      ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════╝${NC}"
echo ""

# Abrir browser si está disponible
if command -v xdg-open &>/dev/null; then
    xdg-open http://localhost:3000 &
elif command -v open &>/dev/null; then
    open http://localhost:3000
fi

echo "Logs en tiempo real: docker compose logs -f"
echo "Detener: docker compose down"
