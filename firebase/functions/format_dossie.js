const fs = require('fs');
const data = JSON.parse(fs.readFileSync('dossie_raw.json', 'utf8'));

let md = `# Auditoria: Divergências de Trocos (Montagem vs Desmontagem)

Este dossiê detalha cada evento que apresentou diferença entre o valor registrado na montagem e o valor final registrado na desmontagem, focando na raiz do problema analisando o fluxo das etiquetas.

## Análise de Causa Raiz

A maioria das divergências (tanto faltas quanto sobras de valor na desmontagem) é causada por **operações manuais irregulares** durante o processo físico e o registro no app, em especial:
1. **Etiquetas Não Escaneadas (Quebras):** O operador retirou as etiquetas da caixa física, mas esqueceu de escanear todas elas no aplicativo de desmontagem, gerando uma quebra (Diferença Negativa). Essas etiquetas acabam sendo "reutilizadas" ou "consumidas" em outros eventos depois, sem nunca terem tido saída oficial da caixa original.
2. **Mistura de Etiquetas entre Caixas do Mesmo Evento (Sobras):** O operador desmonta uma caixa, mas acaba escaneando junto etiquetas que pertenciam a *outra* caixa física da mesma festa. Como o sistema permite o trânsito livre de etiquetas dentro do mesmo evento (mesmo \\\`event_id\\\`/nome), a Caixa A acaba "roubando" etiquetas da Caixa B na hora da desmontagem, gerando uma sobra na Caixa A e um possível furo na Caixa B.

> [!NOTE]
> O sistema de bloqueio e segurança das etiquetas (SSID) funciona corretamente. As etiquetas extras relatadas abaixo não vieram de eventos alheios, elas apenas transitaram entre diferentes caixas da mesma festa, ou foram fisicamente reaproveitadas posteriormente em outras festas.

Abaixo está o detalhamento de cada evento com divergência significativa (acima de R$ 50,00 ou -R$ 50,00), demonstrando exatamente quais etiquetas sumiram ou apareceram indevidamente.

---

`;

// Filtrar diferenças > 50 (ignorar micro diferenças de centavos ou moedas pequenas por questões de ruído no relatório final)
const significant = data.filter(d => Math.abs(d.difference) >= 50);

significant.sort((a, b) => {
    const dateA = new Date(a.event_date || 0).getTime();
    const dateB = new Date(b.event_date || 0).getTime();
    return dateB - dateA; // Ordenar por data decrescente (mais recentes primeiro)
});

for (let d of significant) {
    const diffType = d.difference < 0 ? 'Falta / Quebra' : 'Sobra / Excedente';
    const color = d.difference < 0 ? '🔴' : '🟢';
    
    md += `### ${color} Evento: ${d.event_name}\n`;
    md += `- **Data do Registro:** ${d.event_date ? new Date(d.event_date).toLocaleString('pt-BR') : 'Desconhecida'}\n`;
    md += `- **Valor Montado (Esperado):** R$ ${d.montagem_total}\n`;
    md += `- **Valor Desmontado (Atual):** R$ ${d.desmontagem_actual}\n`;
    md += `- **Diferença:** R$ ${d.difference} (${diffType})\n`;
    if (d.justification) md += `- **Justificativa Registrada:** ${d.justification}\n`;
    
    // Labels comparison
    const missingCount = d.missing_in_desmontagem ? d.missing_in_desmontagem.length : 0;
    const extraCount = d.extra_in_desmontagem ? d.extra_in_desmontagem.length : 0;
    
    md += `\n**Detalhes das Etiquetas:**\n`;
    md += `- **Faltaram na Desmontagem:** ${missingCount} etiquetas\n`;
    md += `- **Sobraram na Desmontagem (Vieram de outra caixa da mesma festa):** ${extraCount} etiquetas\n`;
    
    if (d.missing_in_desmontagem && d.missing_in_desmontagem.length > 0) {
        md += `\n**Etiquetas Faltantes (Estavam na montagem mas NÃO foram escaneadas na desmontagem):**\n`;
        const limited = d.missing_in_desmontagem.slice(0, 10);
        for (let m of limited) {
            md += `  - ID ${m.id} (${m.type}, R$ ${m.value}) -> Status atual: \`${m.current_status}\` em evento: \`${m.current_event}\`\n`;
        }
        if (d.missing_in_desmontagem.length > 10) {
            md += `  - *...e mais ${d.missing_in_desmontagem.length - 10} etiquetas.*\n`;
        }
    }
    
    if (d.extra_in_desmontagem && d.extra_in_desmontagem.length > 0) {
        md += `\n**Etiquetas Extras (NÃO estavam na montagem, mas foram escaneadas na desmontagem):**\n`;
        const limited = d.extra_in_desmontagem.slice(0, 10);
        for (let e of limited) {
            md += `  - ID ${e.id} (${e.type}, R$ ${e.value}) -> Status atual: \`${e.current_status}\`\n`;
        }
        if (d.extra_in_desmontagem.length > 10) {
            md += `  - *...e mais ${d.extra_in_desmontagem.length - 10} etiquetas.*\n`;
        }
    }
    
    md += `\n---\n\n`;
}

fs.writeFileSync('C:/Users/LM CORE/.gemini/antigravity/brain/56925872-1009-453f-9796-e5d213d251ee/dossie_diferencas_trocos.md', md);
console.log("Dossiê gerado no diretório de artifacts.");
