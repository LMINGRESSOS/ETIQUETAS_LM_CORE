const fs = require('fs');
let c = fs.readFileSync('js/components/desmontagem.js', 'utf8');

const regexToReplace = /applyPresetFilter\(\) \{[\s\S]*?\/\/ Buscar montagens também para mostrar/g;

const replacement = `applyPresetFilter() {
        const preset = document.getElementById('desmontagemFilterPreset').value;
        const startDateEl = document.getElementById('desmontagemFilterStartDate');
        const endDateEl = document.getElementById('desmontagemFilterEndDate');
        
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        
        if (preset === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
        } else if (preset === 'hoje') {
            const dateStr = \`\${year}-\${month}-\${String(today.getDate()).padStart(2, '0')}\`;
            startDateEl.value = dateStr;
            endDateEl.value = dateStr;
        } else if (preset === 'mes') {
            startDateEl.value = \`\${year}-\${month}-01\`;
            const lastDay = new Date(year, today.getMonth() + 1, 0).getDate();
            endDateEl.value = \`\${year}-\${month}-\${String(lastDay).padStart(2, '0')}\`;
        } else if (preset === 'semana_passada') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay - 7);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = \`\${firstDayOfWeek.getFullYear()}-\${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-\${String(firstDayOfWeek.getDate()).padStart(2, '0')}\`;
            endDateEl.value = \`\${lastDayOfWeek.getFullYear()}-\${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-\${String(lastDayOfWeek.getDate()).padStart(2, '0')}\`;
        } else if (preset === 'semana') {
            // Semana atual (Segunda a Domingo)
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = \`\${firstDayOfWeek.getFullYear()}-\${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-\${String(firstDayOfWeek.getDate()).padStart(2, '0')}\`;
            endDateEl.value = \`\${lastDayOfWeek.getFullYear()}-\${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-\${String(lastDayOfWeek.getDate()).padStart(2, '0')}\`;
        }
        
        this.loadHistory();
    },

    async loadHistory() {
        try {
            // Auto-close partials mais antigas que 14 dias
            try {
                const autoCloseRes = await app.apiRequest('/api/disassemblies/auto-close-partials', { method: 'POST' });
                if (autoCloseRes.ok) {
                    const autoCloseData = await autoCloseRes.json();
                    if (autoCloseData.closedCount > 0) {
                        if (typeof app.showToast === 'function') {
                            app.showToast(\`\${autoCloseData.closedCount} desmontagem(ns) parcial(is) antiga(s) foi/foram concluída(s) automaticamente.\`, 'info');
                        }
                    }
                }
            } catch (e) {
                console.error('Erro ao auto-fechar parciais:', e);
            }

            let url = '/api/disassemblies?';
            const params = new URLSearchParams();
            
            const startDate = document.getElementById('desmontagemFilterStartDate');
            const endDate = document.getElementById('desmontagemFilterEndDate');
            
            const dateTypeEl = document.getElementById('desmontagemFilterDateType');
            const dateType = dateTypeEl ? dateTypeEl.value : 'montagem';
            
            if (startDate && startDate.value) params.append('start_date', startDate.value);
            if (endDate && endDate.value) params.append('end_date', endDate.value);
            params.append('date_type', dateType);

            const response = await app.apiRequest(url + params.toString());
            let disassemblies = [];
            if (response.ok) {
                disassemblies = await response.json();
            }

            // Buscar montagens também para mostrar`;

c = c.replace(regexToReplace, replacement);

fs.writeFileSync('js/components/desmontagem.js', c);
console.log('Fixed loadHistory and applyPresetFilter');
