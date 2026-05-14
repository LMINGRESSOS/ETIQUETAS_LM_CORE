const fs = require('fs');
let c = fs.readFileSync('public/js/app.js', 'utf8');

c = c.replace(/} else \{\r?\n\s*document\.querySelectorAll\('\.view-content'\)/, 
`} else {
            usersTab.classList.add('hidden');
            logsTab.classList.add('hidden');
            document.getElementById('filterUserContainer').classList.add('hidden');
        }

        if (this.user.role === 'master') {
            dashboard.loadUsersForFilter();
            etiquetaModule.loadUsersForFilter();
        }
        
        // Mudar para a aba Blocagem por padrão ao logar
        this.switchTab('blocagem');

        // Iniciar alerta de blocagem
        this.startBlocagemAlert();
    },

    switchTab(viewName) {
        document.querySelectorAll('.nav-item').forEach(tab => tab.classList.remove('active'));
        document.querySelector(\`.nav-item[data-view="\${viewName}"]\`).classList.add('active');
        document.querySelectorAll('.view-content')`);

fs.writeFileSync('public/js/app.js', c);
console.log("Fixed!");
