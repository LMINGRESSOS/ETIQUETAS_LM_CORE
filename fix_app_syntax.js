const fs = require('fs');
let content = fs.readFileSync('firebase/public/js/app.js', 'utf8');

const target = `            } else {
                clientesModule.loadClients();
            }


// Utilitários`;

const replacement = `            } else {
                clientesModule.loadClients();
            }
        } else if (viewName === 'users') {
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

// To avoid CRLF mismatch, normalize lines:
content = content.replace(/\r\n/g, '\n');
const normalizedTarget = target.replace(/\r\n/g, '\n');

if (content.includes(normalizedTarget)) {
    content = content.replace(normalizedTarget, replacement);
    fs.writeFileSync('firebase/public/js/app.js', content);
    console.log("Patched app.js successfully.");
} else {
    console.error("Target not found!");
}
