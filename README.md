# 🚀 ERP SySilveira v2.0 - Distribuidora & Mercadinho

Bem-vindo ao **ERP SySilveira v2.0**! Este é um sistema moderno de Ponto de Venda (PDV) e Controle de Estoque otimizado para o modelo de negócios integrado (Distribuidora de Bebidas e Mercadinho físico). 

O sistema foi desenhado para rodar localmente no seu computador (Zorin OS/Linux) para desenvolvimento e testes, bem como na nuvem de forma gratuita utilizando **Vercel** (Frontend), **Render** (Backend) e **Neon** (Banco de dados PostgreSQL Serverless).

---

## ✨ Novidades da Versão 2.0

### 🏦 1. Controle de Caixa e Gaveta de Turnos
* **Fechamento e Conciliação**: Sistema de abertura com saldo de troco inicial, cálculo automático de faturamento esperado, inserção do saldo físico real e exibição detalhada de quebras ou sobras (`Batido`, `Falta R$` ou `Sobra R$`).
* **Bloqueio de Vendas Comerciais**: O PDV agora exige um caixa aberto para registrar qualquer venda comercial. 
* **Transferências do Mercadinho Isentas**: Movimentações para o Mercadinho (com valor R$ 0,00) são isentas de caixa e podem ser feitas a qualquer momento.

### 📦 2. Entrada de Estoque por XML NFe e Manual
* **Leitor de XML Inteligente**: Upload direto do arquivo XML da Nota Fiscal. O sistema realiza o parsing no navegador via `DOMParser` e extrai código do fornecedor, SKUs, nomes, quantidades e custo dos fardos.
* **Associação Interativa de Produtos**: Se o produto da nota não tiver um correspondente idêntico de SKU ou Nome cadastrado no ERP, o operador pode associar manualmente o item da nota fiscal a qualquer produto existente do banco de dados através de um dropdown dinâmico antes de confirmar a entrada!
* **Custo Médio Ponderado**: O backend calcula automaticamente o preço de custo unitário e atualiza o custo médio ponderado da mercadoria no estoque em cada reposição.

### 🔄 3. Desmembramento Automático de Fardos
* **POS Inteligente**: Ao efetuar uma venda em unidades (loose units) em que o estoque avulso seja insuficiente, o sistema intercepta a transação e calcula matematicamente quantos fardos de estoque precisam ser fisicamente abertos.
* **Histórico de Auditoria**: Registra um log de movimentação de estoque (`StockMovement`) explicativo: *"Desmembramento Automático: X Fardo(s) aberto(s) para atender venda."* para rastreabilidade total do operador e administrador.

### 📊 4. Dashboard Visual Avançado (Recharts)
* **Gráfico de Faturamento**: Tendência de crescimento financeiro comercial nos últimos 7 dias.
* **Gráfico de Operações (Vendas vs. Envios)**: Compara a quantidade de vendas comerciais reais com as transferências internas de valor R$ 0,00 enviadas ao mercadinho.
* **Alertas de Estoque Crítico**: Indicadores de progresso visual coloridos para produtos com estoque igual ou menor que 15 unidades avulsas.

---

## 🛠️ Tecnologias Utilizadas

* **Frontend**: React, React Router, Vite, Axios, Lucide Icons, Recharts (Gráficos).
* **Backend**: Node.js, Express, Sequelize (ORM), PostgreSQL (`pg`), JWT para autenticação segura.
* **Banco de Dados**: PostgreSQL Serverless (Neon) e PostgreSQL local (Zorin OS).

---

## 💻 Configuração do Ambiente de Desenvolvimento (Local)

### 1. Requisitos
* Node.js v18 ou superior instalado.
* Git.

### 2. Configurando o Backend
1. Navegue até a pasta `backend`:
   ```bash
   cd backend
   ```
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Crie e configure o arquivo `.env` (duplique o `.env.example` se necessário):
   * **Para testar com o Banco Local no Zorin OS:**
     ```ini
     PORT=3333
     DB_HOST=localhost
     DB_PORT=5432
     DB_USER=local_owner
     DB_PASS=sua_senha_aqui
     DB_NAME=neondb_local
     JWT_SECRET=s3cr3t_p@ssw0rd
     FRONTEND_URL=http://localhost:5173
     ```
   * **Para testar com o Banco Cloud do Neon:**
     Configure os campos de host, user e pass com a string do Neon obtida no painel de controle.
4. Execute as migrations caso seja um banco novo:
   ```bash
   npm run setup
   ```
5. Inicie o servidor em modo de desenvolvimento:
   ```bash
   npm run dev
   ```
   *(O backend rodará em `http://localhost:3333`)*

### 3. Configurando o Frontend
1. Navegue até a pasta `frontend`:
   ```bash
   cd ../frontend
   ```
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Crie o arquivo `.env` e configure o endpoint da API:
   ```ini
   VITE_API_URL=http://localhost:3333
   ```
4. Inicie o servidor de desenvolvimento do Vite:
   ```bash
   npm run dev
   ```
   *(O frontend rodará em `http://localhost:5173`)*

---

## ☁️ Guia de Publicação (Produção)

### 1. Criando a Versão no Git (Branch Isolada)
Sempre envie as alterações em uma ramificação separada (como a `v2.0`) para manter a segurança do sistema estável atual (`main`):
```bash
git checkout -b v2.0
git add .
git commit -m "release: ERP SySilveira Versão 2.0"
git push origin v2.0
```

### 2. Publicação do Backend no Render
No painel do Render, configure as seguintes variáveis em **Environment** para que o servidor se conecte ao Neon na nuvem:
* `DB_HOST` = `seu-servidor-neon.neon.tech`
* `DB_PORT` = `5432`
* `DB_USER` = `neondb_owner`
* `DB_PASS` = `sua-senha-neon`
* `DB_NAME` = `neondb`
* `PORT` = `3333`
* `JWT_SECRET` = `chave-segura-e-secreta`
* `FRONTEND_URL` = `https://seu-app.vercel.app` *(Link final do Vercel)*

*O comando de start no Render deve ser:* `npm start` *(ou `node src/index.js`)*.

### 3. Publicação do Frontend no Vercel
No painel do Vercel, nas **Environment Variables** do projeto, configure:
* `VITE_API_URL` = `https://seu-backend.onrender.com` *(Link final do Render)*

---

## 💾 Clonando o Banco de dados para Teste Offline no Zorin OS

Se quiser fazer o download dos dados da nuvem para rodar totalmente offline no seu computador local:

1. Baixe o backup do banco de dados do Neon:
   ```bash
   pg_dump "SUA_URL_DE_CONEXAO_DO_NEON" > backup_neon.sql
   ```
2. Crie o banco e usuário localmente no PostgreSQL do Zorin OS:
   ```bash
   sudo -u postgres psql -c "CREATE DATABASE neondb_local;"
   sudo -u postgres psql -c "CREATE USER local_owner WITH PASSWORD 'sua_senha';"
   sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE neondb_local TO local_owner;"
   ```
3. Importe os dados para o banco local:
   ```bash
   sudo -u postgres psql neondb_local < backup_neon.sql
   ```
4. Libere as permissões de leitura/escrita para o usuário local no pgAdmin ou terminal:
   ```bash
   sudo -u postgres psql -d neondb_local -c "GRANT ALL PRIVILEGES ON SCHEMA public TO local_owner;"
   sudo -u postgres psql -d neondb_local -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO local_owner;"
   sudo -u postgres psql -d neondb_local -c "GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO local_owner;"
   ```

Tudo pronto! Aproveite todos os recursos do **ERP SySilveira v2.0**! 🚀
