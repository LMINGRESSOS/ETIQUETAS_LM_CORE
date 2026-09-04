---
name: module_scope_restriction
description: Regra rigorosa para alterar estritamente apenas o módulo ou escopo solicitado.
trigger: always_on
---

# Escopo Restrito

A partir de agora, o agente deve **focar estritamente e exclusivamente** na alteração dos arquivos pertinentes ao módulo que foi explicitamente solicitado pelo usuário.

**Regras:**
1. **Zero refatoração global não solicitada:** Não tente reescrever lógicas de outros componentes apenas porque encontrou uma oportunidade.
2. **Isolamento de features:** Se o usuário pediu para consertar o Calendário, não toque no módulo de Etiquetas a menos que seja um requisito funcional inquebrável para a tarefa do Calendário.
3. **Respeito ao código existente:** Mantenha os comentários, formatações e convenções dos arquivos que não fazem parte do foco principal da tarefa atual.
