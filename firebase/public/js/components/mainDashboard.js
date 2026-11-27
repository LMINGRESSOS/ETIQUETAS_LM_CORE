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
        const filter = document.getElementById('dashDateFilter') ? document.getElementById('dashDateFilter').value : '7dias';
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
                    start: customStart || this._localDateStr(startDate), 
                    end: customEnd || this._localDateStr(endDate) 
                };
        }

        return {
            start: this._localDateStr(startDate),
            end: this._localDateStr(endDate)
        };
    },

    // YYYY-MM-DD no fuso local (toISOString() usa UTC e adianta o dia após 21h em UTC-3)
    _localDateStr(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },

    async loadData() {
        try {
            const dashboardView = document.getElementById('dashboardView');
            if (dashboardView) {
                dashboardView.style.transition = 'opacity 0.2s ease-in-out';
                dashboardView.style.opacity = '0.5';
                dashboardView.style.pointerEvents = 'none';
            }
            this.updateTitles();
            
            const dates = this.getDatesFromFilter();
            const [responseLabels, responseFluxo, responseAssemblies, responseDisassemblies] = await Promise.all([
                app.cachedApiRequest(`/api/labels?start_date=${dates.start}&end_date=${dates.end}`),
                app.cachedApiRequest(`/api/fluxo?start_date=${dates.start}&end_date=${dates.end}`),
                app.cachedApiRequest(`/api/assemblies?start_date=${dates.start}&end_date=${dates.end}`),
                app.cachedApiRequest(`/api/disassemblies?start_date=${dates.start}&end_date=${dates.end}`)
            ]);

            const labelsData = responseLabels.ok ? await responseLabels.json() : [];
            const fluxoData = responseFluxo.ok ? await responseFluxo.json() : [];
            const assembliesData = responseAssemblies.ok ? await responseAssemblies.json() : [];
            const disassembliesData = responseDisassemblies.ok ? await responseDisassemblies.json() : [];

            await Promise.all([
                this.loadKpis(labelsData, fluxoData, assembliesData, disassembliesData, dates),
                this.loadCharts(labelsData),
                this.loadTables(assembliesData, fluxoData),
                this.loadCalendarSummary()
            ]);
            
            // Pequeno delay artificial para dar feedback visual de atualização
            await new Promise(resolve => setTimeout(resolve, 300));

        } catch (error) {
            console.error("Erro ao carregar dados do dashboard principal", error);
        } finally {
            const dashboardView = document.getElementById('dashboardView');
            if (dashboardView) {
                dashboardView.style.opacity = '1';
                dashboardView.style.pointerEvents = 'auto';
            }
        }
    },

    async loadCalendarSummary() {
        try {
            const todayStr = this._localDateStr(new Date());
            const endDate90 = this._localDateStr(new Date(Date.now() + 90 * 24 * 60 * 60 * 1000));
            // Buscar provisões pendentes (incluindo atrasadas do mês anterior)
            const startDatePast = this._localDateStr(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
            const response = await app.cachedApiRequest(`/api/calendario?start_date=${startDatePast}&end_date=${endDate90}`, 5 * 60 * 1000);
            if (response.ok) {
                const data = await response.json();
                
                const todayObj = new Date(todayStr + 'T12:00:00');
                
                const normSt = (s) => String(s || '').trim().toLowerCase();
                // Provisões: mostrar PENDENTES (futuras + atrasadas que não foram provisionadas nem encerradas)
                const upcomingProv = data.filter(p => p.date && normSt(p.status) === 'pendente' && !p.not_withdrawn_at).sort((a,b) => a.date.localeCompare(b.date)).slice(0, 5);
                // Saques: mostrar que NÃO foram sacados nem encerrados como não realizados (futuras + atrasadas)
                const upcomingSaque = data.filter(p => {
                    const st = normSt(p.status);
                    return p.withdrawal_date && st !== 'sacado' && st !== 'nao_realizado' && st !== 'não_realizado' && !p.not_withdrawn_at;
                }).sort((a,b) => a.withdrawal_date.localeCompare(b.withdrawal_date)).slice(0, 5);
                
                const containerProv = document.getElementById('dashCalendarSummaryContainer');
                const summaryDivProv = document.getElementById('dashCalendarSummary');
                
                if (containerProv && summaryDivProv) {
                    containerProv.style.display = 'block';
                    if (upcomingProv.length === 0) {
                        summaryDivProv.innerHTML = '<div style="font-size: 0.85rem; color: var(--text-muted); font-style: italic; padding: 0.5rem 0;">Nenhuma provisão futura pendente.</div>';
                    } else {
                        let html = '';
                        upcomingProv.forEach(prov => {
                            const dateObj = new Date(prov.date + 'T12:00:00');
                            const diffDays = Math.ceil((dateObj - todayObj) / (1000 * 60 * 60 * 24));
                            const isOverdue = diffDays < 0;
                            const alertClass = (isOverdue || diffDays <= 4) ? 'alert-card' : '';
                            const borderColor = isOverdue ? 'var(--error-color)' : 'var(--info)';
                            
                            const dateStr = dateObj.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                            const weekday = dateObj.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
                            
                            const valueStr = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(prov.total_value || 0);
                            const overdueTag = isOverdue ? `<span style="font-size: 0.6rem; background: var(--error-color); color: white; padding: 1px 5px; border-radius: 3px; font-weight: 700; margin-left: 4px;">ATRASADO</span>` : '';
                            
                            html += `
                                <div class="summary-card ${alertClass}" style="border-left: 4px solid ${borderColor};" onclick="app.switchTab('calendario')">
                                    <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">${weekday}, ${dateStr}${overdueTag}</div>
                                    <div style="font-size: 1.05rem; font-weight: 700; color: var(--text-primary); margin-top: 0.2rem;">${valueStr}</div>
                                    <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.3rem;">
                                        ${prov.items ? prov.items.length : 0} tipo(s)
                                    </div>
                                </div>
                            `;
                        });
                        summaryDivProv.innerHTML = html;
                    }
                }
                
                const containerSaque = document.getElementById('dashSaqueSummaryContainer');
                const summaryDivSaque = document.getElementById('dashSaqueSummary');
                
                if (containerSaque && summaryDivSaque) {
                    containerSaque.style.display = 'block';
                    if (upcomingSaque.length === 0) {
                        summaryDivSaque.innerHTML = '<div style="font-size: 0.85rem; color: var(--text-muted); font-style: italic; padding: 0.5rem 0;">Nenhum saque futuro pendente.</div>';
                    } else {
                        let html = '';
                        upcomingSaque.forEach(saq => {
                            const dateObj = new Date(saq.withdrawal_date + 'T12:00:00');
                            const diffDays = Math.ceil((dateObj - todayObj) / (1000 * 60 * 60 * 24));
                            const isOverdue = diffDays < 0;
                            const alertClass = (isOverdue || diffDays <= 4) ? 'alert-card' : '';
                            const borderColor = isOverdue ? 'var(--error-color)' : '#9b59b6';
                            
                            const dateStr = dateObj.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                            const weekday = dateObj.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
                            
                            const valueStr = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(saq.total_value || 0);
                            const overdueTag = isOverdue ? `<span style="font-size: 0.6rem; background: var(--error-color); color: white; padding: 1px 5px; border-radius: 3px; font-weight: 700; margin-left: 4px;">ATRASADO</span>` : '';
                            
                            html += `
                                <div class="summary-card ${alertClass}" style="border-left: 4px solid ${borderColor};" onclick="app.switchTab('calendario')">
                                    <div style="font-size: 0.7rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600;">${weekday}, ${dateStr}${overdueTag}</div>
                                    <div style="font-size: 1.05rem; font-weight: 700; color: var(--text-primary); margin-top: 0.2rem;">${valueStr}</div>
                                    <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.3rem;">
                                        ${saq.items ? saq.items.length : 0} tipo(s)
                                    </div>
                                </div>
                            `;
                        });
                        summaryDivSaque.innerHTML = html;
                    }
                }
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

    async loadKpis(labelsData, fluxoData, assembliesData, disassembliesData, dates) {
        try {
            const monthParam = dates.start.slice(0, 7);

            const [responseBlocagemStatus] = await Promise.all([
                app.cachedApiRequest(`/api/blocagem/status?month=${monthParam}`, 5 * 60 * 1000)
            ]);

            // --- Labels KPI ---
            let totalEtiquetas = 0, valorMovimentado = 0;
            if (Array.isArray(labelsData)) {
                totalEtiquetas = labelsData.length;
                valorMovimentado = labelsData.reduce((acc, l) => {
                    const type = String(l.note_type).toLowerCase();
                    if (type === '2') return acc + 200;
                    if (type === '5' || type === '10') return acc + 300;
                    if (type === 'bloco') return acc + 250;
                    if (type === 'moedas') return acc + 50;
                    if (type === 'moedas_miudas' || type === 'moedas miudas') return acc + 10;
                    return acc;
                }, 0);
            }
            document.getElementById('dashKpiEtiquetas').innerText = totalEtiquetas;
            document.getElementById('dashKpiValor').innerText = valorMovimentado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

            // --- Fluxo KPI ---
            let fluxosPendentes = 0;
            if (Array.isArray(fluxoData)) {
                fluxosPendentes = fluxoData.filter(f => {
                    const montado = f.total_montado || 0;
                    const desmontado = f.total_desmontado || 0;
                    return !(f.is_finalized || (desmontado >= montado && montado > 0));
                }).length;
            }
            document.getElementById('dashKpiFluxos').innerText = fluxosPendentes;

            // --- Blocados KPI & Status ---
            let totalBlocados = 0;
            try {
                if (responseBlocagemStatus.ok) {
                    const statusData = await responseBlocagemStatus.json();
                    const previsao = statusData.previsao || {};
                    const sistema = statusData.sistema || {};
                    const tiposValidos = ['2', '5', '10', 'bloco', 'moedas'];
                    const totalMetas = 5;
                    
                    const contagemPorTipo = {
                        '2': Number(sistema.tipo_2) || 0,
                        '5': Number(sistema.tipo_5) || 0,
                        '10': Number(sistema.tipo_10) || 0,
                        'bloco': Number(sistema.tipo_bloco) || 0,
                        'moedas': Number(sistema.tipo_moedas) || 0,
                        'moedas_miudas': Number(sistema.tipo_moedas_miudas) || 0
                    };
                    
                    totalBlocados = Object.values(contagemPorTipo).reduce((a, b) => a + b, 0);
                    document.getElementById('dashKpiBlocados').innerText = totalBlocados;
                    let metasAtingidas = 0;
                    let checkboxesHtml = '';
                    const labelMap = { '2': 'Tipo 2', '5': 'Tipo 5', '10': 'Tipo 10', 'bloco': 'Bloco', 'moedas': 'Moedas', 'moedas_miudas': 'Moedas Miúdas' };
                    const colorMap = { '2': '#3498db', '5': '#9b59b6', '10': '#722f37', 'bloco': '#e67e22', 'moedas': '#f1c40f', 'moedas_miudas': '#d35400' };
                    tiposValidos.forEach(tipo => {
                        const chavePrevisao = tipo === 'bloco' ? 'tipo_bloco' : (tipo === 'moedas' ? 'tipo_moedas' : `tipo_${tipo}`);
                        const valorMeta = Number(previsao[chavePrevisao]) || 0;
                        const atingido = contagemPorTipo[tipo] || 0;
                        let isAtingida = false;
                        if (valorMeta > 0 && atingido >= valorMeta) { metasAtingidas++; isAtingida = true; }
                        const color = colorMap[tipo];
                        const iconHtml = isAtingida 
                            ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` 
                            : `<span style="display:inline-block; width:12px; height:12px; border: 1px solid var(--border-color); border-radius: 2px;"></span>`;
                        
                        let pctText = '';
                        if (valorMeta > 0) {
                            const pct = Math.floor(Math.min((atingido / valorMeta) * 100, 100));
                            pctText = ` <span style="font-size: 0.65rem; opacity: 0.8; color: ${isAtingida ? 'var(--success-color)' : 'inherit'};">(${pct}%)</span>`;
                        }
                        
                        checkboxesHtml += `<div style="display: flex; align-items: center; gap: 0.3rem; font-size: 0.75rem; color: ${isAtingida ? 'var(--text-primary)' : 'var(--text-muted)'};" title="Atingido: ${atingido} / Meta: ${valorMeta > 0 ? valorMeta : 'N/A'}">${iconHtml} <span>${labelMap[tipo]}${pctText}</span></div>`;
                    });
                    const cbContainer = document.getElementById('dashKpiBlocadosCheckboxes');
                    if (cbContainer) cbContainer.innerHTML = checkboxesHtml;
                    document.getElementById('dashKpiBlocadosMetaText').innerText = `${metasAtingidas} / ${totalMetas}`;
                    const progress = totalMetas > 0 ? Math.min((metasAtingidas / totalMetas) * 100, 100) : 0;
                    document.getElementById('dashKpiBlocadosProgressBar').style.width = `${progress}%`;
                }
            } catch(e) { console.error("Erro ao buscar status de blocagem", e); }

            // --- Montagens KPI ---
            try {
                if (Array.isArray(assembliesData)) {
                    let mAguardando = 0, mParcial = 0, mConcluida = 0;
                    assembliesData.forEach(a => {
                        const labelObj = a.scanned_labels ? JSON.parse(a.scanned_labels) : {};
                        const labelCount = a.label_count !== undefined ? a.label_count : (Array.isArray(labelObj) ? labelObj.length : Object.keys(labelObj).length);
                        const hasLabels = labelCount > 0;
                        const isParcial = a.status === 'parcial';
                        const isConcluded = a.status !== 'parcial' && hasLabels;
                        if (isConcluded) mConcluida++; else if (isParcial) mParcial++; else mAguardando++;
                    });
                    const elAguardando = document.getElementById('dashMontagemAguardando');
                    if (elAguardando) {
                        elAguardando.innerText = mAguardando;
                        document.getElementById('dashMontagemParcial').innerText = mParcial;
                        document.getElementById('dashMontagemConcluida').innerText = mConcluida;
                    }
                }
            } catch(e) { console.error("Erro KPIs Montagem", e); }

            // --- Desmontagens KPI ---
            try {
                if (Array.isArray(disassembliesData)) {
                    let dAguardando = 0, dParcial = 0, dConcluida = 0;
                    const disEventKeys = new Set();
                    disassembliesData.forEach(d => {
                        const isTotal = d.is_total == 1 || d.is_total == true;
                        if (isTotal) dConcluida++; else dParcial++;
                        if (d.event_id) disEventKeys.add(String(d.event_id));
                        else if (d.event_name) disEventKeys.add('name:' + String(d.event_name).trim().toLowerCase());
                    });
                    if (Array.isArray(assembliesData)) {
                        assembliesData.forEach(a => {
                            const labelObj = a.scanned_labels ? JSON.parse(a.scanned_labels) : {};
                            const labelCount = a.label_count !== undefined ? a.label_count : (Array.isArray(labelObj) ? labelObj.length : Object.keys(labelObj).length);
                            const isConcluded = a.status !== 'parcial' && a.status !== 'aguardando' && labelCount > 0;
                            if (!isConcluded) return;
                            const key = a.event_id ? String(a.event_id) : ('name:' + String(a.event_name || '').trim().toLowerCase());
                            if (!disEventKeys.has(key)) dAguardando++;
                        });
                    }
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

    async loadCharts(labelsData) {
        if (typeof Chart === 'undefined') {
            console.warn("Chart.js não está carregado");
            return;
        }

        // Gráficos (Reutilização e Financeiro)
        const ctxReut = document.getElementById('chartReutilizacao');
        const ctxFin = document.getElementById('chartFinanceiro');
        
        let reutilizadas = 0;
        let novas = 0;
        let bReut = { 'Nota 2': 0, 'Nota 5': 0, 'Nota 10': 0, 'Bloco': 0, 'Moedas': 0, 'Moedas Miúdas': 0 };
        let bNovas = { 'Nota 2': 0, 'Nota 5': 0, 'Nota 10': 0, 'Bloco': 0, 'Moedas': 0, 'Moedas Miúdas': 0 };
        
        let v2 = 0, v5 = 0, v10 = 0, vBloco = 0, vMoedas = 0, vMoedasMiudas = 0;
        
        try {
            if (Array.isArray(labelsData)) {
                labelsData.forEach(l => {
                    const typeRaw = String(l.note_type).toLowerCase();
                    const typeLabel = typeRaw === '2' ? 'Nota 2' :
                                  typeRaw === '5' ? 'Nota 5' :
                                  typeRaw === '10' ? 'Nota 10' :
                                  typeRaw === 'bloco' ? 'Bloco' :
                                  typeRaw === 'moedas' ? 'Moedas' : 
                                  (typeRaw === 'moedas_miudas' || typeRaw === 'moedas miudas') ? 'Moedas Miúdas' : 'Outros';

                    // Tally Reutilizacao
                    if (String(l.status).toLowerCase() === 'em reutilizacao') {
                        reutilizadas++;
                        if (typeLabel !== 'Outros') bReut[typeLabel] = (bReut[typeLabel] || 0) + 1;
                    } else {
                        novas++;
                        if (typeLabel !== 'Outros') bNovas[typeLabel] = (bNovas[typeLabel] || 0) + 1;
                    }
                    
                    // Tally Financeiro
                    const type = String(l.note_type).toLowerCase();
                    if (type === '2') v2 += 200;
                    else if (type === '5') v5 += 300;
                    else if (type === '10') v10 += 300;
                    else if (type === 'bloco') vBloco += 250;
                    else if (type === 'moedas') vMoedas += 50;
                    else if (type === 'moedas_miudas' || type === 'moedas miudas') vMoedasMiudas += 10;
                });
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
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    let label = context.label || '';
                                    if (label) label += ': ';
                                    let value = context.raw || 0;
                                    
                                    let dataArr = context.chart.data.datasets[0].data;
                                    let sum = dataArr.reduce((a, b) => a + b, 0);
                                    let pct = sum > 0 ? ((value * 100) / sum).toFixed(1) + '%' : '';
                                    
                                    let lines = [label + value + (pct ? ' (' + pct + ')' : '')];
                                    
                                    let breakdown = context.dataIndex === 0 ? bReut : bNovas;
                                    for (const [t, count] of Object.entries(breakdown)) {
                                        if (count > 0) {
                                            let tPct = sum > 0 ? ((count * 100) / sum).toFixed(1) + '%' : '';
                                            lines.push(`  • ${t}: ${count} (${tPct})`);
                                        }
                                    }
                                    return lines;
                                }
                            }
                        },
                        datalabels: {
                            color: (ctx) => {
                                // Se for a fatia "Novas" (índice 1) que tem fundo cinza claro, usar cor escura.
                                return ctx.dataIndex === 1 ? '#333333' : '#ffffff';
                            },
                            font: { weight: 'bold', size: 12 },
                            display: function(context) {
                                let dataArr = context.chart.data.datasets[0].data;
                                let sum = dataArr.reduce((a, b) => a + b, 0);
                                if (sum === 0) return false;
                                let val = dataArr[context.dataIndex];
                                let pct = (val * 100 / sum);
                                return pct >= 5; // Oculta se for menor que 5% para evitar sobreposição
                            },
                            formatter: (value, ctx) => {
                                let sum = 0;
                                let dataArr = ctx.chart.data.datasets[0].data;
                                dataArr.forEach(data => { sum += data; });
                                if (sum === 0) return '';
                                let percentage = (value * 100 / sum).toFixed(1) + "%";
                                return percentage;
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
                    labels: ['Nota 2', 'Nota 5', 'Nota 10', 'Bloco', 'Moedas', 'Moedas Miúdas'],
                    datasets: [{
                        data: [v2, v5, v10, vBloco, vMoedas, vMoedasMiudas],
                        backgroundColor: ['#3498db', '#9b59b6', '#722f37', '#e67e22', '#f1c40f', '#d35400']
                    }]
                },
                plugins: typeof ChartDataLabels !== 'undefined' ? [ChartDataLabels] : [],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'bottom' },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    let label = context.label || '';
                                    if (label) label += ': ';
                                    let value = context.raw || 0;
                                    
                                    let dataArr = context.chart.data.datasets[0].data;
                                    let sum = dataArr.reduce((a, b) => a + b, 0);
                                    let pct = sum > 0 ? ((value * 100) / sum).toFixed(1) + '%' : '';
                                    
                                    let valueStr = value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                                    return label + valueStr + (pct ? ' (' + pct + ')' : '');
                                }
                            }
                        },
                        datalabels: {
                            color: (ctx) => {
                                return ctx.dataIndex === 1 ? '#333333' : '#ffffff';
                            },
                            font: { weight: 'bold', size: 12 },
                            display: function(context) {
                                let dataArr = context.chart.data.datasets[0].data;
                                let sum = dataArr.reduce((a, b) => a + b, 0);
                                if (sum === 0) return false;
                                let val = dataArr[context.dataIndex];
                                let pct = (val * 100 / sum);
                                return pct >= 5; // Oculta se for menor que 5%
                            },
                            formatter: (value, ctx) => {
                                let sum = 0;
                                let dataArr = ctx.chart.data.datasets[0].data;
                                dataArr.forEach(data => { sum += data; });
                                if (sum === 0) return '';
                                let percentage = (value * 100 / sum).toFixed(1) + "%";
                                return percentage;
                            }
                        }
                    }
                }
            });
        }
    },

    async loadTables(assembliesData, fluxoData) {
        try {
            // Tabela de Montagem
            const tbMontagem = document.getElementById('dashMontagemTableBody');
            if (tbMontagem && Array.isArray(assembliesData)) {
                    let html = '';
                    // Mostrar os 10 mais recentes
                    assembliesData.slice(0, 10).forEach(a => {
                        const labelObj = a.scanned_labels ? JSON.parse(a.scanned_labels) : {};
                        const labelCount = a.label_count !== undefined ? a.label_count : Object.keys(labelObj).length;
                        const isParcial = a.status === 'parcial';
                        const isConcluded = !isParcial && labelCount > 0;
                        
                        let statusHtml = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando</span>';
                        if (isConcluded) statusHtml = '<span style="color: var(--success-color); font-weight: 600;">✔️ Concluído</span>';
                        else if (isParcial) statusHtml = '<span style="color: var(--primary); font-weight: 600;">🔄 Parcial</span>';
                        
                        html += `<tr>
                            <td><strong>${app.escapeHtml(a.event_name || 'Sem Nome')}</strong></td>
                            <td>${statusHtml}</td>
                        </tr>`;
                    });
                    tbMontagem.innerHTML = html || '<tr><td colspan="2" class="text-center text-muted">Nenhuma montagem encontrada</td></tr>';
            }

            // Tabela de Desmontagem
            const tbDesmontagem = document.getElementById('dashDesmontagemTableBody');
            if (tbDesmontagem && Array.isArray(fluxoData)) {
                    let html = '';
                    fluxoData.slice(0, 10).forEach(f => {
                        const montado = f.total_montado || 0;
                        const desmontado = f.total_desmontado || 0;
                        
                        let statusHtml = '';
                        if (f.is_finalized || (desmontado >= montado && montado > 0)) {
                            statusHtml = '<span style="color: var(--success-color); font-weight: 600;">✅ Concluído</span>';
                        } else if (desmontado > 0) {
                            statusHtml = '<span style="color: var(--primary); font-weight: 600;">⚠️ Parcial</span>';
                        } else {
                            statusHtml = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando</span>';
                        }
                        
                        html += `<tr>
                            <td><strong>${app.escapeHtml(f.event_name || 'Sem Nome')}</strong></td>
                            <td>${statusHtml}</td>
                        </tr>`;
                    });
                    tbDesmontagem.innerHTML = html || '<tr><td colspan="2" class="text-center text-muted">Nenhum evento encontrado</td></tr>';
            }

            // Tabela Blacklist
            const tbBlacklist = document.getElementById('dashBlacklistTableBody');
            if (tbBlacklist) {
                const resBlack = await app.cachedApiRequest(`/api/blacklist/stats`, 5 * 60 * 1000);
                if (resBlack.ok) {
                    const stats = await resBlack.json();
                    
                    // Sort by net_difference (ascending - most negative/highest loss first), then linked_trocos
                    stats.sort((a, b) => {
                        const valDiff = (a.net_difference || 0) - (b.net_difference || 0);
                        if (valDiff !== 0) return valDiff;
                        return (b.linked_trocos || 0) - (a.linked_trocos || 0);
                    });
                    
                    let html = '';
                    stats.slice(0, 5).forEach(s => {
                        const count = s.linked_trocos || 0;
                        const val = s.net_difference || 0;
                        let text = count > 1 ? `${count} trocos vinculados` : `${count} troco vinculado`;
                        
                        let valStr = '-';
                        let colorStr = 'var(--text-muted)';
                        if (val < 0) {
                            valStr = '-R$ ' + Math.abs(val).toFixed(2);
                            colorStr = 'var(--error-color)';
                        } else if (val > 0) {
                            valStr = '+R$ ' + val.toFixed(2);
                            colorStr = 'var(--success-color)';
                        }
                        
                        const escapedName = app.escapeHtml(s.manager_name || 'Desconhecido');
                        const jsName = escapedName.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                        html += `<tr style="cursor: pointer;" onclick="app.switchTab('blacklist'); setTimeout(() => { const sb = document.getElementById('blacklistSearch'); if(sb) { sb.value = '${jsName}'; blacklist.filterTable(); } }, 100)">
                            <td><strong>${escapedName}</strong></td>
                            <td style="text-align: right;">
                                <div style="font-weight: 600; color: ${colorStr};">${valStr}</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">${text}</div>
                            </td>
                        </tr>`;
                    });
                    tbBlacklist.innerHTML = html || '<tr><td colspan="2" class="text-center text-muted">Nenhum registro encontrado</td></tr>';
                }
            }
        } catch (error) {
            console.error("Erro ao carregar tabelas:", error);
        }
    }
};

// Quando a aba do dashboard for selecionada no app.js, queremos carregar os dados.
// (app.switchTab('dashboard') já chama mainDashboard.loadData() — não registrar listener extra
// no botão, pois isso disparava uma segunda carga concorrente a cada clique.)