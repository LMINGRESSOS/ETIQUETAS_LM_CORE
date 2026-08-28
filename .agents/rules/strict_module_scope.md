---
name: strict_module_scope
description: "Regra para alterar estritamente apenas o módulo solicitado."
trigger: always_on
---

# Regra: Escopo Estrito de Módulo

Sempre que o usuário solicitar uma alteração, você deve **restringir suas modificações estritamente ao módulo ou escopo solicitado**. 

1. Não faça refatorações globais desnecessárias.
2. Não altere arquivos ou lógicas de outros módulos que não foram explicitamente mencionados ou que não estejam diretamente relacionados à tarefa solicitada.
3. Mantenha o foco absoluto no problema relatado.
