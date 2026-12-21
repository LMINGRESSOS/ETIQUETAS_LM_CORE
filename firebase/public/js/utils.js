// utils.js — Extensão do objeto utils definido em app.js
// Adiciona funções utilitárias adicionais ao objeto global `utils`

// Debounce genérico para performance
utils.debounce = function(fn, delay = 300) {
    let timer;
    return function(...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
};

// Criar debounced versions para search handlers
window._debouncedHandlers = {};
function debouncedCall(key, fn, delay) {
    if (!window._debouncedHandlers[key]) {
        window._debouncedHandlers[key] = utils.debounce(fn, delay || 300);
    }
    window._debouncedHandlers[key]();
}

utils.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
};

utils.showToast = function(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.style.position = 'fixed';
        container.style.bottom = '20px';
        container.style.right = '20px';
        container.style.zIndex = '9999';
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '10px';
        document.body.appendChild(container);
    }
    
    const toast = document.createElement('div');
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '4px';
    toast.style.color = '#fff';
    toast.style.fontWeight = 'bold';
    toast.style.boxShadow = '0 2px 5px rgba(0,0,0,0.2)';
    toast.style.transition = 'opacity 0.3s ease';
    
    if (type === 'success') toast.style.backgroundColor = 'var(--success-color, #28a745)';
    else if (type === 'error') toast.style.backgroundColor = 'var(--error-color, #dc3545)';
    else if (type === 'warning') toast.style.backgroundColor = 'var(--warning-color, #ffc107)';
    else toast.style.backgroundColor = 'var(--primary-color, #007bff)';
    
    toast.textContent = message;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

utils.drawEventName = function(ctx, text, widthPx, heightPx, yPosition) {
    let fontSize = 22;
    let line1 = '', line2 = '';
    
    while (fontSize >= 12) {
        ctx.font = `bold ${fontSize}px Arial`;
        let words = (text || "Evento Não Definido").split(' ');
        line1 = '';
        line2 = '';
        
        for (let i = 0; i < words.length; i++) {
            if (ctx.measureText(line1 + words[i] + ' ').width <= widthPx - 8 && line2 === '') {
                line1 += words[i] + ' ';
            } else {
                line2 += words[i] + ' ';
            }
        }
        
        if (line2.trim().length === 0) {
            if (ctx.measureText(line1.trim()).width <= widthPx - 8) {
                break;
            }
        } else {
            if (ctx.measureText(line2.trim()).width <= widthPx - 8) {
                break;
            }
        }
        
        fontSize -= 2;
    }
    
    ctx.font = `bold ${fontSize}px Arial`;
    if (line2.trim().length > 0) {
        ctx.fillText(line1.trim(), widthPx / 2, yPosition - (heightPx * 0.08));
        ctx.fillText(line2.trim().substring(0, 30), widthPx / 2, yPosition + (heightPx * 0.06));
    } else {
        ctx.fillText(line1.trim(), widthPx / 2, yPosition);
    }
};

/**
 * renderManagerSelector - Campo de busca com tags para seleção múltipla de gerentes
 * @param {string} containerId - ID do container div
 * @param {Array} selectedIds - IDs dos gerentes já selecionados
 * @param {Function} onChangeCallback - Callback chamado quando a seleção muda
 */
