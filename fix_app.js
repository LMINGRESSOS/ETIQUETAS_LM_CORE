const fs = require('fs');
let content = fs.readFileSync('firebase/public/js/app.js', 'utf8');

const regex = /\} else if \(viewName === 'users'\) \{[\s\S]*?\/\/ Utilitários/g;
const replacement = `} else if (viewName === 'users') {
            userManagement.loadUsers();
        } else if (viewName === 'logs') {
            auditLogs.loadLogs();
        }
    },

    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) {
            sidebar.classList.toggle('collapsed');
        }
    },

    async apiRequest(url, options = {}) {
        const defaultOptions = {
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': \`Bearer \${this.token}\`
            }
        };

        const mergedOptions = {
            ...defaultOptions,
            ...options,
            headers: { ...defaultOptions.headers, ...options.headers }
        };

        const response = await fetch(url, mergedOptions);

        if (response.status === 401) {
            this.logout();
            throw new Error('Sessão expirada');
        }

        return response;
    },

    async copyToClipboard(text) {
        return utils.copyToClipboard(text);
    }
};


// Utilitários`;

content = content.replace(regex, replacement);
fs.writeFileSync('firebase/public/js/app.js', content);
console.log("Patched app.js successfully.");
