---
name: project_map
description: Mapa arquitetural completo do ETIQUETAS_LM_CORE (diretorios ativos, stack, endpoints, modulos frontend, helpers globais, UX e pastas a ignorar).
trigger: always_on
---

# Mapa Arquitetural — ETIQUETAS_LM_CORE

## 1. Estrutura de Diretorios (Ativos vs. Legados/Builds a Ignorar)
```text
etiqueta-core/
├── server.js, package.json      # ATIVO (Desktop): Launcher Windows (.exe via pkg) — sincroniza relogio e abre navegador
├── firebase/
│   ├── firebase.json, .firebaserc, firestore.indexes.json
│   ├── public/                  # ATIVO: Frontend SPA Web
│   │   ├── index.html           # Views SPA (#*View) + imports com cache-busting (?v=YYYYMMDD_HHMM)
│   │   ├── styles/main.css      # Design system dark ("Tons de Black")
│   │   ├── assets/              # bg.png, logo.png, logo-icone.png, favicons
│   │   └── js/                  # app.js, utils.js, data/fluxoData.js e components/*.js (18 componentes)
│   └── functions/               # ATIVO: Backend API Express + Firestore (Node 22, CommonJS)
│       ├── index.js             # App Express (/api/*), jobs de manutencao e export Cloud Function (api)
│       ├── database.js          # Adapter SQL-compativel sobre Firestore + cache (_cache) e contadores (_aggregates)
│       ├── auth.js              # Autenticacao JWT (8h, _config/jwt) + bcrypt + middlewares master/editor
│       └── routes/*.routes.js   # 13 modulos de rotas REST
└── [IGNORAR SEMPRE]             # NUNCA editar nem pesquisar em tarefas de produto:
    └── firebase/public_backup_padrao/, public_deprecated*, APD_510_T88V_EWM/, firebase/.firebase/,
        .gemini/, scratch/, node_modules/, *.sqlite, *.db, *.exe, *.bak, *.log
```

## 2. Stack, Camada de Dados & Fluxo Oficial de Deploy
- **Stack:** 100% JavaScript — Vanilla JS + HTML5/CSS3 + Chart.js (`datalabels`) + FontAwesome 6 + `qrcode.min.js` no frontend; Node.js 22 (CommonJS) + Express + `firebase-admin`/Firestore + `jsonwebtoken` + `bcrypt` no backend.
- **Firestore (`firebase/functions/database.js`):** Colecoes `users`, `labels`, `audit_logs`, `assemblies`, `assembly_photos`, `disassemblies`, `blocagem_previsoes`, `fluxo_observations`, `extrato_financeiro`, `extrato_recorrencias`, `b2b_clients`, `managers`, `manager_breakages`, `calendar_provisions` + internas (`_config`, `_cache`, `_aggregates`, `_counters`, `_cooldowns`, `_idempotency_keys`).
  - *Regra do Adapter:* `id` numerico e virtual (`_numericId`/docId); nao use `WHERE id != ?` em SQL (filtre em JS) e invalide caches (`db.invalidateCache(...)`, ex: `join_users`) ao mutar registros relacionados.
- **Integracao Logistica (`routes/logistica.routes.js`):** Conecta ao Firestore externo `logistica-lm-ingressos` (`costTables`, `events`, `financeClients`; ciclo Quarta-Terca, fuso `America/Sao_Paulo`, `VERIFIED_MANAGER_ALIASES`).
- **Deploy Oficial (Git -> AWS):** Validar sintaxe (`node --check`), atualizar `?v=YYYYMMDD_HHMM` em `firebase/public/index.html` quando tocar `.js`/`.css` do frontend, e executar commit padronizado + `git push origin main` (dispara deploy automatico na AWS; nao executar `firebase deploy`).

