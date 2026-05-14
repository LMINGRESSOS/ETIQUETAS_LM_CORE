// utils.js — Extensão do objeto utils definido em app.js
// Adiciona funções utilitárias adicionais ao objeto global `utils`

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
