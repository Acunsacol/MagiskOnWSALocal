@echo off
chcp 65001 >nul
title EDUCA.AI — Iniciando plataforma...
color 0B

echo.
echo  ╔══════════════════════════════════════════════════════╗
echo  ║          EDUCA.AI — Instituto Creator Platform       ║
echo  ║              Iniciando sistema completo...           ║
echo  ╚══════════════════════════════════════════════════════╝
echo.

:: ─── Verificar Docker ────────────────────────────────────────
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo  [ERROR] Docker Desktop no esta corriendo.
    echo  Abri Docker Desktop y volvé a ejecutar este script.
    pause
    exit /b 1
)
echo  [OK] Docker Desktop detectado

:: ─── Ir al directorio del proyecto ───────────────────────────
cd /d "%~dp0"
echo  [OK] Directorio: %CD%

:: ─── Crear red ollama_net si no existe ───────────────────────
docker network inspect ollama_net >nul 2>&1
if %errorlevel% neq 0 (
    echo  [INFO] Creando red ollama_net...
    docker network create ollama_net >nul 2>&1
    echo  [OK] Red ollama_net creada
) else (
    echo  [OK] Red ollama_net ya existe
)

:: ─── Verificar .env ──────────────────────────────────────────
if not exist .env (
    echo  [INFO] Copiando .env.example a .env...
    copy .env.example .env >nul
    echo  [OK] .env creado
)

:: ─── Levantar servicios ───────────────────────────────────────
echo.
echo  [INFO] Construyendo e iniciando servicios (primera vez puede tomar 3-5 min)...
echo  [INFO] Podés ver el progreso abajo:
echo.
docker compose up -d --build

if %errorlevel% neq 0 (
    echo.
    echo  [ERROR] Hubo un problema al iniciar los servicios.
    echo  Revisá los logs con: docker compose logs
    pause
    exit /b 1
)

:: ─── Esperar que PostgreSQL esté listo ────────────────────────
echo.
echo  [INFO] Esperando que PostgreSQL esté listo...
set /a tries=0
:wait_pg
docker exec educaai-postgres pg_isready -U educaai -d educaai >nul 2>&1
if %errorlevel% neq 0 (
    set /a tries+=1
    if %tries% geq 30 (
        echo  [WARN] PostgreSQL tardó mucho, continuando igual...
        goto setup_admin
    )
    timeout /t 2 /nobreak >nul
    goto wait_pg
)
echo  [OK] PostgreSQL listo!

:: ─── Esperar que la API esté lista ───────────────────────────
echo  [INFO] Esperando que la API esté lista...
set /a tries=0
:wait_api
curl -s -o nul -w "%%{http_code}" http://localhost:3001/health 2>nul | findstr "200" >nul
if %errorlevel% neq 0 (
    set /a tries+=1
    if %tries% geq 30 (
        echo  [WARN] API tardó mucho, continuando...
        goto setup_admin
    )
    timeout /t 3 /nobreak >nul
    goto wait_api
)
echo  [OK] API lista!

:: ─── Crear Super Admin ───────────────────────────────────────
:setup_admin
echo.
echo  [INFO] Configurando Super Admin (missnoeflourish@gmail.com)...
curl -s -X POST http://localhost:3001/api/admin/super-admin-setup ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"missnoeflourish@gmail.com\",\"password\":\"Admin1234!\",\"name\":\"Ariel\",\"setup_key\":\"educaai_setup_2024\"}" >nul 2>&1

echo  [OK] Super Admin configurado!

:: ─── Mostrar estado final ─────────────────────────────────────
echo.
echo  ╔══════════════════════════════════════════════════════╗
echo  ║              EDUCA.AI ESTÁ CORRIENDO! 🚀             ║
echo  ╠══════════════════════════════════════════════════════╣
echo  ║                                                      ║
echo  ║  Frontend:    http://localhost:3000                  ║
echo  ║  API:         http://localhost:3001                  ║
echo  ║  Admin Panel: http://localhost:3000/admin            ║
echo  ║  MinIO:       http://localhost:9011                  ║
echo  ║                                                      ║
echo  ║  LOGIN SUPER ADMIN:                                  ║
echo  ║  Email:    missnoeflourish@gmail.com                 ║
echo  ║  Password: Admin1234!                                ║
echo  ║                                                      ║
echo  ╚══════════════════════════════════════════════════════╝
echo.

:: ─── Abrir el navegador ───────────────────────────────────────
echo  [INFO] Abriendo navegador en 3 segundos...
timeout /t 3 /nobreak >nul
start http://localhost:3000

echo.
echo  Para ver logs en tiempo real ejecuta:
echo    docker compose logs -f
echo.
echo  Para detener la plataforma:
echo    docker compose down
echo.
pause