## 3. Rotas / Endpoints Backend (`firebase/functions/index.js` + `routes/`)
- `/api/auth` (`auth.routes.js`): `POST /login`, `POST /verify`.
- `/api/users` (`users.routes.js`, master): `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`.
- `/api/logs` (`logs.routes.js`, master): `GET /`.
- `/api/labels` (`labels.routes.js`): `GET /`, `GET /:id`, `GET /:id/history`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/restore`, `POST /:id/print`, `POST /expire-mounted`.
- `/api/assemblies` (`assemblies.routes.js`): `GET /`, `POST /`, `PUT /:id`, `PATCH /:id/client`, `DELETE /:id`, `GET|POST /:id/photos`, `DELETE /:id/photos/:photoId`, `POST /labels_by_ids`, `POST /fix_phantoms`.
- `/api/disassemblies` (`disassemblies.routes.js`): `GET /`, `POST /`, `PUT /:id`, `PATCH /:id/complete`, `DELETE /:id`, `POST /auto-close-partials`.
- `/api/blocagem` (`blocagem.routes.js`): `GET /previsao`, `POST /previsao`, `GET /status`.
- `/api/fluxo` (`fluxo.routes.js`): `GET /`, `POST /observacao`.
- `/api/extrato` (`extrato.routes.js`): `GET|POST /`, `PUT|DELETE /:id`, `POST /:id/responder`, `GET /recorrencias`, `PUT|DELETE /recorrencias/:id`, `POST /recorrencias/:id/responder`.
- `/api/clients` (`clients.routes.js`): `GET|POST /`, `PUT|DELETE /:id`, `PATCH /:id/fluxo`.
- `/api/blacklist` (`blacklist.routes.js`): `GET /stats`, `GET|POST /managers`, `PUT|DELETE /managers/:id`.
- `/api/calendario` (`calendario.routes.js`): `GET|POST /`, `PUT|DELETE /:id`, `PUT /:id/status`, `POST /import`, `DELETE /cleanup-duplicates`.
- `/api/logistica` (`logistica.routes.js`): `GET /eventos-semana` + helper `syncTrocoStatusToLogistica`.
- `index.js` (diretas): `GET /api/health`, `GET /api/system/run-background-jobs` (recicla etiquetas desmontadas >45d), `GET /api/query-labels`, `GET /api/expire-mounted`, `GET /api/scan-zombie-labels`.

## 4. Modulos Frontend (`firebase/public/js/`)
- **Login:** `#loginView` -> `components/login.js` (`loginComponent`) -> `/api/auth`.
- **Dashboard Geral:** `dashboard` (`#dashboardView`) -> `components/mainDashboard.js` (`mainDashboard`) -> agrega `/api/blocagem`, `/api/calendario`, `/api/assemblies`, `/api/fluxo`.
- **Etiquetas & Impressao:** `etiqueta` (`#etiquetaView`) -> `components/etiqueta.js` (`etiquetaModule`), `components/dashboard.js` (`dashboard`) e `components/labelEditor.js` (`labelEditor`, `printLabel` termica com QR Code) -> `/api/labels`.
- **Troco p/ Evento:** `calculoTroco` (`#calculoTrocoView`) -> `components/calculoTroco.js` (`calculoTrocoModule`) + `data/fluxoData.js` (`fluxoData`) -> `/api/logistica`, `/api/clients`, `/api/assemblies`.
- **Montagem & Desmontagem:** `montagem` (`#montagemView`) -> `components/montagem.js` (`montagem`) -> `/api/assemblies`; `labels` / alias `desmontagem` (`#labelsView`) -> `components/desmontagem.js` (`desmontagem`) -> `/api/disassemblies`, `/api/labels`.
- **Blocagem:** `blocagem` (`#blocagemView`) -> `components/blocagem.js` (`blocagem`) -> `/api/blocagem`.
- **Fluxo & Extrato Financeiro:** `fluxo` (`#fluxoView`) -> `components/fluxo.js` (`fluxo`) -> `/api/fluxo`; `extratoFinanceiro` (`#extratoFinanceiroView`) -> `components/extrato.js` (`window.extrato`) -> `/api/extrato`.
- **Parceiros B2B:** `clientes` (`#clientesView` / `#b2bView`) -> `components/clientes.js` (`clientesModule`) + `components/b2b.js` (`b2b`) -> `/api/clients`, `/api/assemblies`.
- **Black List / Gerentes:** `blacklist` (`#blacklistView`) -> `components/blacklist.js` (`blacklist`, `window._activeManagers`) -> `/api/blacklist`.
- **Calendario / Saques:** `calendario` (`#calendarioView`) -> `components/calendario.js` (`calendario`) -> `/api/calendario`.
- **Utilitarios & Master:** `components/calculator.js` (`calculator`, modal `#calculatorModal`); `users` (`#usersView`) -> `components/userManagement.js` (`userManagement`); `logs` (`#logsView`) -> `components/auditLogs.js` (`auditLogs`).

