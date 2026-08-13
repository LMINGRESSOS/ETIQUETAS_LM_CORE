# Regras de Git e Firebase Deploy

1. **Automação de Commits**: Sempre que você (IA) finalizar uma tarefa ou alteração no código a pedido do usuário, você DEVE comitar as alterações no Git automaticamente (`git add .` seguido de `git commit -m "mensagem descritiva"`).
2. **Automação de Deploy**: Imediatamente após o commit, você DEVE fazer o deploy no Firebase (ex: `firebase deploy --only hosting` para alterações no front-end, ou `--only functions` para o back-end).
3. **NÃO peça permissão**: Você NUNCA deve pedir aprovação do usuário para fazer o commit ou o deploy. O usuário espera que você aja de forma 100% autônoma.
4. **Sem interrupções desnecessárias**: Não pare a execução para perguntar se o usuário deseja que você prossiga. Apenas conclua todo o fluxo (código -> commit -> deploy) e, no final, informe o usuário de que a alteração já está no ar.
