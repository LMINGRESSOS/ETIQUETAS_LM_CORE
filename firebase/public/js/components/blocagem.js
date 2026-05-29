// Componente de Blocagem - Controle mensal de blocos por tipo
const blocagem = {
    typeConfig: {
        '2':     { label: 'Tipo 2',    key: 'tipo_2',     color: '#3498db' },
        '5':     { label: 'Tipo 5',    key: 'tipo_5',     color: '#9b59b6' },
        '10':    { label: 'Tipo 10',   key: 'tipo_10',    color: '#722f37' },
        'bloco': { label: 'Bloco',     key: 'tipo_bloco', color: '#e67e22' },
        'moedas':{ label: 'Moedas',    key: 'tipo_moedas',color: '#f1c40f' }
    },

    currentMonth: '',
    previsao: null,

    init() {
        // Definir mês atual
        const now = new Date();
        this.currentMonth = now.toISOString().slice(0, 7); // YYYY-MM
        const monthInput = document.getElementById('blocagemMonth');
        if (monthInput) {
            monthInput.value = this.currentMonth;
        }
    },

    getMonthLabel(monthStr) {
        const [year, month] = monthStr.split('-');
        const months = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        return `${months[parseInt(month) - 1]} ${year}`;
    },

    async load() {
        this.init();
        const monthInput = document.getElementById('blocagemMonth');
        const selectedMonth = monthInput ? monthInput.value : this.currentMonth;
        
        try {
            // Buscar previsão do mês
            const prevResponse = await app.apiRequest(`/api/blocagem/previsao?month=${selectedMonth}`);
            if (prevResponse.ok) {
                this.previsao = await prevResponse.json();
            } else {
                this.previsao = { tipo_2: 0, tipo_5: 0, tipo_10: 0, tipo_bloco: 0 };
            }

            // Buscar etiquetas do sistema (universal, sem filtro por usuário)
            const response = await app.apiRequest('/api/labels?view=blocagem');
            if (!response.ok) {
                console.error('Erro ao carregar dados de blocagem');
                return;
            }

            const labels = await response.json();
            // Filtrar por mês selecionado (sem deletadas)
            const monthLabels = labels.filter(l => {
                if (l.deleted_at) return false;
                if (!l.created_at) return false;
                if (l.created_at < '2026-04-27') return false;
                const labelMonth = l.created_at.slice(0, 7);
                return labelMonth === selectedMonth;
            });

            // Separar: disponíveis (sem status, 'em reutilizacao' ou 'aguardando') vs montadas
            const disponiveisLabels = monthLabels.filter(l => {
                const status = l.status ? l.status.toLowerCase() : '';
                return status === '' || status === 'em reutilizacao' || status === 'aguardando';
            });

            const montadaLabels = monthLabels.filter(l => {
                const status = l.status ? l.status.toLowerCase() : '';
                return status === 'montada';
            });

            this.render(disponiveisLabels, selectedMonth, montadaLabels);
        } catch (error) {
            console.error('Erro ao carregar blocagem:', error);
        }
    },

    render(labels, selectedMonth, montadaLabels = []) {
        const grouped = {};
        let grandTotalSistema = 0;
        let grandTotalMontada = 0;
        let grandTotalPrevisto = 0;

        for (const [type, config] of Object.entries(this.typeConfig)) {
            const items = labels.filter(l => String(l.note_type).toLowerCase() === type);
            const montadaItems = montadaLabels.filter(l => String(l.note_type).toLowerCase() === type);
            
            const qtdSistema = items.length;
            const qtdMontada = montadaItems.length;
            const qtdPrevisto = this.previsao ? (this.previsao[config.key] || 0) : 0;
            const diferenca = (qtdSistema + qtdMontada) - qtdPrevisto;

            grouped[type] = { ...config, qtdSistema, qtdMontada, qtdPrevisto, diferenca };
            grandTotalSistema += qtdSistema;
            grandTotalMontada += qtdMontada;
            grandTotalPrevisto += qtdPrevisto;
        }

        // Renderizar cards de resumo
        const cardsContainer = document.getElementById('blocagemSummaryCards');
        let cardsHtml = '';

        for (const [type, data] of Object.entries(grouped)) {
            const diffColor = data.diferenca < 0 ? 'var(--error-color, #e74c3c)' : 'var(--success-color, #2ecc71)';
            const diffIcon = data.diferenca < 0 ? '🔴' : '✅';
            
            const montadaInfo = data.qtdMontada > 0 ? `<div style="font-size: 0.8rem; color: #e67e22; margin-top: 0.25rem;">📦 Em Montagem: ${data.qtdMontada}</div>` : '';

            cardsHtml += `
                <div style="background: var(--bg-surface); border-radius: 12px; padding: 1.25rem; border-left: 4px solid ${data.color}; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='none'">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                        <span style="font-size: 0.85rem; color: var(--text-muted); font-weight: 600; text-transform: uppercase;">${data.label}</span>
                    </div>
                    <div style="font-size: 2rem; font-weight: 700; color: var(--text-primary); line-height: 1;">${data.qtdSistema + data.qtdMontada}</div>
                    ${montadaInfo}
                    <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;">Previsto: ${data.qtdPrevisto}</div>
                    <div style="font-size: 0.85rem; font-weight: 600; color: ${diffColor}; margin-top: 0.25rem;">${diffIcon} Dif: ${data.diferenca > 0 ? '+' : ''}${data.diferenca}</div>
                </div>
            `;
        }

        // Card total
        const grandTotalFabricado = grandTotalSistema + grandTotalMontada;
        const grandDiferenca = grandTotalFabricado - grandTotalPrevisto;
        
        const grandMontadaInfo = grandTotalMontada > 0 ? `<div style="font-size: 0.8rem; opacity: 0.85; margin-top: 0.25rem;">📦 Em Montagem: ${grandTotalMontada}</div>` : '';

        cardsHtml += `
            <div style="background: linear-gradient(135deg, var(--primary-color), #7c3aed); border-radius: 12px; padding: 1.25rem; color: white; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='none'">
                <div style="font-size: 0.85rem; opacity: 0.85; font-weight: 600; text-transform: uppercase; margin-bottom: 0.5rem;">Total Geral</div>
                <div style="font-size: 2rem; font-weight: 700; line-height: 1;">${grandTotalFabricado}</div>
                ${grandMontadaInfo}
                <div style="font-size: 0.8rem; opacity: 0.85; margin-top: 0.25rem;">Previsto: ${grandTotalPrevisto}</div>
                <div style="font-size: 0.85rem; font-weight: 600; margin-top: 0.25rem;">${grandDiferenca > 0 ? '+' : ''}${grandDiferenca}</div>
            </div>
        `;

        cardsContainer.innerHTML = cardsHtml;

        // Info da previsão
        const infoEl = document.getElementById('blocagemPrevisaoInfo');
        if (infoEl) {
            if (this.previsao && this.previsao.uploaded_at) {
                const date = new Date(this.previsao.uploaded_at);
                infoEl.innerHTML = `<small style="color: var(--text-muted);">Previsão importada em ${date.toLocaleDateString('pt-BR')} por <strong>${this.previsao.uploaded_by || '—'}</strong></small>`;
            } else {
                infoEl.innerHTML = `<small style="color: var(--warning-color);">⚠️ Nenhuma previsão importada para ${this.getMonthLabel(selectedMonth)}</small>`;
            }
        }

        // Renderizar tabela
        const tbody = document.getElementById('blocagemTableBody');
        const tfoot = document.getElementById('blocagemTableFoot');

        let tableHtml = '';
        for (const [type, data] of Object.entries(grouped)) {
            const diffColor = data.diferenca < 0 ? 'color: var(--error-color, #e74c3c)' : 'color: var(--success-color, #2ecc71)';
            const diffIcon = data.diferenca < 0 ? '🔴' : '✅';

            tableHtml += `
                <tr>
                    <td>
                        <span style="display: inline-block; width: 12px; height: 12px; border-radius: 50%; background: ${data.color}; margin-right: 0.5rem; vertical-align: middle;"></span>
                        <strong>${data.label}</strong>
                    </td>
                    <td style="text-align: center; font-size: 1.1rem; font-weight: 700;">${data.qtdSistema}</td>
                    <td style="text-align: center; font-size: 1.1rem; font-weight: 700; color: ${data.qtdMontada > 0 ? '#e67e22' : 'var(--text-muted)'}">${data.qtdMontada}</td>
                    <td style="text-align: center; font-size: 1.1rem; font-weight: 700;">${data.qtdPrevisto}</td>
                    <td style="text-align: center; font-weight: 700; ${diffColor}">${diffIcon} ${data.diferenca > 0 ? '+' : ''}${data.diferenca}</td>
                </tr>
            `;
        }
        tbody.innerHTML = tableHtml;

        const grandDiffColor = grandDiferenca < 0 ? 'color: var(--error-color)' : 'color: var(--success-color)';
        tfoot.innerHTML = `
            <tr style="font-weight: 700; background: var(--bg-secondary); border-top: 2px solid var(--primary-color);">
                <td>Total</td>
                <td style="text-align: center; font-size: 1.1rem;">${grandTotalSistema}</td>
                <td style="text-align: center; font-size: 1.1rem; color: ${grandTotalMontada > 0 ? '#e67e22' : 'var(--text-muted)'}">${grandTotalMontada}</td>
                <td style="text-align: center; font-size: 1.1rem;">${grandTotalPrevisto}</td>
                <td style="text-align: center; font-size: 1.1rem; ${grandDiffColor}">${grandDiferenca > 0 ? '+' : ''}${grandDiferenca}</td>
            </tr>
        `;
    },

    // === Upload de Excel ===
    openUpload() {
        document.getElementById('blocagemExcelInput').click();
    },

    async handleExcelUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const data = await this.readExcel(file);
            if (!data || data.length === 0) {
                alert('Nenhum dado válido encontrado na planilha.');
                return;
            }

            // Mostrar preview
            this.showUploadPreview(data);
        } catch (error) {
            console.error('Erro ao ler Excel:', error);
            alert('Erro ao ler o arquivo Excel. Verifique o formato.\n\nUse o modelo padrão clicando em "📄 Baixar Modelo".');
        }

        // Limpar input para permitir re-upload
        event.target.value = '';
    },

    readExcel(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheet = workbook.Sheets[workbook.SheetNames[0]];
                    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

                    // Esperado:
                    // Header (linha 0): Mês, Tipo 2, Tipo 5, Tipo 10, Bloco
                    // Linhas seguintes: 2026-01, 100, 50, 10, 5

                    const headerMap = {};
                    const headerRow = rows[0];
                    if (!headerRow) return resolve([]);

                    for (let i = 0; i < headerRow.length; i++) {
                        const colName = String(headerRow[i]).toLowerCase().trim();
                        if (colName === 'mês' || colName === 'mes' || colName === 'month') headerMap.month = i;
                        else if (colName === '2' || colName === 'tipo 2') headerMap.tipo_2 = i;
                        else if (colName === '5' || colName === 'tipo 5') headerMap.tipo_5 = i;
                        else if (colName === '10' || colName === 'tipo 10') headerMap.tipo_10 = i;
                        else if (colName === 'bloco' || colName.includes('bloco')) headerMap.tipo_bloco = i;
                        else if (colName === 'moedas' || colName.includes('moeda')) headerMap.tipo_moedas = i;
                    }

                    if (headerMap.month === undefined) {
                        return reject(new Error('Coluna Mês não encontrada'));
                    }

                    const previsoes = [];

                    for (let i = 1; i < rows.length; i++) {
                        const row = rows[i];
                        if (!row || row.length === 0) continue;

                        let monthVal = String(row[headerMap.month]).trim();
                        if (!monthVal) continue;

                        // Aceita YYYY-MM ou MM/YYYY
                        let month = null;
                        if (/^\d{4}-\d{2}$/.test(monthVal)) {
                            month = monthVal;
                        } else if (/^\d{2}\/\d{4}$/.test(monthVal)) {
                            const [mm, yyyy] = monthVal.split('/');
                            month = `${yyyy}-${mm}`;
                        } else {
                            continue; // formato de mês inválido
                        }

                        const tipo_2 = parseInt(row[headerMap.tipo_2]) || 0;
                        const tipo_5 = parseInt(row[headerMap.tipo_5]) || 0;
                        const tipo_10 = parseInt(row[headerMap.tipo_10]) || 0;
                        const tipo_bloco = parseInt(row[headerMap.tipo_bloco]) || 0;
                        const tipo_moedas = parseInt(row[headerMap.tipo_moedas]) || 0;

                        if (tipo_2 > 0 || tipo_5 > 0 || tipo_10 > 0 || tipo_bloco > 0 || tipo_moedas > 0) {
                            previsoes.push({ month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas });
                        }
                    }

                    resolve(previsoes);
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    },

    showUploadPreview(previsoes) {
        const msg = `Identificadas previsões para ${previsoes.length} meses na planilha.\n\n` +
            `Deseja salvar e substituir as previsões no sistema para estes meses?`;

        if (confirm(msg)) {
            this.savePrevisaoBatch(previsoes);
        }
    },

    // === Download do Modelo ===
    downloadTemplate() {
        // Gera o ano baseado no filtro atual
        const monthInput = document.getElementById('blocagemMonth');
        const selectedMonth = monthInput ? monthInput.value : this.currentMonth;
        const year = selectedMonth.split('-')[0];

        const templateData = [
            ['Mês', 'Tipo 2', 'Tipo 5', 'Tipo 10', 'Bloco', 'Moedas']
        ];

        // 12 meses
        for (let m = 1; m <= 12; m++) {
            const monthStr = `${year}-${String(m).padStart(2, '0')}`;
            templateData.push([monthStr, 0, 0, 0, 0, 0]);
        }

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(templateData);

        // Ajustar largura das colunas
        ws['!cols'] = [{ wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];

        XLSX.utils.book_append_sheet(wb, ws, 'Previsão Anual');
        XLSX.writeFile(wb, `modelo_blocagem_anual_${year}.xlsx`);
    },

    async savePrevisaoBatch(previsoes) {
        try {
            const response = await app.apiRequest('/api/blocagem/previsao', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(previsoes) // enviando array
            });

            if (response.ok) {
                alert('Previsões salvas com sucesso!');
                this.load(); // Recarregar dados do mês atual visualizado
            } else {
                const err = await response.json();
                alert('Erro ao salvar: ' + (err.error || 'Erro desconhecido'));
            }
        } catch (error) {
            console.error('Erro ao salvar previsão:', error);
            alert('Falha ao salvar previsão.');
        }
    }
};
