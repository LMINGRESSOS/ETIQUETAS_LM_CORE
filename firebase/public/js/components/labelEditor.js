// Componente de Editor de Etiquetas

// Função para gerar arquivo de impressão 57x57mm (PNG)
async function printLabel(labelsData) {
    if (!Array.isArray(labelsData)) {
        labelsData = [labelsData];
    }

    const printWindow = window.open('', '', 'width=600,height=400');
    if (!printWindow) {
        console.warn('Popup blocked. Please allow popups for this site.');
        return;
    }

    printWindow.document.write('<html><body><h2>Gerando etiquetas, aguarde...</h2></body></html>');

    const mmToPx = mm => Math.round(mm * 96 / 25.4);
    const widthPx = mmToPx(57);
    const heightPx = mmToPx(57);
    const dataUrls = [];

    for (const labelData of labelsData) {
        const canvas = document.createElement('canvas');
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext('2d');

        // Background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, widthPx, heightPx);
        
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Format date to dd/mm/yy
        const dateObj = new Date(labelData.generation_datetime);
        const day = String(dateObj.getDate()).padStart(2, '0');
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const year = String(dateObj.getFullYear()).slice(-2);
        const formattedDate = `${day}/${month}/${year}`;

        // Format time (HH:MM)
        let timeApplies = labelData.generation_datetime;
        if (labelData.time_matches === false || labelData.time_matches === 'false') {
            timeApplies = labelData.room_time || labelData.generation_datetime;
        }
        const timeObj = new Date(timeApplies);
        const hours = String(timeObj.getHours()).padStart(2, '0');
        const minutes = String(timeObj.getMinutes()).padStart(2, '0');
        const formattedTime = `${hours}:${minutes}`;

        // Draw Tipo (Vertical on Left)
        ctx.save();
        ctx.translate(20, heightPx / 2);
        ctx.rotate(-Math.PI / 2);
        
        let typeStr = String(labelData.note_type);
        if (typeStr.toLowerCase() === 'moedas') {
            typeStr = 'Moedas';
        } else if (typeStr.toLowerCase() === 'moedas_miudas') {
            typeStr = 'Moedas Miúdas';
        }
        // Moedas Miúdas usa fonte menor para caber no mesmo espaço das demais
        if (typeStr === 'Moedas Miúdas') {
            ctx.font = 'bold 17px Arial';
        } else {
            ctx.font = 'bold 26px Arial';
        }
        
        ctx.fillText(`Tipo: ${typeStr}`, 0, 0);
        ctx.restore();

        // Get Code
        let displayCode = labelData.code || "";
        if (displayCode && labelData.id && !String(displayCode).startsWith(String(labelData.id))) {
            displayCode = `${labelData.id}${displayCode}`;
        }

        // QR Code positioning (shared variables)
        // QR Code positioning (shared variables)
        const qrSizePx = mmToPx(32);
        const qrY = heightPx * 0.04;
        
        // Disable QR Code for Moedas
        if (typeStr === 'Moedas' || typeStr === 'Moedas Miúdas') {
            displayCode = null;
        }

        // Generate QR Code
        if (displayCode) {
            try {
                const qrDataUrl = await QRCode.toDataURL(displayCode, {
                    width: qrSizePx,
                    margin: 0,
                    errorCorrectionLevel: 'L',
                    color: { dark: '#000000', light: '#ffffff' }
                });
                
                const qrImg = new Image();
                qrImg.src = qrDataUrl;
                await new Promise(resolve => qrImg.onload = resolve);
                
                // Draw QR Code (shifted left to leave margin for vertical code)
                const qrX = 35 + ((widthPx - 35 - 50) - qrSizePx) / 2;
                ctx.drawImage(qrImg, qrX, qrY, qrSizePx, qrSizePx);
            } catch (err) {
                console.error("Error generating QR code", err);
            }
        }

        ctx.save();
        ctx.fillStyle = '#333333';
        
        let userId = labelData.created_by || (app.user ? app.user.id : '?');
        let line1 = `${labelData.id || ''}U${userId}`;
        const secs = String(timeObj.getSeconds()).padStart(2, '0');
        let line2 = `${day}${month}${year}${hours}${minutes}${secs}`;
        // Se labelData.code já veio do backend (ex: "3285U1150826143045"), usar exatamente o mesmo código do QR Code
        if (labelData.code && String(labelData.code).length > 12) {
            const rawCode = String(labelData.code);
            line1 = rawCode.slice(0, -12);
            line2 = rawCode.slice(-12);
        }

        if (typeStr === 'Moedas' || typeStr === 'Moedas Miúdas') {
            // Para moedas: código centralizado na área útil da etiqueta (descontando a faixa lateral)
            const centerX = 35 + ((widthPx - 35) / 2);
            const centerY = heightPx / 2;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = 'bold 36px Arial';
            ctx.fillText(line1, centerX, centerY - 20);
            ctx.font = 'bold 24px Arial';
            ctx.fillText(line2, centerX, centerY + 20);
        } else {
            // Para demais tipos: código vertical na lateral direita
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            // Line 1: ID + User ID (closer to QR)
            ctx.save();
            ctx.translate(widthPx - 32, qrY);
            ctx.rotate(Math.PI / 2);
            ctx.font = 'bold 30px Arial';
            ctx.fillText(line1, 0, 0);
            ctx.restore();

            // Line 2: Date + Time + Seconds (near right edge)
            ctx.save();
            ctx.translate(widthPx - 10, qrY);
            ctx.rotate(Math.PI / 2);
            ctx.font = 'bold 20px Arial';
            ctx.fillText(line2, 0, 0);
            ctx.restore();
        }
        
        ctx.restore();
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        const type = String(labelData.note_type).toLowerCase();
        let valueText = '';

        if (type === '2') {
            valueText = "R$ 200,00";
        } else if (type === '5' || type === '10') {
            valueText = "R$ 300,00";
        } else if (type === 'bloco') {
            valueText = "R$ 250,00";
        } else if (type === 'moedas') {
            valueText = "R$ 50,00";
        } else if (type === 'moedas_miudas') {
            valueText = "R$ 10,00";
        }

        if (valueText) {
            ctx.font = 'bold 12px Arial';
            const textX = 35 + ((widthPx - 35) / 2);
            const valueY = qrY + qrSizePx + mmToPx(10); // 1cm below QR code
            ctx.fillText(`Esse bloco contém ${valueText}`, textX, valueY);
        }

        dataUrls.push(canvas.toDataURL('image/jpeg', 0.6));
    }

    if (printWindow) {
        let imagesHtml = dataUrls.map((url, idx) => `
            <img src="${url}" style="${idx < dataUrls.length - 1 ? 'page-break-after: always;' : ''}" />
        `).join('');

        // Clear the placeholder and write the actual content
        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>Imprimir Etiquetas</title>
                    <style>
                        @page { margin: 0; size: 57mm 57mm; }
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; padding: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.1); margin: 0 0 10px 0; width: 57mm; height: 57mm; object-fit: contain; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
                            img { border: none; box-shadow: none; margin: 0; padding: 0; width: 57mm; height: 57mm; display: block; page-break-after: always; page-break-inside: avoid; break-after: page; break-inside: avoid; }
                        }
                    </style>
                </head>
                <body>
                    ${imagesHtml}
                    <script>
                        window.onload = function() {
                            setTimeout(function() {
                                window.print();
                            }, 500);
                        };
                        
                        window.onafterprint = function() {
                            window.close();
                        };
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    }
}
const labelEditor = {
    currentLabelId: null,
    lastEventName: '', // Persistir evento entre criações
    sourceModule: 'desmontagem', // Módulo de origem: 'desmontagem' ou 'etiqueta'
    _idempotencyKey: null, // Token único por criação para prevenir duplicatas

    init() {
        // Initialize label editor and bind events
        // Existing code remains unchanged
        const form = document.getElementById('labelForm');
        form.addEventListener('submit', (e) => this.handleSubmit(e));

        // Configurar data/hora automática
        this.updateDateTime();
    },

    updateDateTime() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');

        const datetime = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
        const input = document.getElementById('generationDatetime');
        if (input) {
            input.value = datetime;
        }
    },

    openModal(labelId = null, source = 'desmontagem') {
        this.currentLabelId = labelId;
        this.sourceModule = source;
        const modal = document.getElementById('labelModal');
        const form = document.getElementById('labelForm');

        utils.hideError('labelFormError');
        form.reset();

        if (labelId) {
            document.getElementById('labelModalTitle').textContent = 'Editar Etiqueta';
            if (document.getElementById('labelQuantityGroup')) {
                document.getElementById('labelQuantityGroup').classList.add('hidden');
            }
            if (document.getElementById('labelStatusGroup')) {
                document.getElementById('labelStatusGroup').classList.remove('hidden');
            }
            this.loadLabel(labelId);
        } else {
            document.getElementById('labelModalTitle').textContent = 'Nova Etiqueta';
            if (document.getElementById('labelQuantityGroup')) {
                document.getElementById('labelQuantityGroup').classList.remove('hidden');
                document.getElementById('labelQuantity').value = '1';
            }
            if (document.getElementById('labelStatusGroup')) {
                document.getElementById('labelStatusGroup').classList.add('hidden');
            }
            this.updateDateTime();

            // Set Default: Time matches = Yes
            document.getElementById('timeYes').checked = true;
            document.getElementById('roomTimeGroup').classList.add('hidden');

            // Se abriu a partir do módulo Etiqueta, limpar vínculo residual com evento de montagem/desmontagem
            if (source === 'etiqueta') {
                this.lastEventName = '';
                this.lastEventId = null;
            }

            // Restaurar campo de evento/desmontagem com último valor
            if (this.lastEventName) {
                document.getElementById('isFirstDesmontagem').checked = true;
                document.getElementById('eventNameGroup').classList.remove('hidden');
                document.getElementById('eventName').value = this.lastEventName;
            } else {
                document.getElementById('isFirstDesmontagem').checked = false;
                document.getElementById('eventNameGroup').classList.add('hidden');
                document.getElementById('eventName').value = '';
            }
        }

        modal.classList.add('active');
        // Iniciar timer do relógio só quando modal está aberto (apenas criação: na edição preserva a data original da etiqueta)
        if (this._clockInterval) clearInterval(this._clockInterval);
        this._clockInterval = null;
        if (!labelId) {
            this._clockInterval = setInterval(() => this.updateDateTime(), 1000);
        }

        // Gerar token de idempotência único para esta criação
        if (!labelId) {
            this._idempotencyKey = crypto.randomUUID ? crypto.randomUUID() : 
                `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        } else {
            this._idempotencyKey = null; // Edição não precisa
        }
    },

    closeModal() {
        document.getElementById('labelModal').classList.remove('active');
        this.currentLabelId = null;
        // Parar timer do relógio quando modal fecha
        if (this._clockInterval) {
            clearInterval(this._clockInterval);
            this._clockInterval = null;
        }
    },

    async loadLabel(id) {
        try {
            const response = await app.apiRequest(`/api/labels/${id}`);

            if (response.ok) {
                const label = await response.json();

                // Salvar dados originais para detectar se só o status mudou
                this._originalLabel = {
                    note_type: label.note_type,
                    generation_datetime: label.generation_datetime,
                    time_matches: label.time_matches,
                    room_time: label.room_time
                };

                // Preencher form
                document.querySelector(`input[name="note_type"][value="${label.note_type}"]`).checked = true;
                document.getElementById('generationDatetime').value = label.generation_datetime.length >= 19 ? label.generation_datetime.slice(0, 19) : label.generation_datetime;
                if (document.getElementById('labelStatus')) {
                    document.getElementById('labelStatus').value = label.status || 'aguardando';
                }

                if (label.time_matches) {
                    document.getElementById('timeYes').checked = true;
                    document.getElementById('roomTimeGroup').classList.add('hidden');
                } else {
                    document.getElementById('timeNo').checked = true;
                    document.getElementById('roomTimeGroup').classList.remove('hidden');
                    if (label.room_time) {
                        // Extrair apenas a hora (HH:MM) do datetime completo
                        const roomDateTime = new Date(label.room_time);
                        const hours = String(roomDateTime.getHours()).padStart(2, '0');
                        const minutes = String(roomDateTime.getMinutes()).padStart(2, '0');
                        document.getElementById('roomTime').value = `${hours}:${minutes}`;
                    }
                }
            }
        } catch (error) {
            console.error('Erro ao carregar etiqueta:', error);
        }
    },

    toggleRoomTime(matches) {
        const roomTimeGroup = document.getElementById('roomTimeGroup');
        const roomTimeInput = document.getElementById('roomTime');

        if (matches) {
            roomTimeGroup.classList.add('hidden');
            roomTimeInput.removeAttribute('required');
        } else {
            roomTimeGroup.classList.remove('hidden');
            roomTimeInput.setAttribute('required', 'required');
        }
    },

    toggleEventName(checked) {
        const eventNameGroup = document.getElementById('eventNameGroup');
        if (checked) {
            eventNameGroup.classList.remove('hidden');
        } else {
            eventNameGroup.classList.add('hidden');
            document.getElementById('eventName').value = '';
            this.lastEventName = ''; // Parar de persistir
            this.lastEventId = null;
        }
    },

    async handleSubmit(e) {
        e.preventDefault();

        // === Proteção contra duplo clique ===
        const submitBtn = e.target.querySelector('button[type="submit"]');
        if (this._isSaving) return; // Já está salvando, ignorar
        this._isSaving = true;
        this._creationSuccess = false; // Resetar flag de sucesso
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn._originalText = submitBtn.textContent;
            submitBtn.textContent = '⏳ Gerando...';
            submitBtn.style.opacity = '0.6';
        }

        utils.hideError('labelFormError');

        // === Validação de quantidade ===
        const qtyInput = document.getElementById('labelQuantity');
        if (qtyInput && !this.currentLabelId) {
            const qtyVal = parseInt(qtyInput.value, 10);
            if (isNaN(qtyVal) || qtyVal < 1 || qtyVal > 30) {
                utils.showError('labelFormError', 'Quantidade deve ser entre 1 e 30');
                this._isSaving = false;
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = submitBtn._originalText || 'Salvar Etiqueta';
                    submitBtn.style.opacity = '';
                }
                return;
            }
        }

        const formData = new FormData(e.target);
        const noteType = formData.get('note_type');
        // Se o usuário não escolher, assume "sim" (timeMatches = true)
        const timeMatches = formData.get('time_matches') ? formData.get('time_matches') === 'true' : true;
        const generationDatetime = document.getElementById('generationDatetime').value;
        const roomTimeInput = document.getElementById('roomTime').value || null;

        // Se o horário não condiz, combinar a data de geração com a hora informada
        let roomTime = null;
        if (!timeMatches && roomTimeInput) {
            const genDate = new Date(generationDatetime);
            const [hours, minutes] = roomTimeInput.split(':');
            genDate.setHours(parseInt(hours, 10));
            genDate.setMinutes(parseInt(minutes, 10));
            genDate.setSeconds(0);

            // Formatar para datetime-local format (YYYY-MM-DDTHH:MM)
            const year = genDate.getFullYear();
            const month = String(genDate.getMonth() + 1).padStart(2, '0');
            const day = String(genDate.getDate()).padStart(2, '0');
            const hrs = String(genDate.getHours()).padStart(2, '0');
            const mins = String(genDate.getMinutes()).padStart(2, '0');
            roomTime = `${year}-${month}-${day}T${hrs}:${mins}`;
        }

        const chosenEventName = document.getElementById('isFirstDesmontagem').checked
            ? (document.getElementById('eventName').value.trim() || null)
            : null;
        // Só manter lastEventId se o nome do evento não foi alterado manualmente pelo usuário
        const chosenEventId = (chosenEventName && this.lastEventId && (!this.lastEventName || chosenEventName.toLowerCase() === this.lastEventName.trim().toLowerCase()))
            ? this.lastEventId
            : null;

        const data = {
            note_type: noteType,
            generation_datetime: generationDatetime,
            time_matches: timeMatches,
            room_time: roomTime,
            event_name: chosenEventName,
            event_id: chosenEventId,
            quantity: formData.get('quantity') || 1,
            source: this.sourceModule,
            idempotency_key: this._idempotencyKey || null
        };

        if (this.currentLabelId && formData.get('status')) {
            data.status = formData.get('status');
        }

        // Detectar se dados físicos da etiqueta mudaram (não apenas status)
        this._labelDataChanged = false;
        if (this.currentLabelId && this._originalLabel) {
            const orig = this._originalLabel;
            if (data.note_type !== orig.note_type ||
                data.generation_datetime !== (orig.generation_datetime || '').slice(0, 19) ||
                data.time_matches !== orig.time_matches ||
                data.room_time !== orig.room_time) {
                this._labelDataChanged = true;
            }
        }

        try {
            let response;

            if (this.currentLabelId) {
                // Atualizar
                response = await app.apiRequest(`/api/labels/${this.currentLabelId}`, {
                    method: 'PUT',
                    body: JSON.stringify(data)
                });
            } else {
                // Criar
                response = await app.apiRequest('/api/labels', {
                    method: 'POST',
                    body: JSON.stringify(data)
                });
            }

            if (response.ok) {
                // Salvar o ID antes de fechar o modal (closeModal zera currentLabelId)
                const wasEditing = this.currentLabelId;

                // Persistir evento para próxima etiqueta
                if (!wasEditing && data.event_name) {
                    this.lastEventName = data.event_name;
                } else if (!wasEditing && !data.event_name) {
                    // Se criou sem evento, limpar persistência
                    this.lastEventName = '';
                }

                this.closeModal();

                // Ler resposta do servidor
                const responseData = await response.json();

                let goalReached = false;

                if (wasEditing) {
                    // Edição (PUT) — não reimprimir etiqueta ao editar (mudança de status, etc.)
                    // Para reimprimir, o usuário pode usar o botão de impressão dedicado
                } else {
                    // Criação (POST) â€” responseData.labels contém lita gerada
                    if (responseData.labels && responseData.labels.length > 0) {
                        printLabel(responseData.labels);
                        // Auto-injetar na desmontagem ou montagem, se aplicável
                        if (this.sourceModule === 'desmontagem' && typeof desmontagem !== 'undefined' && desmontagem.isScanning) {
                            responseData.labels.forEach(lbl => {
                                if (!desmontagem.scannedLabels.some(l => l.id === lbl.id)) {
                                    lbl._isNewManual = true;
                                    desmontagem.scannedLabels.unshift(lbl);
                                    desmontagem.totalValue += dashboard.getLabelValue(lbl.note_type);
                                }
                            });
                            desmontagem.playBeep();
                            goalReached = desmontagem.updateTable() || goalReached;
                        } else if (this.sourceModule === 'montagem' && typeof montagem !== 'undefined' && montagem.isScanning) {
                            responseData.labels.forEach(lbl => {
                                if (!montagem.scannedLabels.some(l => String(l.id) === String(lbl.id))) {
                                    lbl._isNewManual = true;
                                    lbl.box = montagem.boxCount + 1; // Atribuir à caixa aberta
                                    lbl.scannedByQR = false;
                                    lbl.scannedAt = new Date().toLocaleString('pt-BR');
                                    montagem.scannedLabels.unshift(lbl);
                                    montagem.totalValue += dashboard.getLabelValue(lbl.note_type);
                                }
                            });
                            montagem.playBeep();
                            montagem.updateTable();
                            // Mostrar modal de contagem de tipo para a última etiqueta criada
                            const lastLabel = responseData.labels[responseData.labels.length - 1];
                            if (lastLabel) {
                                montagem.showBlockPopup(lastLabel);
                                montagem.checkMetaAfterScan(lastLabel.note_type);
                            }
                        }
                    } else if (responseData.label) {
                        printLabel(responseData.label);
                        // Auto-injetar na desmontagem ou montagem, se aplicável
                        if (this.sourceModule === 'desmontagem' && typeof desmontagem !== 'undefined' && desmontagem.isScanning) {
                            if (!desmontagem.scannedLabels.some(l => l.id === responseData.label.id)) {
                                responseData.label._isNewManual = true;
                                desmontagem.scannedLabels.unshift(responseData.label);
                                desmontagem.totalValue += dashboard.getLabelValue(responseData.label.note_type);
                                desmontagem.playBeep();
                                goalReached = desmontagem.updateTable() || goalReached;
                            }
                        } else if (this.sourceModule === 'montagem' && typeof montagem !== 'undefined' && montagem.isScanning) {
                            if (!montagem.scannedLabels.some(l => String(l.id) === String(responseData.label.id))) {
                                responseData.label._isNewManual = true;
                                responseData.label.box = montagem.boxCount + 1; // Atribuir à caixa aberta
                                responseData.label.scannedByQR = false;
                                responseData.label.scannedAt = new Date().toLocaleString('pt-BR');
                                montagem.scannedLabels.unshift(responseData.label);
                                montagem.totalValue += dashboard.getLabelValue(responseData.label.note_type);
                                montagem.playTypeBeep(responseData.label.note_type);
                                montagem.showBlockPopup(responseData.label);
                                montagem.updateTable();
                                montagem.checkMetaAfterScan(responseData.label.note_type);
                            }
                        }
                    }
                }

                if (typeof dashboard !== 'undefined' && document.getElementById('labelsTableBody')) {
                    dashboard.loadLabels();
                }
                // Se o módulo etiqueta está carregado, recarregar também
                if (typeof etiquetaModule !== 'undefined') {
                    etiquetaModule.loadLabels();
                }

                // Perguntar se deseja criar outra etiqueta (apenas se não for edição e não tiver atingido a meta financeira da desmontagem)
                if (!wasEditing && !goalReached) {
                    this._creationSuccess = true; // Marcar sucesso para não resetar _isSaving no finally
                    setTimeout(() => {
                        if (confirm('Etiqueta criada com sucesso!\n\nDeseja criar outra etiqueta?')) {
                            this._isSaving = false; // Resetar antes de abrir novo modal
                            this.openModal(null, this.sourceModule || 'desmontagem');
                        } else {
                            this._isSaving = false; // Resetar quando usuário recusa
                        }
                    }, 300);
                } else {
                    this._isSaving = false; // Resetar para edições ou quando meta atingida
                }
            } else {
                const errorData = await response.json();
                // Mensagem especial para duplicatas e cooldown
                if (response.status === 409) {
                    utils.showError('labelFormError', '⚠️ Esta etiqueta já foi criada. Verifique a lista.');
                } else if (response.status === 429) {
                    utils.showError('labelFormError', errorData.error || 'Aguarde alguns segundos antes de criar outra.');
                } else {
                    utils.showError('labelFormError', errorData.error || 'Erro ao salvar etiqueta');
                }
            }
        } catch (error) {
            console.error('Erro ao salvar etiqueta:', error);
            utils.showError('labelFormError', 'Erro ao conectar com o servidor');
        } finally {
            // === Desbloquear botão (apenas se modal ainda está aberto) ===
            // NÃO resetar _isSaving aqui — será resetado após o confirm dialog
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = submitBtn._originalText || 'Salvar Etiqueta';
                submitBtn.style.opacity = '';
            }
            // Resetar _isSaving somente se não houve sucesso (erro no try/catch)
            // Para criação com sucesso, o reset acontece após o confirm dialog
            if (!this._creationSuccess) {
                this._isSaving = false;
            }
        }
    },

    async printLabel(labelData) {
        await printLabel(labelData);
    }
};

// Inicializar
document.addEventListener('DOMContentLoaded', () => {
    labelEditor.init();
});
