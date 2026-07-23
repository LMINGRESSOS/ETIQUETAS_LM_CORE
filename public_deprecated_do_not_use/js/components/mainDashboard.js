const mainDashboard = {
    chartProdutividade: null,
    chartFinanceiro: null,

    handleFilterChange() {
        const filter = document.getElementById('dashDateFilter').value;
        const customContainer = document.getElementById('dashCustomDateContainer');
        if (filter === 'custom') {
            customContainer.style.display = 'flex';
        } else {
            customContainer.style.display = 'none';
            this.loadData();
        }
    },

    getDatesFromFilter() {
        const filter = document.getElementById('dashDateFilter') ? document.getElementById('dashDateFilter').value : 'semana';
        const today = new Date();
        let startDate = new Date();
        let endDate = new Date();

        switch (filter) {
            case 'hoje':
                break;
            case 'semana':
                const firstDayOfWeek = today.getDate() - today.getDay();
                startDate.setDate(firstDayOfWeek);
                break;
            case '7dias':
                startDate.setDate(today.getDate() - 6);
                break;
            case '15dias':
                startDate.setDate(today.getDate() - 14);
                break;
            case 'mes':
                startDate = new Date(today.getFullYear(), today.getMonth(), 1);
                endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
                break;
            case 'ano':
                startDate = new Date(today.getFullYear(), 0, 1);
                endDate = new Date(today.getFullYear(), 11, 31);
                break;
            case 'custom':
                const customStart = document.getElementById('dashDateStart').value;
                const customEnd = document.getElementById('dashDateEnd').value;
                return { 
                    start: customStart || startDate.toISOString().split('T')[0], 
                    end: customEnd || endDate.toISOString().split('T')[0] 
                };
        }

        return {
            start: startDate.toISOString().split('T')[0],
            end: endDate.toISOString().split('T')[0]
        };
    },

    async loadData() {
        if (typeof app !== 'undefined' && app.showLoading) app.showLoading();
        try {
            this.updateTitles();
            await Promise.all([
                this.loadKpis(),
                this.loadCharts(),
                this.loadTables(),
                this.loadCalendarSummary()
            ]);
        } catch (error) {
            console.error("Erro ao carregar dados do dashboard principal", error);
        } finally {
            if (typeof app !== 'undefined' && app.hideLoading) app.hideLoading();
        }
    },

    async loadCalendarSummary() {
        try {
            const response = await app.apiRequest('/api/calendario?status=pendente');
            if (response.ok) {
                const data = await response.json();
                
                const today = new Date();
                  
                  // Lógica para pegar o início (Segunda) e fim (Domingo) da semana atual
                  const day = today.getDay(); 
                  const diffToMonday = day === 0 ? -6 : 1 - day;
                  const startOfWeek = new Date(today);
                  startOfWeek.setDate(today.getDate() + diffToMonday);
                  
                  const endOfWeek = new Date(startOfWeek);
                  endOfWeek.setDate(startOfWeek.getDate() + 6);
                  
                  const formatLocal = (d) => {
                      const z = n => ('0' + n).slice(-2);
                      return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;
                  };
                  
                  const todayStr = formatLocal(today);
                  const endStr = formatLocal(endOfWeek);

                  if (!Array.isArray(data)) {
                      console.error("API calendario expected an array but got:", data);
                      return;
                  }

                  // Filtra apenas provisões pendentes a partir de hoje até o final da semana atual
                  const upcoming = data.filter(p => p.date >= todayStr && p.date <= endStr)
                                       .sort((a,b) => a.date.localeCompare(b.date));
                
                const container = document.getElementById('dashCalendarSummaryContainer');
                const summaryDiv = document.getElementById('dashCalendarSummary');
                
                if (!container || !summaryDiv) return;
                
                container.style.display = 'block';

                if (upcoming.length === 0) {
                    summaryDiv.innerHTML = '<div style="font-size: 0.85rem; color: var(--text-muted); font-style: italic; padding: 0.5rem 0;">Nenhuma provisão futura pendente.</div>';
                    return;
                }
                
                let html = '';
                
                upcoming.forEach(prov => {
                    const dateObj = new Date(prov.date + 'T12:00:00');
                    const dateStr = dateObj.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                    const weekday = dateObj.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
                    
                    const valueStr = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(prov.total_value || 0);
                    
                    html += `
                        <div class="card" onclick="app.switchTab('fluxo')" style="min-width: 140px; background: var(--bg-card); border-radius: 8px; border-left: 4px solid var(--info); padding: 0.75rem; border: 1px solid var(--border-color); flex-shrink: 0; cursor: pointer; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
                            <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">${weekday}, ${dateStr}</div>
                            <div style="font-size: 1.05rem; font-weight: 700; color: var(--text-primary); margin-top: 0.2rem;">${valueStr}</div>
                            <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.3rem;">
                                ${prov.items ? prov.items.length : 0} tipo(s)
                            </div>
                        </div>
                    `;
                });
                
                summaryDiv.innerHTML = html;
            }
        } catch (error) {
            console.error("Erro ao carregar resumo do calendário", error);
        }
    },

    updateTitles() {
        const filterSelect = document.getElementById('dashDateFilter');
        if (!filterSelect) return;
        
        const filterValue = filterSelect.value;
        let suffix = '';
        
        switch(filterValue) {
            case 'hoje': suffix = '(Hoje)'; break;
            case 'semana': suffix = '(Esta Semana)'; break;
            case '7dias': suffix = '(Últimos 7 Dias)'; break;
            case '15dias': suffix = '(Últimos 15 Dias)'; break;
            case 'mes': suffix = '(Este Mês)'; break;
            case 'ano': suffix = '(Este Ano)'; break;
            case 'custom': suffix = '(Personalizado)'; break;
        }

        const elEtiquetas = document.getElementById('titleKpiEtiquetas');
        const elReut = document.getElementById('titleChartReutilizacao');
        const elFin = document.getElementById('titleChartFinanceiro');

        if (elEtiquetas) elEtiquetas.innerText = `Etiquetas Geradas ${suffix}`;
        if (elReut) elReut.innerText = `Reutilização de Etiquetas ${suffix}`;
        if (elFin) elFin.innerText = `Composição Financeira ${suffix}`;
    },

    async loadKpis() {
        try {
            const dates = this.getDatesFromFilter();
            const responseLabels = await app.apiRequest(`/api/labels?start_date=${dates.start}&end_date=${dates.end}`);
            let totalEtiquetas = 0;
            let valorMovimentado = 0;

            if (responseLabels.ok) {
                const labels = await responseLabels.json();
                if (Array.isArray(labels)) {
                    totalEtiquetas = labels.length;
                    valorMovimentado = labels.reduce((acc, l) => {
                        let v = 0;
                        const type = String(l.note_type).toLowerCase();
                        if (type === '2') v = 200;
                        else if (type === '5' || type === '10') v = 300;
                        else if (type === 'bloco') v = 250;
                        return acc + v;
                    }, 0);
                } else {
                    console.error("API labels didn't return an array:", labels);
                }
            }

            document.getElementById('dashKpiEtiquetas').innerText = totalEtiquetas;
            document.getElementById('dashKpiValor').innerText = valorMovimentado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

            let fluxosPendentes = 0;
            const responseFluxo = await app.apiRequest(`/api/fluxo?start_date=${dates.start}&end_date=${dates.end}`);
            if (responseFluxo.ok) {
                const fluxos = await responseFluxo.json();
                if (Array.isArray(fluxos)) {
                    fluxosPendentes = fluxos.filter(f => {
                        const montado = f.total_montado || 0;
                        const desmontado = f.total_desmontado || 0;
                        const isFinalizado = f.is_finalized || (desmontado >= montado && montado > 0);
                        return !isFinalizado;
                    }).length;
                } else {
                    console.error("API fluxo didn't return an array:", fluxos);
                }
            }
            document.getElementById('dashKpiFluxos').innerText = fluxosPendentes;

            const responseBlocados = await app.apiRequest(`/api/labels?status=blocado&start_date=${dates.start}&end_date=${dates.end}`);
            let totalBlocados = 0;
            let blocadosArray = [];
            if (responseBlocados.ok) {
                blocadosArray = await responseBlocados.json();
                totalBlocados = blocadosArray.length;
            }
            document.getElementById('dashKpiBlocados').innerText = totalBlocados;

            // Buscar Meta de Blocagem e calcular 1/5, 2/5, etc.
            try {
                const monthParam = dates.start.slice(0, 7); // Pega o YYYY-MM
                const responseBlocagemStatus = await app.apiRequest(`/api/blocagem/status?month=${monthParam}`);
                if (responseBlocagemStatus.ok) {
                    const statusData = await responseBlocagemStatus.json();
                    const previsao = statusData.previsao || {};
                    const tiposValidos = ['2', '5', '10', 'bloco', 'moedas'];
                    const totalMetas = 5;

                    // Contar quantos lotes blocados existem para cada tipo de nota
                    const contagemPorTipo = {};
                    blocadosArray.forEach(b => {
                        const tipo = String(b.note_type).toLowerCase();
                        contagemPorTipo[tipo] = (contagemPorTipo[tipo] || 0) + 1;
                    });

                    // Checar quantas metas foram batidas e gerar checkboxes
                    let metasAtingidas = 0;
                    let checkboxesHtml = '';
                    const labelMap = { '2': 'Tipo 2', '5': 'Tipo 5', '10': 'Tipo 10', 'bloco': 'Bloco', 'moedas': 'Moedas' };
                    const colorMap = { '2': '#3498db', '5': '#9b59b6', '10': '#722f37', 'bloco': '#e67e22', 'moedas': '#f1c40f' };

                    tiposValidos.forEach(tipo => {
                        const chavePrevisao = tipo === 'bloco' ? 'tipo_bloco' : (tipo === 'moedas' ? 'tipo_moedas' : `tipo_${tipo}`);
                        const valorMeta = Number(previsao[chavePrevisao]) || 0;
                        const atingido = contagemPorTipo[tipo] || 0;
                        
                        let isAtingida = false;
                        if (valorMeta > 0 && atingido >= valorMeta) {
                            metasAtingidas++;
                            isAtingida = true;
                        }

                        const color = colorMap[tipo];
                        const iconHtml = isAtingida 
                            ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` 
                            : `<span style="display:inline-block; width:12px; height:12px; border: 1px solid var(--border-color); border-radius: 2px;"></span>`;

                        checkboxesHtml += `
                            <div style="display: flex; align-items: center; gap: 0.3rem; font-size: 0.75rem; color: ${isAtingida ? 'var(--text-primary)' : 'var(--text-muted)'};" title="Atingido: ${atingido} / Meta: ${valorMeta > 0 ? valorMeta : 'N/A'}">
                                ${iconHtml} <span>${labelMap[tipo]}</span>
                            </div>
                        `;
                    });

                    const cbContainer = document.getElementById('dashKpiBlocadosCheckboxes');
                    if (cbContainer) cbContainer.innerHTML = checkboxesHtml;

                    document.getElementById('dashKpiBlocadosMetaText').innerText = `${metasAtingidas} / ${totalMetas}`;
                    
                    const progress = totalMetas > 0 ? Math.min((metasAtingidas / totalMetas) * 100, 100) : 0;
                    document.getElementById('dashKpiBlocadosProgressBar').style.width = `${progress}%`;
                }
            } catch(e) { console.error("Erro ao buscar status de blocagem", e); }

            // Montagens (Aguardando, Parcial, Concluída)
            try {
                const resAssemblies = await app.apiRequest(`/api/assemblies?start_date=${dates.start}&end_date=${dates.end}`);
                if (resAssemblies.ok) {
                    const asms = await resAssemblies.json();
                    let mAguardando = 0, mParcial = 0, mConcluida = 0;
                    asms.forEach(a => {
                        const labelObj = a.scanned_labels ? JSON.parse(a.scanned_labels) : {};
                        const hasLabels = Array.isArray(labelObj) ? labelObj.length > 0 : Object.keys(labelObj).length > 0;
                        const isParcial = a.status === 'parcial';
                        const isConcluded = a.status !== 'parcial' && hasLabels;
                        
                        if (isConcluded) mConcluida++;
                        else if (isParcial) mParcial++;
                        else mAguardando++;
                    });
                    const elAguardando = document.getElementById('dashMontagemAguardando');
                    if (elAguardando) {
                        elAguardando.innerText = mAguardando;
                        document.getElementById('dashMontagemParcial').innerText = mParcial;
                        document.getElementById('dashMontagemConcluida').innerText = mConcluida;
                    }
                }
            } catch(e) { console.error("Erro KPIs Montagem", e); }

            // Desmontagens (Aguardando, Parcial, Concluída)
            try {
                const resDisassemblies = await app.apiRequest(`/api/disassemblies?start_date=${dates.start}&end_date=${dates.end}`);
                if (resDisassemblies.ok) {
                    const dis = await resDisassemblies.json();
                    let dAguardando = 0, dParcial = 0, dConcluida = 0;
                    dis.forEach(d => {
                        const isTotal = d.is_total == 1 || d.is_total == true;
                        if (isTotal) dConcluida++;
                        else dParcial++;
                    });
                    const elAguardando = document.getElementById('dashDesmontagemAguardando');
                    if (elAguardando) {
                        elAguardando.innerText = dAguardando;
                        document.getElementById('dashDesmontagemParcial').innerText = dParcial;
                        document.getElementById('dashDesmontagemConcluida').innerText = dConcluida;
                    }
                }
            } catch(e) { console.error("Erro KPIs Desmontagem", e); }


        } catch (error) {
            console.error("Erro ao buscar KPIs", error);
        }
    },

    async loadCharts() {
        if (typeof Chart === 'undefined') {
            console.warn("Chart.js não está carregado");
            return;
        }

        // Gráficos (Reutilização e Financeiro)
        const ctxReut = document.getElementById('chartReutilizacao');
        const ctxFin = document.getElementById('chartFinanceiro');
        
        let reutilizadas = 0;
        let novas = 0;
        
        let v2 = 0, v5 = 0, v10 = 0, vBloco = 0, vMoedas = 0;
        
        try {
            const dates = this.getDatesFromFilter();
            const response = await app.apiRequest(`/api/labels?start_date=${dates.start}&end_date=${dates.end}`);
            if (response.ok) {
                const labels = await response.json();
                if (Array.isArray(labels)) {
                    labels.forEach(l => {
                        // Tally Reutilizacao
                        if (String(l.status).toLowerCase() === 'em reutilizacao') {
                            reutilizadas++;
                        } else {
                            novas++;
                        }
                        
                        // Tally Financeiro
                        const type = String(l.note_type).toLowerCase();
                        if (type === '2') v2 += 200;
                        else if (type === '5') v5 += 300;
                        else if (type === '10') v10 += 300;
                        else if (type === 'bloco') vBloco += 250;
                        else if (type === 'moedas') vMoedas += 0;
                    });
                } else {
                    console.error("API labels didn't return an array:", labels);
                }
            }
        } catch(e) { console.error("Erro ao buscar dados dos gráficos", e); }

        if (ctxReut) {
            if (this.chartProdutividade) this.chartProdutividade.destroy();
            const pluginsArray = typeof ChartDataLabels !== 'undefined' ? [ChartDataLabels] : [];

            this.chartProdutividade = new Chart(ctxReut, {
                type: 'doughnut',
                data: {
                    labels: ['Reutilizadas', 'Novas'],
                    datasets: [{
                        data: [reutilizadas, novas],
                        backgroundColor: ['#2196f3', '#e0e0e0']
                    }]
                },
                plugins: pluginsArray,
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'bottom' },
                        datalabels: {
                            color: (ctx) => {
                                return ctx.dataIndex === 1 ? '#333333' : '#ffffff';
                            },
                            font: { weight: 'bold', size: 14 },
                            formatter: (value, ctx) => {
                                let sum = 0;
                                let dataArr = ctx.chart.data.datasets[0].data;
                                dataArr.forEach(data => { sum += data; });
                                if (sum === 0) return '';
                                let percentage = (value * 100 / sum).toFixed(1) + "%";
                                return value > 0 ? percentage : '';
                            }
                        }
                    }
                }
            });
        }

        // Renderizar Gráfico Financeiro
        if (ctxFin) {
            if (this.chartFinanceiro) this.chartFinanceiro.destroy();
            this.chartFinanceiro = new Chart(ctxFin, {
                type: 'doughnut',
                data: {
                    labels: ['Nota 2', 'Nota 5', 'Nota 10', 'Bloco'],
                    datasets: [{
                        data: [v2, v5, v10, vBloco],
                        backgroundColor: ['#3498db', '#9b59b6', '#722f37', '#e67e22']
                    }]
                },
                plugins: typeof ChartDataLabels !== 'undefined' ? [ChartDataLabels] : [],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'bottom' },
                        datalabels: {
                            color: '#ffffff',
                            font: { weight: 'bold', size: 14 },
                            formatter: (value, ctx) => {
                                let sum = 0;
                                let dataArr = ctx.chart.data.datasets[0].data;
                                dataArr.forEach(data => { sum += data; });
                                if (sum === 0) return '';
                                let percentage = (value * 100 / sum).toFixed(1) + "%";
                                return value > 0 ? percentage : '';
                            }
                        }
                    }
                }
            });
        }
    },

    async loadTables() {
        try {
            const dates = this.getDatesFromFilter();
            
            // Tabela de Montagem
            const tbMontagem = document.getElementById('dashMontagemTableBody');
            if (tbMontagem) {
                const res = await app.apiRequest(`/api/assemblies?start_date=${dates.start}&end_date=${dates.end}`);
                if (res.ok) {
                    const assemblies = await res.json();
                    let html = '';
                    // Mostrar os 10 mais recentes
                    assemblies.slice(0, 10).forEach(a => {
                        const labelObj = a.scanned_labels ? JSON.parse(a.scanned_labels) : {};
                        const hasLabels = Array.isArray(labelObj) ? labelObj.length > 0 : Object.keys(labelObj).length > 0;
                        const isParcial = a.status === 'parcial';
                        const isConcluded = !isParcial && hasLabels;
                        
                        let statusHtml = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando</span>';
                        if (isConcluded) statusHtml = '<span style="color: var(--success-color); font-weight: 600;">✅ Concluído</span>';
                        else if (isParcial) statusHtml = '<span style="color: var(--primary); font-weight: 600;">⏸️ Parcial</span>';
                        
                        html += `<tr>
                            <td><strong>${a.event_name || 'Sem Nome'}</strong></td>
                            <td>${statusHtml}</td>
                        </tr>`;
                    });
                    tbMontagem.innerHTML = html || '<tr><td colspan="2" class="text-center text-muted">Nenhuma montagem encontrada</td></tr>';
                }
            }

            // Tabela de Desmontagem
            const tbDesmontagem = document.getElementById('dashDesmontagemTableBody');
            if (tbDesmontagem) {
                const resFluxo = await app.apiRequest(`/api/fluxo?start_date=${dates.start}&end_date=${dates.end}`);
                if (resFluxo.ok) {
                    const fluxos = await resFluxo.json();
                    let html = '';
                    fluxos.slice(0, 10).forEach(f => {
                        const montado = f.total_montado || 0;
                        const desmontado = f.total_desmontado || 0;
                        
                        let statusHtml = '';
                        if (f.is_finalized || (desmontado >= montado && montado > 0)) {
                            statusHtml = '<span style="color: var(--success-color); font-weight: 600;">✅ Desmontado</span>';
                        } else if (desmontado > 0) {
                            statusHtml = '<span style="color: var(--primary); font-weight: 600;">⏸️ Parcial</span>';
                        } else {
                            statusHtml = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando</span>';
                        }
                        
                        html += `<tr>
                            <td><strong>${f.event_name || 'Sem Nome'}</strong></td>
                            <td>${statusHtml}</td>
                        </tr>`;
                    });
                    tbDesmontagem.innerHTML = html || '<tr><td colspan="2" class="text-center text-muted">Nenhum evento encontrado</td></tr>';
                }
            }
        } catch (error) {
            console.error("Erro ao carregar tabelas:", error);
        }
    }
};

// Quando a aba do dashboard for selecionada no app.js, queremos carregar os dados.
document.addEventListener('DOMContentLoaded', () => {
    const dashBtn = document.querySelector('[data-view="dashboard"]');
    if (dashBtn) {
        dashBtn.addEventListener('click', () => {
            mainDashboard.loadData();
        });
    }
});
