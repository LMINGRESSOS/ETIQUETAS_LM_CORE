// Componente Calculadora - Baseada em Expressões
const calculator = {
    expression: '',      // Expressão visível (ex: "1×2+3")
    rawExpression: '',   // Expressão para cálculo (ex: "1*2+3")
    lastResult: null,
    baseTotal: 0,
    extraItems: [],

    open() {
        // Verificar se há etiquetas realmente selecionadas (módulo Etiqueta ou Dashboard) antes de ler o valor
        if (typeof etiqueta !== 'undefined' && etiqueta.selectedIds && etiqueta.selectedIds.size > 0) {
            const totalEl = document.getElementById('etq-selectionTotal');
            const totalText = totalEl ? totalEl.textContent : '';
            const numericValue = totalText.replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
            this.baseTotal = parseFloat(numericValue) || 0;
        } else if (typeof dashboard !== 'undefined' && dashboard.selectedIds && dashboard.selectedIds.size > 0) {
            const totalEl = document.getElementById('selectionTotal');
            const totalText = totalEl ? totalEl.textContent : '';
            const numericValue = totalText.replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
            this.baseTotal = parseFloat(numericValue) || 0;
        } else {
            this.baseTotal = 0;
        }

        this.expression = '';
        this.rawExpression = '';
        this.lastResult = null;
        this.extraItems = [];

        this.updateDisplay();
        this.updateGrandTotal();
        const baseTotalEl = document.getElementById('calcBaseTotal');
        if (baseTotalEl) baseTotalEl.textContent = dashboard.formatCurrency(this.baseTotal);
        document.getElementById('calculatorModal').classList.add('active');
    },

    close() {
        document.getElementById('calculatorModal').classList.remove('active');
    },

    input(char) {
        if (this.lastResult !== null) {
            // Se acabou de ver resultado e digita número, começa nova expressão
            this.expression = '';
            this.rawExpression = '';
            this.lastResult = null;
        }
        this.expression += char;
        this.rawExpression += char;
        this.updateDisplay();
    },

    operate(op) {
        const displayOp = op === '*' ? '×' : op === '/' ? '÷' : op;

        if (this.lastResult !== null) {
            // Continuar operação a partir do resultado
            this.expression = this.formatNumber(this.lastResult) + displayOp;
            this.rawExpression = String(this.lastResult) + op;
            this.lastResult = null;
        } else {
            // Evitar operadores duplicados
            const lastChar = this.rawExpression.slice(-1);
            if (['+', '-', '*', '/'].includes(lastChar)) {
                this.expression = this.expression.slice(0, -1) + displayOp;
                this.rawExpression = this.rawExpression.slice(0, -1) + op;
            } else if (this.rawExpression.length > 0) {
                this.expression += displayOp;
                this.rawExpression += op;
            }
        }
        this.updateDisplay();
    },

    decimal() {
        // Pegar o último número na expressão
        const parts = this.rawExpression.split(/[\+\-\*\/]/);
        const lastNumber = parts[parts.length - 1];
        if (lastNumber && lastNumber.includes('.')) return; // Já tem decimal

        if (this.lastResult !== null) {
            this.expression = '0,';
            this.rawExpression = '0.';
            this.lastResult = null;
        } else {
            if (!lastNumber || lastNumber === '') {
                this.expression += '0,';
                this.rawExpression += '0.';
            } else {
                this.expression += ',';
                this.rawExpression += '.';
            }
        }
        this.updateDisplay();
    },

    equals() {
        if (!this.rawExpression) return;

        try {
            const result = this.safeEval(this.rawExpression);
            if (result === null || !isFinite(result)) return;

            document.getElementById('calcHistory').textContent = this.expression + ' =';
            this.lastResult = result;
            this.expression = '';
            this.rawExpression = '';
            this.updateDisplay();
        } catch (e) {
            console.error('Erro ao calcular:', e);
        }
    },

    // Parser seguro que respeita ordem de operações (× / antes de + -)
    safeEval(expr) {
        // Tokenizar: números e operadores
        const tokens = [];
        let num = '';
        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];
            if (c === '+' || c === '-' || c === '*' || c === '/') {
                if (num === '' && c === '-') {
                    num += c; // Número negativo
                    continue;
                }
                if (num !== '') tokens.push(parseFloat(num));
                tokens.push(c);
                num = '';
            } else {
                num += c;
            }
        }
        if (num !== '') tokens.push(parseFloat(num));

        // Fase 1: resolver × e ÷
        let i = 0;
        while (i < tokens.length) {
            if (tokens[i] === '*' || tokens[i] === '/') {
                const a = tokens[i - 1];
                const b = tokens[i + 1];
                const result = tokens[i] === '*' ? a * b : (b !== 0 ? a / b : 0);
                tokens.splice(i - 1, 3, result);
                i--;
            }
            i++;
        }

        // Fase 2: resolver + e -
        let result = tokens[0];
        for (let j = 1; j < tokens.length; j += 2) {
            const op = tokens[j];
            const b = tokens[j + 1];
            if (op === '+') result += b;
            else if (op === '-') result -= b;
        }

        return result;
    },

    formatNumber(num) {
        if (Number.isInteger(num)) return String(num);
        return String(Math.round(num * 100) / 100).replace('.', ',');
    },

    clear() {
        this.expression = '';
        this.rawExpression = '';
        this.lastResult = null;
        document.getElementById('calcHistory').textContent = '';
        this.updateDisplay();
    },

    backspace() {
        if (this.lastResult !== null) {
            this.clear();
            return;
        }
        if (this.expression.length > 0) {
            this.expression = this.expression.slice(0, -1);
            this.rawExpression = this.rawExpression.slice(0, -1);
            this.updateDisplay();
        }
    },

    percent() {
        if (this.lastResult !== null) {
            this.lastResult = this.lastResult / 100;
            this.updateDisplay();
        }
    },

    addToTotal() {
        let value;
        if (this.lastResult !== null) {
            value = this.lastResult;
        } else if (this.rawExpression) {
            value = this.safeEval(this.rawExpression);
        }
        if (!value || value === 0) return;

        this.extraItems.push(value);
        this.updateGrandTotal();
        this.clear();
    },

    undoExtra() {
        if (this.extraItems.length === 0) return;
        this.extraItems.pop();
        this.updateGrandTotal();
    },

    getGrandTotal() {
        const extraSum = this.extraItems.reduce((a, b) => a + b, 0);
        return this.baseTotal + extraSum;
    },

    updateGrandTotal() {
        const grandTotal = this.getGrandTotal();
        const el = document.getElementById('calcGrandTotal');
        if (el) el.textContent = dashboard.formatCurrency(grandTotal);

        const extrasEl = document.getElementById('calcExtras');
        if (extrasEl) {
            if (this.extraItems.length > 0) {
                const extrasText = this.extraItems.map(v => dashboard.formatCurrency(v)).join(' + ');
                extrasEl.textContent = `Adicionados: ${extrasText}`;
                extrasEl.classList.remove('hidden');
            } else {
                extrasEl.classList.add('hidden');
            }
        }
    },

    updateDisplay() {
        const display = document.getElementById('calcDisplay');
        if (this.lastResult !== null) {
            display.textContent = this.formatNumber(this.lastResult);
        } else if (this.expression) {
            display.textContent = this.expression;
        } else {
            display.textContent = '0';
        }
    },

    copyToTrello() {
        const lines = [];
        const username = app.user ? app.user.username : '';
        lines.push('📦 Resumo de Etiquetas');
        if (username) lines.push(`👤 Usuário: ${username}`);

        const activeModule = (typeof etiqueta !== 'undefined' && etiqueta.selectedIds && etiqueta.selectedIds.size > 0)
            ? etiqueta
            : dashboard;
        const selectedLabels = (activeModule && Array.isArray(activeModule.labels))
            ? activeModule.labels.filter(l => activeModule.selectedIds.has(l.id))
            : [];

        // Coletar nomes de eventos únicos
        const eventNames = [...new Set(selectedLabels.map(l => l.event_name).filter(Boolean))];
        if (eventNames.length > 0) {
            lines.push(`📌 Evento: ${eventNames.join(', ')}`);
        }

        lines.push('─────────────────────');

        let totalEtiquetas = 0;

        if (selectedLabels.length > 0) {
            const groups = {};
            selectedLabels.forEach(label => {
                const type = label.note_type;
                if (!groups[type]) groups[type] = [];
                groups[type].push(label);
            });

            lines.push('');
            for (const type in groups) {
                const labels = groups[type];
                const ids = labels.map(l => `#${l.id}`).join(' ');
                const groupValue = labels.reduce((sum, l) => sum + dashboard.getLabelValue(l.note_type), 0);
                totalEtiquetas += groupValue;
                lines.push(`Tipo ${type} (${labels.length}): ${ids} - ${dashboard.formatCurrency(groupValue)}`);
            }
        }

        if (this.extraItems.length > 0) {
            lines.push('');
            lines.push('🖩 Extras:');
            this.extraItems.forEach(v => {
                lines.push(`  + ${dashboard.formatCurrency(v)}`);
            });
        }

        lines.push('');
        lines.push('─────────────────────');
        const grandTotal = this.getGrandTotal();
        lines.push(`💰 TOTAL: ${dashboard.formatCurrency(grandTotal)}`);

        const text = lines.join('\n');

        navigator.clipboard.writeText(text).then(() => {
            const feedback = document.getElementById('calcCopyFeedback');
            feedback.classList.remove('hidden');
            setTimeout(() => feedback.classList.add('hidden'), 2500);
        }).catch(err => {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            const feedback = document.getElementById('calcCopyFeedback');
            feedback.classList.remove('hidden');
            setTimeout(() => feedback.classList.add('hidden'), 2500);
        });
    }
};

// Suporte a teclado
document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('calculatorModal');
    if (!modal || !modal.classList.contains('active')) return;

    if (e.key >= '0' && e.key <= '9') calculator.input(e.key);
    else if (e.key === ',' || e.key === '.') calculator.decimal();
    else if (e.key === '+') calculator.operate('+');
    else if (e.key === '-') calculator.operate('-');
    else if (e.key === '*') calculator.operate('*');
    else if (e.key === '/') { e.preventDefault(); calculator.operate('/'); }
    else if (e.key === 'Enter' || e.key === '=') calculator.equals();
    else if (e.key === 'Backspace') calculator.backspace();
    else if (e.key === 'Escape') calculator.close();
    else if (e.key === 'c' || e.key === 'C') calculator.clear();
});