utils.renderManagerSelector = function(containerId, selectedIds = [], onChangeCallback, customManagers = null) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    if (typeof selectedIds === 'string') {
        try {
            selectedIds = JSON.parse(selectedIds);
        } catch(e) {
            selectedIds = [];
        }
    }
    if (!Array.isArray(selectedIds)) selectedIds = [];

    // Armazena no DOM os IDs atuais
    container.dataset.selectedIds = JSON.stringify(selectedIds);
    
    // Função para obter os valores
    container.getSelectedIds = function() {
        return JSON.parse(this.dataset.selectedIds || '[]');
    };

    container.innerHTML = '';
    container.style.position = 'relative';
    container.style.display = 'flex';
    container.style.flexWrap = 'wrap';
    container.style.gap = '4px';
    container.style.padding = '4px';
    container.style.border = '1px solid var(--border-color)';
    container.style.borderRadius = '4px';
    container.style.background = 'var(--bg-input, var(--bg-tertiary, #171717))';
    container.style.alignItems = 'center';
    container.style.minHeight = '32px';

    const managers = customManagers || window._activeManagers || [];
    
    // Renderiza chips/tags
    selectedIds.forEach(id => {
        const m = managers.find(x => String(x.id) === String(id));
        if (!m) return;
        
        const chip = document.createElement('div');
        chip.style.display = 'flex';
        chip.style.alignItems = 'center';
        chip.style.background = 'var(--primary)';
        chip.style.color = '#fff';
        chip.style.padding = '2px 8px';
        chip.style.borderRadius = '12px';
        chip.style.fontSize = '0.8rem';
        
        const nameSpan = document.createElement('span');
        nameSpan.textContent = m.name;
        
        const removeBtn = document.createElement('span');
        removeBtn.innerHTML = '&times;';
        removeBtn.style.marginLeft = '6px';
        removeBtn.style.cursor = 'pointer';
        removeBtn.style.fontWeight = 'bold';
        
        removeBtn.onclick = (e) => {
            e.stopPropagation();
            const current = container.getSelectedIds();
            const next = current.filter(x => String(x) !== String(id));
            utils.renderManagerSelector(containerId, next, onChangeCallback, customManagers);
            if (onChangeCallback) onChangeCallback(next);
        };
        
        chip.appendChild(nameSpan);
        chip.appendChild(removeBtn);
        container.appendChild(chip);
    });

    // Input de busca
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = selectedIds.length === 0 ? 'Buscar gerente...' : '';
    input.style.border = 'none';
    input.style.outline = 'none';
    input.style.background = 'transparent';
    input.style.flex = '1';
    input.style.minWidth = '120px';
    input.style.fontSize = '0.85rem';
    input.style.color = 'var(--text-primary, #fff)';
    input.setAttribute('autocomplete', 'off');
    container.appendChild(input);

    // Dropdown
    const dropdown = document.createElement('div');
    dropdown.style.position = 'absolute';
    dropdown.style.top = '100%';
    dropdown.style.left = '0';
    dropdown.style.right = '0';
    dropdown.style.maxHeight = '150px';
    dropdown.style.overflowY = 'auto';
    dropdown.style.background = 'var(--bg-card, #fff)';
    dropdown.style.border = '1px solid var(--border-color)';
    dropdown.style.borderRadius = '4px';
    dropdown.style.boxShadow = '0 4px 8px rgba(0,0,0,0.1)';
    dropdown.style.zIndex = '1000';
    dropdown.style.display = 'none';
    container.appendChild(dropdown);

    const filterDropdown = () => {
        const term = input.value.trim().toLowerCase();
        dropdown.innerHTML = '';
        
        const unselected = managers.filter(m => !container.getSelectedIds().some(sid => String(sid) === String(m.id)));
        const filtered = unselected.filter(m => m.name.toLowerCase().includes(term));
        
        if (filtered.length === 0) {
            const noRes = document.createElement('div');
            noRes.textContent = 'Nenhum gerente encontrado';
            noRes.style.padding = '8px';
            noRes.style.color = 'var(--text-muted)';
            noRes.style.fontSize = '0.85rem';
            
            const exactTerm = input.value.trim();
            if (exactTerm) {
                const addBtn = document.createElement('button');
                addBtn.type = 'button';
                addBtn.className = 'btn btn-primary';
                addBtn.style.padding = '4px 8px';
                addBtn.style.fontSize = '0.75rem';
                addBtn.style.marginTop = '6px';
                addBtn.style.display = 'block';
                addBtn.style.width = '100%';
                addBtn.textContent = '+ Adicionar "' + exactTerm + '"';
                
                addBtn.onmousedown = async (e) => {
                    e.preventDefault();
                    addBtn.disabled = true;
                    addBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
                    
                    try {
                        const response = await app.apiRequest('/api/blacklist/managers', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ name: exactTerm })
                        });
                        const res = await response.json();
                        
                        if (res && res.id) {
                            if (typeof blacklist !== 'undefined' && typeof blacklist.loadManagers === 'function') {
                                await blacklist.loadManagers();
                            } else {
                                window._activeManagers = window._activeManagers || [];
                                window._activeManagers.push(res);
                            }
                            
                            // Adicionar à lista custom se estiver sendo usada
                            if (customManagers && Array.isArray(customManagers)) {
                                customManagers.push(res);
                            }
                            
                            const current = container.getSelectedIds();
                            current.push(res.id);
                            utils.renderManagerSelector(containerId, current, onChangeCallback, customManagers);
                            if (onChangeCallback) onChangeCallback(current);
                            
                            setTimeout(() => {
                                const c = document.getElementById(containerId);
                                if (c) {
                                    const newInput = c.querySelector('input');
                                    if (newInput) newInput.focus();
                                }
                            }, 10);
                        }
                    } catch(err) {
                        alert('Erro ao adicionar gerente: ' + err.message);
                        addBtn.disabled = false;
                        addBtn.textContent = '+ Adicionar "' + exactTerm + '"';
                    }
                };
                
                noRes.appendChild(document.createElement('br'));
                noRes.appendChild(addBtn);
            }
            
            dropdown.appendChild(noRes);
        } else {
            filtered.forEach(m => {
                const item = document.createElement('div');
                item.textContent = m.name;
                item.style.padding = '8px';
                item.style.cursor = 'pointer';
                item.style.fontSize = '0.85rem';
                item.style.borderBottom = '1px solid var(--border-color)';
                
                item.onmouseover = () => item.style.background = 'var(--bg-hover, #f0f0f0)';
                item.onmouseout = () => item.style.background = 'transparent';
                
                item.onmousedown = (e) => {
                    e.preventDefault();
                    const current = container.getSelectedIds();
                    current.push(m.id);
                    utils.renderManagerSelector(containerId, current, onChangeCallback, customManagers);
                    if (onChangeCallback) onChangeCallback(current);
                    
                    setTimeout(() => {
                        const c = document.getElementById(containerId);
                        if (c) {
                            const newInput = c.querySelector('input');
                            if (newInput) newInput.focus();
                        }
                    }, 10);
                };
                
                dropdown.appendChild(item);
            });
        }
    };

    input.onfocus = () => {
        filterDropdown();
        dropdown.style.display = 'block';
    };
    
    input.onblur = () => {
        setTimeout(() => { dropdown.style.display = 'none'; }, 150);
    };
    
    input.oninput = () => {
        filterDropdown();
        dropdown.style.display = 'block';
    };

    input.onkeydown = (e) => {
        if (e.key === 'Enter') {
            const term = input.value.trim().toLowerCase();
            if (!term) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            const unselected = managers.filter(m => !container.getSelectedIds().some(sid => String(sid) === String(m.id)));
            const filtered = unselected.filter(m => m.name.toLowerCase().includes(term));
            if (filtered.length > 0) {
                const current = container.getSelectedIds();
                current.push(filtered[0].id);
                utils.renderManagerSelector(containerId, current, onChangeCallback, customManagers);
                if (onChangeCallback) onChangeCallback(current);
                setTimeout(() => {
                    const c = document.getElementById(containerId);
                    if (c) {
                        const newInput = c.querySelector('input');
                        if (newInput) newInput.focus();
                    }
                }, 10);
            }
        }
    };
};

