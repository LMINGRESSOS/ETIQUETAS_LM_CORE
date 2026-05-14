---
description: Rebuild the etiqueta-lm-core.exe after code changes
---

# Build do Executável

Sempre que fizer alterações no código e precisar atualizar o `.exe`:

// turbo-all

1. Executar o build que sobrescreve o exe existente:
```
cmd /c "npx pkg . --output etiqueta-lm-core.exe"
```
O comando deve ser executado no diretório `C:\Users\LM CORE\.gemini\antigravity\scratch\etiqueta-core`.

2. O arquivo `etiqueta-lm-core.exe` será atualizado no mesmo local. Não criar versões separadas (v2, v3, etc.).
