---
name: workflow_and_standards
description: Regras oficiais de linguagem (JavaScript), UX/cores padrao, escopo restrito e deploy online via Git -> AWS.
trigger: always_on
---

# Padroes Obrigatorios — ETIQUETAS_LM_CORE

1. **Linguagem Exclusiva (100% JavaScript)**:
   - Trabalhe exclusivamente em JavaScript (Node.js CommonJS no backend e Vanilla JS no frontend). Nunca crie scripts ou modulos em outras linguagens.

2. **Execucao Autonoma e Deploy Online (Git -> AWS)**:
   - Nao crie `implementation_plan.md` nem pause pedindo permissao para comitar/publicar quando a solicitacao for clara.
   - Ao concluir e validar (`node --check`) qualquer alteracao de codigo:
     1. Atualize o parametro `?v=YYYYMMDD_HHMM` em `firebase/public/index.html` para qualquer `.js` ou `.css` modificado no frontend.
     2. Faca commit padronizado (`feat(...)`, `fix(...)`, `style(...)`) e `git push origin main`.
     3. Como o dominio de producao (`https://etiqueta-lm-core.web.app`, projeto `etiqueta-lm-core`) roda no Firebase Hosting + Cloud Functions sem GitHub Actions configurado neste repositorio, execute tambem a partir de `firebase/`:
        - `firebase deploy --only hosting --project etiqueta-lm-core --non-interactive` quando alterar arquivos em `firebase/public/`;
        - `firebase deploy --only functions --project etiqueta-lm-core --non-interactive` quando alterar arquivos em `firebase/functions/` (garantindo `npm install` previo em `firebase/functions/` se `node_modules` nao existir).

3. **Fidelidade Total ao UX/UI e Escopo Cirurgico**:
   - Mantenha rigorosamente o tema Dark/Black, variaveis CSS de `firebase/public/styles/main.css` e comportamentos globais de `app.js` / `utils.js`.
   - Altere estritamente os arquivos do modulo solicitado (zero refatoracao global nao solicitada e zero arquivos temporarios `fix_*`/`patch_*` no repositorio).