// Add generateUUID
utils.generateUUID = function() { return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) { var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16); }); };

// Configuracao centralizada e padronizada de Tipos de Nota / Moeda
utils.NOTE_TYPES_CONFIG = {
    '2':             { key: 'tipo_2',             label: 'Tipo 2',        value: 200, color: '#3498db', textColor: '#3498db' },
    '5':             { key: 'tipo_5',             label: 'Tipo 5',        value: 300, color: '#9b59b6', textColor: '#9b59b6' },
    '10':            { key: 'tipo_10',            label: 'Tipo 10',       value: 300, color: '#722f37', textColor: '#c0545e' },
    'bloco':         { key: 'tipo_bloco',         label: 'Bloco',         value: 250, color: '#e67e22', textColor: '#e67e22' },
    'moedas':        { key: 'tipo_moedas',        label: 'Moedas',        value: 50,  color: '#f1c40f', textColor: '#f1c40f' },
    'moedas_miudas': { key: 'tipo_moedas_miudas', label: 'Moedas Miúdas', value: 10,  color: '#2ecc71', textColor: '#2ecc71' }
};

utils.getLabelValue = function(type) {
    if (!type) return 0;
    const normalized = String(type).toLowerCase().trim();
    if (normalized === 'moeda') return 50;
    if (normalized === 'moedas miudas') return 10;
    return utils.NOTE_TYPES_CONFIG[normalized] ? utils.NOTE_TYPES_CONFIG[normalized].value : 0;
};

utils.formatCurrency = function(value) {
    return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

utils.escapeHtml = function(text) {
    if (typeof app !== 'undefined' && typeof app.escapeHtml === 'function') {
        return app.escapeHtml(text);
    }
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

utils.formatNumberBr = function(num) {
    const n = Number(num) || 0;
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

utils.parseAmountValue = function(str) {
    if (typeof str === 'number') return isNaN(str) ? 0 : str;
    if (!str) return 0;
    const cleaned = String(str).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
    const val = parseFloat(cleaned);
    return isNaN(val) ? 0 : val;
};
