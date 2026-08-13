---
name: always_deploy
description: "Regra para sempre realizar o commit e deploy no Firebase após qualquer alteração no sistema."
trigger: always_on
---

# Regra: Sempre Atualizar Git e Firebase

Sempre que você fizer **qualquer alteração** no código-fonte deste projeto (seja no frontend ou no backend), você **deve, obrigatoriamente**, realizar os seguintes passos ao final da sua execução:

1. Fazer o commit das alterações no Git.
2. Fazer o deploy das alterações no Firebase (rodar `firebase deploy --only hosting` para alterações de frontend ou `firebase deploy --only functions` para backend).

**Nunca diga ao usuário que a tarefa foi concluída antes de o deploy ser finalizado com sucesso no Firebase.**
