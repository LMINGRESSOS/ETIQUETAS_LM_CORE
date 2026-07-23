const fs = require('fs');
let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
let c = fs.readFileSync(p, 'utf8');

const newRenderTypeSummary = `    _renderTypeSummary(items, assemblyId, activeTypeFilter) {
        const typeMap = {};
        items.forEach(item => {
            const t = String(item.noteType);
            const lowerT = t.toLowerCase();
            if (!typeMap[lowerT]) typeMap[lowerT] = { count: 0, total: 0, label: t, color: this._getColorForType(lowerT) };
            typeMap[lowerT].count++;
            typeMap[lowerT].total += item.valor;
        });

        let html = '';
        Object.keys(typeMap).forEach(key => {
            const data = typeMap[key];
            if (data.count > 0) {
                const isActive = activeTypeFilter === key;
                const bgColor = isActive ? 'var(--primary)' : 'var(--bg-card)';
                const textColor = isActive ? '#fff' : 'var(--text-primary)';
                const borderColor = isActive ? 'var(--primary)' : 'var(--border-color)';
                const spanBg = isActive ? 'rgba(255,255,255,0.2)' : \`\${data.color}22\`;
                const spanText = isActive ? '#fff' : data.color;
                
                html += \`<div onclick="event.stopPropagation(); desmontagem.filterByType('\${assemblyId}', '\${key}')" style="cursor:pointer; transition: all 0.15s ease; display:inline-flex; align-items:center; gap:0.4rem; margin-right:1rem; margin-top:0.3rem; background: \${bgColor}; color: \${textColor}; padding: 0.3rem 0.7rem; border-radius:6px; border: 1px solid \${borderColor}; border-left:3px solid \${isActive ? '#fff' : data.color}; font-size:0.85rem;">
                    <strong>\${data.label}</strong>
                    <span style="background:\${spanBg}; color:\${spanText}; padding:0.1rem 0.4rem; border-radius:4px; font-weight:700;">\${data.count}</span>
                    <span style="color:\${isActive ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)'};">&bull;</span>
                    <span style="color:\${isActive ? '#fff' : 'var(--success-color)'}; font-weight:600;">\${dashboard.formatCurrency(data.total)}</span>
                </div>\`;
            }
        });

        return html;
    },

    _getColorForType(type) {
        if (type.includes('2')) return '#3498db';
        if (type.includes('5')) return '#9b59b6';
        if (type.includes('10')) return '#722f37';
        if (type.includes('bloco')) return '#e67e22';
        if (type.includes('moeda')) return '#f1c40f';
        return '#95a5a6'; // default
    },`;

c = c.replace(/_renderTypeSummary\(items, assemblyId, activeTypeFilter\) \{[\s\S]*?return html;\s*\}/, newRenderTypeSummary);

fs.writeFileSync(p, c);
console.log('Fixed _renderTypeSummary to be dynamic.');