## 5. Helpers Globais & Regras de DOM (`js/app.js` e `js/utils.js`)
- **`app` (`js/app.js`):** `app.apiRequest(url, options)` (Bearer JWT automatico, logout em `401`, invalida cache em mutacoes, JSON seguro), `app.cachedApiRequest(url, ttlMs)` (TTL 2 min), `app.invalidateCacheFor(prefix)`, `app.clearApiCache()`, `app.switchTab(viewName, options)` (`history.pushState`), `app.showLoading(msg)`/`app.hideLoading()`, `app.escapeHtml(text)`. Monitores ativos: sessao (1h), inatividade (2h + 30s) e alerta de blocagem (2h).
- **`utils` (`js/app.js` + `js/utils.js`):** `utils.NOTE_TYPES_CONFIG`, `utils.getLabelValue(type)`, `utils.formatCurrency(val)`, `utils.formatNumberBr(num)`, `utils.parseAmountValue(str)`, `utils.formatDate(str)` e `utils.formatDateTime(str)` (forcam `T00:00:00` local em `YYYY-MM-DD`), `utils.escapeHtml(text)`, `utils.showToast(msg, type)`, `utils.closeModal(id)`, `utils.copyToClipboard(text)`, `utils.debounce(fn, delay)`/`debouncedCall`, `utils.drawEventName(...)`, `utils.renderManagerSelector(containerId, selectedIds, onChange, customManagers)`, `utils.generateUUID()`.
- **Comportamentos Globais (`app.js`):**
  - `window.alert` customizado em modal (`window.confirm` permanece nativo sincrono).
  - Uppercase automatico em `input[type=text|search]` e `textarea` (excecoes: `#username`, `#newUsername`, `#calendarioModalBankRequestText`).
  - Cooldown global anti-duplo-clique em captura (`1500ms` padrao, `500ms` `.btn-secondary`/`.btn-info`, `400ms` nav/filtros; use `.no-cooldown` para isentar).
  - `Enter` em `input[list]` autopreenche a 1a opcao do `<datalist>`; `.sidebar` recolhivel (`70px` -> `250px`) expande apos 10s de hover continuo.

## 6. Padrao de UX & Paleta Oficial (`styles/main.css`)
- **Escala & Tema Dark ("Tons de Black"):** fonte `Inter` (400..700), `body { zoom: 90%; }`, background fixo `/assets/bg.png`, logos brancas via `filter: brightness(0) invert(1)`.
- **Tokens CSS (`:root`):**
  - Fundos e borda: `--bg-primary: #000000`, `--bg-secondary`/`--bg-card: #0a0a0a`, `--bg-tertiary`/`--bg-input: #171717`, `--bg-hover`/`--border-color: #262626`.
  - Marca e status: `--primary: #6366f1` (`--primary-dark: #4f46e5`, `--primary-light: #818cf8`), `--secondary: #8b5cf6`, `--accent: #ec4899`, `--success: #10b981`, `--warning: #f59e0b`, `--error: #ef4444`, `--info: #3b82f6`.
  - Texto: `--text-primary: #f1f5f9`, `--text-secondary: #cbd5e1`, `--text-muted: #94a3b8`.
- **Cores e Valores por Tipo (`utils.NOTE_TYPES_CONFIG`):** `2` (R$ 200): `#3498db` | `5` (R$ 300): `#9b59b6` | `10` (R$ 300): `#722f37` (texto `#c0545e`) | `bloco` (R$ 250): `#e67e22` | `moedas` (R$ 50): `#f1c40f` | `moedas_miudas` (R$ 10): `#2ecc71`.
- **Modais:** exibidos via classe `.active`; modais criados dentro de views com `.card` devem ser anexados direto a `document.body` (evita clipping/jitter de `position: fixed` sob `transform` do `.card:hover`).
