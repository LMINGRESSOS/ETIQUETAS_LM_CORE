---
name: project_map
description: Mapa arquitetural completo do ETIQUETAS_LM_CORE (diretorios ativos, views, componentes, rotas, UX e paleta de cores).
trigger: always_on
---

# Mapa Arquitetural — ETIQUETAS_LM_CORE

## 1. Diretorios Ativos (Ignorar Raiz Legada)
- **Frontend Ativo**: `firebase/public/` (`index.html`, `styles/main.css`, `js/app.js`, `js/utils.js`, `js/data/fluxoData.js`, `js/components/*.js`, `assets/*`).
- **Backend Ativo**: `firebase/functions/` (`index.js`, `auth.js`, `database.js`, `routes/*.routes.js`).
- **Raiz (`server.js`, `package.json`)**: Apenas launcher desktop Windows (`.exe` via `pkg`) que sincroniza relogio e abre navegador. Nao contem logica da aplicacao web.

## 2. Mapeamento Direto: Aba/View -> Frontend JS -> Rota Backend
- **Login**: `#loginView` -> `js/components/login.js` -> `/api/auth` (`routes/auth.routes.js`, `auth.js`)
- **Dashboard Geral**: `dashboard` (`#dashboardView`) -> `js/components/mainDashboard.js` -> agrega `/api/blocagem`, `/api/calendario`, `/api/assemblies`, `/api/fluxo`
- **Blocagem**: `blocagem` (`#blocagemView`) -> `js/components/blocagem.js` -> `/api/blocagem` (`routes/blocagem.routes.js`)
- **Troco P/ Evento**: `calculoTroco` (`#calculoTrocoView`) -> `js/components/calculoTroco.js` + `js/data/fluxoData.js` -> `/api/logistica` (`routes/logistica.routes.js`), `/api/clients`, `/api/assemblies`
- **Montagem**: `montagem` (`#montagemView`) -> `js/components/montagem.js` -> `/api/assemblies` (`routes/assemblies.routes.js`)
- **Desmontagem**: `labels` (`#labelsView`) -> `js/components/desmontagem.js` -> `/api/disassemblies` (`routes/disassemblies.routes.js`), `/api/labels`
- **Etiqueta (Gestao / Impressao 57x50mm)**: `etiqueta` (`#etiquetaView`) -> `js/components/etiqueta.js` + `js/components/labelEditor.js` -> `/api/labels` (`routes/labels.routes.js`)
- **Fluxo Financeiro**: `fluxo` (`#fluxoView`) -> `js/components/fluxo.js` -> `/api/fluxo` (`routes/fluxo.routes.js`)
- **Extrato Financeiro**: `extratoFinanceiro` (`#extratoFinanceiroView`) -> `js/components/extrato.js` -> `/api/extrato` (`routes/extrato.routes.js`)
- **Black List / Gerentes**: `blacklist` (`#blacklistView`) -> `js/components/blacklist.js` -> `/api/blacklist` (`routes/blacklist.routes.js`)
- **Parceiros B2B**: `clientes` (`#clientesView`) -> `js/components/clientes.js` + `js/components/b2b.js` -> `/api/clients` (`routes/clients.routes.js`)
- **Calendario / Saques**: `calendario` (`#calendarioView`) -> `js/components/calendario.js` -> `/api/calendario` (`routes/calendario.routes.js`)
- **Calculadora**: Modal flutuante -> `js/components/calculator.js`
- **Usuarios (Master)**: `users` (`#usersView`) -> `js/components/userManagement.js` -> `/api/users` (`routes/users.routes.js`)
- **Logs (Master)**: `logs` (`#logsView`) -> `js/components/auditLogs.js` -> `/api/logs` (`routes/logs.routes.js`)

## 3. Camada de Dados e Backend (`firebase/functions/`)
- `database.js`: Adapter SQL-compativel (`db.run`, `db.get`, `db.all`) sobre Firestore (`_numericId`, cache persistente `_cache` via `getCachedData`/`invalidateCache` e contadores `_aggregates`).
- `auth.js`: JWT (`8h`, segredo persistido em `_config/jwt`), perfis `master` e `editor`, `authMiddleware` e `roleMiddleware`. Invalida cache `join_users` ao criar/editar/excluir usuario.
- `routes/logistica.routes.js`: Conecta ao Firestore externo `logistica-lm-ingressos` (ciclo Quarta-Terca, fuso `America/Sao_Paulo`, `VERIFIED_MANAGER_ALIASES`).

## 4. Helpers Globais Reutilizaveis (`js/app.js` e `js/utils.js`)
- **Requisicoes e Sessao (`app`)**: `app.apiRequest(url, options)`, `app.cachedApiRequest(url, ttlMs)`, `app.invalidateCacheFor(prefix)`, `app.showLoading(msg)` / `app.hideLoading()`, `app.switchTab(viewName)`, `app.escapeHtml(text)`.
- **Utilitarios (`utils`)**: `utils.NOTE_TYPES_CONFIG`, `utils.getLabelValue(type)`, `utils.formatCurrency(val)`, `utils.formatNumberBr(num)`, `utils.parseAmountValue(str)`, `utils.formatDateTime(str)`, `utils.formatDate(str)`, `utils.escapeHtml(text)`, `utils.showToast(msg, type)`, `utils.closeModal(id)`, `utils.debounce(fn, delay)`, `utils.renderManagerSelector(containerId, selectedIds, onChange, customManagers)`, `utils.generateUUID()`.
- **Regras Globais de DOM em `app.js`**:
  - Inputs `text`/`search` e `textarea` convertem automaticamente para `UPPERCASE` (exceto `#username`, `#newUsername`, `#calendarioModalBankRequestText`).
  - Cooldown global anti-duplo-clique em botoes (`1500ms` padrao, `500ms` secundarios/info, `400ms` nav/filtros; adicione `.no-cooldown` para isentar).
  - Modais criados dentro de views com `.card` devem ser anexados a `document.body` (evita bug de `position: fixed` com `transform` no `.card:hover`).

## 5. Design System e Paleta Oficial (`styles/main.css`)
- **Fonte e Escala**: `Inter` (400..700), `body { zoom: 90%; }`, layout `.app-layout` com `.sidebar` recolhivel (`70px` -> `250px`) e `.top-header` (`80px`).
- **Tema Dark / Black**: `--bg-primary: #000000`, `--bg-secondary: #0a0a0a`, `--bg-card: #0a0a0a`, `--bg-tertiary` / `--bg-input`: `#171717`, `--bg-hover: #262626`, `--border-color: #262626`.
- **Marca**: `--primary: #6366f1`, `--primary-dark: #4f46e5`, `--primary-light: #818cf8`, `--secondary: #8b5cf6`, `--accent: #ec4899`.
- **Texto**: `--text-primary: #f1f5f9`, `--text-secondary: #cbd5e1`, `--text-muted: #94a3b8`.
- **Status**: `--success: #10b981`, `--warning: #f59e0b`, `--error: #ef4444`, `--info: #3b82f6`.
- **Cores e Valores por Tipo**:
  - `2` (R$ 200): `#3498db` | `5` (R$ 300): `#9b59b6` | `10` (R$ 300): `#722f37` (texto `#c0545e`) | `bloco` (R$ 250): `#e67e22` | `moedas` (R$ 50): `#f1c40f` | `moedas_miudas` (R$ 10): `#2ecc71`.
