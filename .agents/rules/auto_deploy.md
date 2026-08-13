---
name: auto_deploy_and_commit
description: Regra que exige atualização automática do Git e do Firebase após qualquer alteração
trigger: always_on
---

# Auto Commit e Deploy

Sempre que você (o agente) concluir uma implementação de código, correção de bug ou melhoria no projeto, você deve OBRIGATORIAMENTE realizar os seguintes passos automaticamente, sem pedir aprovação prévia:

1. **Atualizar o Git:**
   - Faça o commit das alterações (`git commit -am "Descrição sucinta"`).
   - Faça o push para o repositório (`git push`).
2. **Atualizar o Firebase (Deploy):**
   - Execute o deploy correspondente no Firebase (`firebase deploy --only hosting` para frontend ou `firebase deploy --only functions` para backend).

Não pergunte se deve fazer o push ou o deploy. Apenas utilize a ferramenta `run_command` para executar esses passos assim que finalizar a codificação da tarefa, e então avise o usuário que o código já está no ar.
