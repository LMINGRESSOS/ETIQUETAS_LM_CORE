window.extrato = {
    data: [],
    fluxoData: [],
    initialized: false,
    currentMonth: '', // YYYY-MM

    async init() {
        if (!this.initialized) {
            this.initialized = true;
            const today = new Date();
            const year = today.getFullYear();
            const month = String(today.getMonth() + 1).padStart(2, '0');
            this.currentMonth = `${year}-${month}`;
            const monthEl = document.getElementById('extratoFilterMonth');
            if (monthEl) monthEl.value = this.currentMonth;
        }
        await this.load();
    },

    async load() {
        const monthVal = document.getElementById('extratoFilterMonth').value;
        if (!monthVal) return;
        
        const [year, month] = monthVal.split('-');
        
        const startDate = `${year}-${month}-01`;
        const endDate = `${year}-${month}-${new Date(year, month, 0).getDate()}`;
        
        try {
            // Load Fluxo
            const fluxoRes = await app.apiRequest(`/api/fluxo?start_date=${startDate}&end_date=${endDate}`);
            if (fluxoRes.ok) {
                this.fluxoData = await fluxoRes.json();
            }

            // Load Extrato
            const extratoRes = await app.apiRequest(`/api/extrato?start_date=${startDate}&end_date=${endDate}`);
            if (extratoRes.ok) {
                this.data = await extratoRes.json();
            }

            this.render();
        } catch (e) {
            console.error('Erro ao carregar dados do extrato', e);
        }
    },

    render() {
        // Calculate Fluxo metrics (total montado, total desmontado, diferenca)
        let saldoFluxo = 0;
        let enviadoFluxo = 0;
        let retornoFluxo = 0;
        
        this.fluxoData.forEach(item => {
            const isAguardando = !item.is_finalized && (parseFloat(item.total_montado) || 0) > 0;
            if (!isAguardando) {
                saldoFluxo += (parseFloat(item.diferenca) || 0);
            }
            enviadoFluxo += (parseFloat(item.total_montado) || 0);
            retornoFluxo += (parseFloat(item.total_desmontado) || 0);
        });

        // Calculate Extrato metrics
        let totalEntradas = 0;
        let totalSaidas = 0;

        this.data.forEach(item => {
            const val = parseFloat(item.amount) || 0;
            if (item.type === 'entrada') {
                totalEntradas += val;
            } else {
                totalSaidas += val;
            }
        });

        const saldoFinal = saldoFluxo + totalEntradas - totalSaidas;

        // Update DOM
        document.getElementById('extratoSaldoFluxo').textContent = `R$ ${saldoFluxo.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        document.getElementById('extratoTotalEntradas').textContent = `R$ ${totalEntradas.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        document.getElementById('extratoTotalSaidas').textContent = `R$ ${totalSaidas.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        
        const saldoFinalEl = document.getElementById('extratoSaldoFinal');
        saldoFinalEl.textContent = `R$ ${saldoFinal.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        
        const cardSaldo = document.getElementById('extratoCardSaldoFinal');
        if (saldoFinal > 0) {
            cardSaldo.style.backgroundColor = 'var(--success-color)';
        } else if (saldoFinal < 0) {
            cardSaldo.style.backgroundColor = 'var(--error-color)';
        } else {
            cardSaldo.style.backgroundColor = 'var(--bg-tertiary)';
            cardSaldo.style.color = 'var(--text-primary)';
        }

        const tbody = document.getElementById('extratoTableBody');
        tbody.innerHTML = '';

        // Add the summary row for the month (Fluxo Financeiro)
        const monthVal = document.getElementById('extratoFilterMonth').value || this.currentMonth;
        const [year, month] = monthVal.split('-');
        const monthNames = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
        const monthName = monthNames[parseInt(month) - 1];

        const trFluxo = document.createElement('tr');
        trFluxo.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
        trFluxo.innerHTML = `
            <td style="text-align: center; font-weight: bold; color: var(--text-muted);">-</td>
            <td style="font-weight: bold; font-size: 0.95rem;">
                MÊS ${monthName} <span style="margin: 0 10px; color: var(--text-muted);">|</span> 
                <span style="color: var(--primary);">ENVIADO: R$ ${enviadoFluxo.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span> <span style="margin: 0 10px; color: var(--text-muted);">|</span> 
                <span style="color: var(--success-color);">RETORNO: R$ ${retornoFluxo.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
            </td>
            <td style="text-align: center; font-weight: bold; color: var(--text-muted);">FLUXO</td>
            <td style="text-align: right; font-weight: bold; color: ${saldoFluxo >= 0 ? 'var(--success-color)' : 'var(--error-color)'};">${saldoFluxo >= 0 ? '+' : ''}R$ ${saldoFluxo.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
            <td style="text-align: center;">-</td>
        `;
        tbody.appendChild(trFluxo);

        if (this.data.length === 0) {
            const trEmpty = document.createElement('tr');
            trEmpty.innerHTML = '<td colspan="5" class="text-center text-muted">Nenhum lançamento encontrado neste mês.</td>';
            tbody.appendChild(trEmpty);
            return;
        }

        this.data.forEach(item => {
            const tr = document.createElement('tr');
            
            const isEntrada = item.type === 'entrada';
            const typeColor = isEntrada ? 'var(--success-color)' : 'var(--error-color)';
            const typeLabel = isEntrada ? 'Entrada 🔼' : 'Saída 🔽';
            
            const dateStr = item.date ? item.date.split('-').reverse().join('/') : '-';
            const val = parseFloat(item.amount) || 0;
            const valStr = `R$ ${val.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

            tr.innerHTML = `
                <td style="text-align: center;">${app.escapeHtml(dateStr)}</td>
                <td>${app.escapeHtml(item.description || '-')}</td>
                <td style="text-align: center; color: ${typeColor}; font-weight: bold;">${typeLabel}</td>
                <td style="text-align: right; font-weight: bold; color: ${typeColor};">${isEntrada ? '+' : '-'}${valStr}</td>
                <td style="text-align: center;">
                    <button class="btn btn-sm" style="background: var(--error-color); color: white;" onclick="extrato.delete('${item.id}')">Excluir</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    openAddModal() {
        if (document.getElementById('extratoModal')) {
            document.getElementById('extratoModal').remove();
        }
        const modalHtml = `
            <div id="extratoModal" class="modal" style="display: flex; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.5); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 400px; max-width: 90%; background: var(--bg-card); padding: 2rem; border-radius: 12px; position: relative;">
                    <span class="close" onclick="document.getElementById('extratoModal').remove()" style="position: absolute; right: 15px; top: 10px; font-size: 24px; cursor: pointer; color: var(--text-muted);">&times;</span>
                    <h3 style="margin-top: 0; margin-bottom: 1.5rem; color: var(--text-primary);">Novo Lançamento</h3>
                    
                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Tipo</label>
                        <select id="extratoNewType" class="form-control" style="width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary);">
                            <option value="entrada">Entrada (+)</option>
                            <option value="saida">Saída (-)</option>
                        </select>
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Data</label>
                        <input type="date" id="extratoNewDate" class="form-control" style="width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary);">
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Descrição</label>
                        <input type="text" id="extratoNewDesc" class="form-control" placeholder="Ex: Pagamento extra, Compra de material..." style="width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary);">
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Recorrência</label>
                        <select id="extratoNewRecurrence" class="form-control" onchange="document.getElementById('extratoInstallmentsWrapper').style.display = this.value === 'mensal' ? 'block' : 'none'" style="width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary);">
                            <option value="unica">Única</option>
                            <option value="mensal">Mensal (Parcelada/Recorrente)</option>
                        </select>
                    </div>

                    <div class="input-group" id="extratoInstallmentsWrapper" style="margin-bottom: 1rem; display: none;">
                        <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Quantidade de Meses</label>
                        <input type="number" id="extratoNewInstallments" min="2" max="120" value="2" class="form-control" style="width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary);">
                    </div>

                    <div class="input-group" style="margin-bottom: 1.5rem;">
                        <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary);">Valor (R$)</label>
                        <input type="number" id="extratoNewAmount" step="0.01" min="0" class="form-control" placeholder="0.00" style="width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary);">
                    </div>

                    <button class="btn btn-primary" onclick="extrato.save()" style="width: 100%; padding: 1rem; font-size: 1rem; border-radius: 8px;">Salvar Lançamento</button>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        document.getElementById('extratoNewDate').value = todayStr;
    },

    async save() {
        if (this._saving) return;
        const type = document.getElementById('extratoNewType').value;
        const date = document.getElementById('extratoNewDate').value;
        const description = document.getElementById('extratoNewDesc').value;
        const amount = document.getElementById('extratoNewAmount').value;
        const recurrence = document.getElementById('extratoNewRecurrence').value;
        const installments = document.getElementById('extratoNewInstallments').value;

        if (!date || !description || !amount) {
            alert('Preencha todos os campos!');
            return;
        }

        this._saving = true;
        try {
            const res = await app.apiRequest('/api/extrato', {
                method: 'POST',
                body: JSON.stringify({
                    type, date, description, amount: parseFloat(amount), recurrence, installments
                })
            });

            if (res.ok) {
                const modal = document.getElementById('extratoModal');
                if (modal) modal.remove();
                this.load();
            } else {
                alert('Erro ao salvar lançamento');
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao salvar');
        } finally {
            this._saving = false;
        }
    },

    async delete(id) {
        if (!confirm('Deseja realmente excluir este lançamento?')) return;
        try {
            const res = await app.apiRequest(`/api/extrato/${id}`, { method: 'DELETE' });
            if (res.ok) {
                this.load();
            } else {
                alert('Erro ao excluir');
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao excluir');
        }
    }
};

// Initialize when tab is shown
document.addEventListener('DOMContentLoaded', () => {
    // If extrato tab is clicked, initialize
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.getAttribute('data-view') === 'extratoFinanceiro') {
            item.addEventListener('click', () => {
                extrato.init();
            });
        }
    });
});
