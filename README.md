# 🏷️ Sistema de Etiquetas LM Core

Sistema completo de gerenciamento e controle de notas/valores com autenticação, controle de acesso por perfis, logs de auditoria e verificação de horário.

## 📋 Características

### Funcionalidades Principais
- ✅ **Sistema de Login** com autenticação JWT
- ✅ **Dois níveis de acesso**: Master e Editor
- ✅ **Gerenciamento de Etiquetas** com tipo de nota (2, 5, 10, bloco)
- ✅ **Verificação de Horário** com opção de correção
- ✅ **Logs de Auditoria** completos (apenas Master)
- ✅ **Gerenciamento de Usuários** (apenas Master)
- ✅ **Interface Moderna** com design dark theme

### Permissões

**👑 Master:**
- Criar, editar e deletar etiquetas
- Gerenciar usuários (criar, deletar)
- Visualizar logs de auditoria
- Acesso completo ao sistema

**✏️ Editor:**
- Criar e editar etiquetas
- Visualizar etiquetas
- Sem acesso a logs ou gerenciamento de usuários

### Campos da Etiqueta

Cada etiqueta contém:
1. **Usuário** - Preenchido automaticamente
2. **Tipo de Nota** - 2, 5, 10 ou bloco
3. **Data/Hora de Geração** - Capturada automaticamente
4. **Verificação** - "Horário condiz com relógio da sala?"
5. **Horário da Sala** - Campo condicional (aparece se horário não condiz)

## 🚀 Como Executar

### Pré-requisitos
- Node.js versão 14 ou superior
- npm (geralmente vem com Node.js)

### Instalação

1. **Instalar dependências:**
```bash
npm install
```

2. **Iniciar o servidor:**
```bash
npm start
```

3. **Acessar o sistema:**
```
http://localhost:3000
```

### Credenciais Padrão

Na primeira execução, um usuário Master é criado automaticamente:

- **Usuário:** `admin`
- **Senha:** `admin123`

⚠️ **IMPORTANTE:** Após o primeiro login, crie um novo usuário Master e delete o usuário padrão por segurança.

## 📁 Estrutura do Projeto

```
etiqueta-core/
├── server.js                 # Servidor Express principal
├── database.js               # Configuração e schemas do SQLite
├── auth.js                   # Sistema de autenticação JWT
├── routes/                   # Rotas da API
│   ├── auth.routes.js       # Login e autenticação
│   ├── users.routes.js      # Gerenciamento de usuários
│   ├── labels.routes.js     # CRUD de etiquetas
│   └── logs.routes.js       # Logs de auditoria
├── public/                   # Frontend
│   ├── index.html           # HTML principal
│   ├── styles/
│   │   └── main.css         # Estilos modernos
│   └── js/
│       ├── app.js           # Lógica principal
│       └── components/      # Componentes JavaScript
│           ├── login.js
│           ├── dashboard.js
│           ├── labelEditor.js
│           ├── userManagement.js
│           └── auditLogs.js
├── package.json
└── README.md
```

## 🔌 API Endpoints

### Autenticação
- `POST /api/auth/login` - Login
- `GET /api/auth/verify` - Verificar token

### Usuários (Master apenas)
- `GET /api/users` - Listar usuários
- `POST /api/users` - Criar usuário
- `DELETE /api/users/:id` - Deletar usuário

### Etiquetas
- `GET /api/labels` - Listar etiquetas (com filtros opcionais)
- `GET /api/labels/:id` - Buscar etiqueta por ID
- `POST /api/labels` - Criar etiqueta
- `PUT /api/labels/:id` - Editar etiqueta
- `DELETE /api/labels/:id` - Deletar etiqueta (Master apenas)

### Logs (Master apenas)
- `GET /api/logs` - Listar logs de auditoria (com filtros opcionais)

## 💾 Banco de Dados

O sistema utiliza **SQLite** com três tabelas principais:

1. **users** - Usuários do sistema
2. **labels** - Etiquetas cadastradas
3. **audit_logs** - Registros de auditoria

O arquivo do banco de dados (`database.sqlite`) é criado automaticamente na primeira execução.

## 🎨 Interface

- **Design moderno** com gradientes e animações suaves
- **Dark theme** para melhor visualização
- **Responsivo** - funciona em desktop e mobile
- **Filtros avançados** para etiquetas e logs
- **Badges coloridos** para identificação de roles

## 🔒 Segurança

- Senhas criptografadas com **bcrypt**
- Autenticação via **JWT** (JSON Web Tokens)
- Controle de acesso baseado em roles
- Proteção de rotas sensíveis
- Logs de auditoria de todas as ações

## 📊 Logs de Auditoria

O sistema registra automaticamente:
- ✅ Todos os logins
- ✅ Criação de etiquetas
- ✅ Edição de etiquetas
- ✅ Deleção de etiquetas
- ✅ Criação de usuários
- ✅ Deleção de usuários

Cada log contém:
- Data/hora da ação
- Usuário responsável
- Tipo de ação
- Entidade afetada
- Detalhes das alterações

## 🛠️ Tecnologias Utilizadas

### Backend
- **Node.js** - Runtime JavaScript
- **Express** - Framework web
- **SQLite3** - Banco de dados
- **bcrypt** - Criptografia de senhas
- **jsonwebtoken** - Autenticação JWT
- **cors** - Cross-origin resource sharing
- **body-parser** - Parser de requisições

### Frontend
- **HTML5** - Estrutura
- **CSS3** - Estilos modernos
- **JavaScript (Vanilla)** - Lógica da aplicação
- **Google Fonts (Inter)** - Tipografia

## 📝 Notas de Desenvolvimento

- O servidor roda na porta **3000** por padrão
- Use `PORT` como variável de ambiente para mudar a porta
- O banco de dados é criado automaticamente no primeiro uso
- Logs são limitados a 500 registros por consulta

## 🤝 Suporte

Para dúvidas ou problemas:
1. Verifique se todas as dependências foram instaladas
2. Certifique-se de que a porta 3000 está disponível
3. Verifique os logs no console do servidor

---

**Desenvolvido para controle eficiente de notas/valores com rastreabilidade completa** 🏷️✨
