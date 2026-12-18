# 🏢 ERP SySilveira v2.0 - Distribuidora & Mercadinho

O **ERP SySilveira v2.0** é uma solução moderna e integrada de gestão comercial, desenvolvida sob medida para centralizar a administração e otimizar a operação conjunta de **Distribuidora de Bebidas** e **Mercadinho de Varejo**.

Com foco em alta velocidade, facilidade de uso e inteligência de dados, o sistema oferece uma interface premium e responsiva que empodera os operadores e fornece aos administradores total clareza financeira e controle sobre o estoque em tempo real.

---

## 🌟 Principais Recursos e Módulos

### 🛒 Ponto de Venda (PDV) de Alta Performance
* **Dualidade de Venda**: Permite registrar e faturar vendas tanto em **Fardos (Bales)** quanto em **Unidades Avulsas (Loose)** de forma automática e integrada no mesmo checkout.
* **Operações Híbridas Integradas**: Suporta vendas comerciais completas para clientes externos e também o registro imediato de **Transferências para o Mercadinho** (com valor zero), garantindo que os estoques das duas empresas operem em perfeita sintonia.
* **Integração de Entrega**: Mapeamento rápido de formas de retirada (Retirada ou Entrega) e vinculação opcional de entregadores parceiros.

### 📦 Controle Nátivo e Fracionado de Fardos no Estoque
* **Estoque em Fardos**: Em perfeita consonância com as Notas Fiscais dos fornecedores, o estoque é armazenado em fardos fracionados decimais (ex: se um produto possui 8 unidades por fardo e houver 1 garrafa na prateleira, o estoque registrará exatamente `0.125` fardo).
* **Venda Inteligente**: O PDV seleciona por padrão a venda em fardos para facilitar o dia a dia e desconta de forma exata e em tempo real as frações correspondentes no banco de dados.
* **Margens Médias Ponderadas**: Entradas de mercadorias atualizam dinamicamente o custo médio dos fardos (WAC), garantindo precisão em relatórios financeiros.

### 📊 Dashboard e Inteligência de Negócio
* **Visão Geral Diária**: Cards com faturamento comercial diário, total de vendas, cadastro de clientes e catálogo de produtos.
* **Tendência de Crescimento**: Gráfico moderno detalhando a curva de faturamento comercial dos últimos 7 dias.
* **Vendas vs. Envios**: Gráfico analítico que contrasta visualmente a quantidade de vendas faturadas comparada com o volume de transferências internas direcionadas ao Mercadinho.
* **Alerta de Estoque Crítico**: Monitor com barras de progresso dinâmicas e gradientes de cores alertando sobre itens com estoque abaixo do nível saudável de segurança.

---

## 🚀 Guia de Implantação e Deploy na Nuvem

Este projeto foi totalmente preparado para produção e pode ser hospedado de forma segura e gratuita na nuvem usando **GitHub**, **Neon DB** e **Vercel** (frontend e backend).

### 🔒 1. Segurança e Preparação Local (.gitignore)
Os arquivos locais `.env` do Frontend e Backend foram configurados para serem **completamente ignorados pelo Git** através do `.gitignore` na raiz do projeto. Isso garante que suas senhas locais e credenciais de produção nunca vazem ao enviar o código para o GitHub.

Para configurar o sistema localmente, crie os arquivos `.env` baseados nos arquivos `.env.example` fornecidos:
* No **Backend**, crie um arquivo `.env` com suas chaves de banco de dados ou use a variável unificada `DATABASE_URL`.
* No **Frontend**, crie um arquivo `.env` apontando a URL da API em `VITE_API_URL`.

---

### 💻 2. Enviando o Projeto para o GitHub
Para carregar o sistema em sua conta do GitHub:
1. Abra o terminal na pasta raiz do projeto.
2. Inicialize o repositório Git e faça o commit inicial:
   ```bash
   git init
   git add .
   git commit -m "feat: configuracoes de deploy e controle de estoque em fardos"
   ```
3. Crie um repositório vazio no seu GitHub.
4. Conecte o repositório local ao GitHub e envie o código:
   ```bash
   git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
   git branch -M main
   git push -u origin main
   ```

---

### 🐘 3. Configurando o Banco de Dados (Neon DB)
O sistema suporta conexões PostgreSQL de alta performance fornecidas pelo **Neon DB**.
1. Crie uma conta gratuita em [neon.tech](https://neon.tech).
2. Crie um novo projeto (ex: `SySilveira`).
3. Na Dashboard do seu projeto Neon, copie a **Connection String** (URI de conexão). Ela se parecerá com isto:
   `postgresql://neondb_owner:SENHA@ep-host-name.sa-east-1.aws.neon.tech/neondb?sslmode=require`
4. Essa URI é a sua `DATABASE_URL`. Use a versão **com pooling** (host com `-pooler`) no backend da Vercel e a versão **direta** (sem `-pooler`) para rodar migrações.

*Nota: as tabelas são criadas pelas migrações (`npm run db:migrate`), que você roda do seu computador. A Vercel **não** roda migração no deploy (veja o passo 4).*

---

### 🌐 4. Hospedando o Backend na Vercel
O Backend (Express API) roda na **Vercel** como função serverless (não hiberna como o Render free).
1. Na Vercel, clique em **Add New...** → **Project** e importe o mesmo repositório (é um projeto separado do frontend).
2. Configurações:
   * **Project Name**: `sysilveira-backend`
   * **Root Directory**: `backend`
   * **Framework Preset**: `Express`
   * Build/Install/Output: deixe o padrão.
3. **Environment Variables**:
   * `DATABASE_URL`: Connection String do Neon **com pooling** (`-pooler` no host).
   * `JWT_SECRET`: o mesmo usado hoje (trocar desloga todo mundo).
   * `FRONTEND_URL`: URL do frontend (ex: `https://sysilveira.vercel.app`), separadas por vírgula se tiver mais de uma.
   * `AUDIT_USER_IDS`: ID da conta que pode abrir a Auditoria.
   * `NODE_ENV`: `production`
4. Em **Settings → Functions → Function Region**, escolha a região mais perto do banco do Neon (Neon `sa-east-1` → Vercel `São Paulo, Brazil (gru1)`).
5. **Migrações não rodam no deploy.** Antes de publicar código com migração nova, rode do seu computador, apontando para a produção com a URL **direta** do Neon (sem `-pooler`):
   ```bash
   cd backend
   DATABASE_URL='postgresql://...neon.tech/neondb?sslmode=require' npm run db:migrate:status
   DATABASE_URL='postgresql://...neon.tech/neondb?sslmode=require' npm run db:migrate
   ```
   Faça backup antes (branch no Neon) e confira o status: só migrações novas e testadas podem estar pendentes.
6. Teste: abra `https://SEU-BACKEND.vercel.app/health`, deve responder `{"status":"ok"}`.

---

### 🖥️ 5. Hospedando o Frontend na Vercel
O Frontend (React + Vite) será hospedado na **Vercel**.
1. Crie uma conta em [vercel.com](https://vercel.com) e conecte sua conta do GitHub.
2. Clique em **Add New...** e selecione **Project**.
3. Importe o repositório do seu projeto.
4. Nas configurações do projeto Vercel:
   * **Framework Preset**: `Vite`
   * **Root Directory**: `frontend` *(Importante: selecione a pasta frontend!)*
5. Abra a seção **Environment Variables** (Variáveis de Ambiente) e adicione:
   * **Key**: `VITE_API_URL`
   * **Value**: *A URL completa do backend na Vercel (ex: `https://sysilveira-backend.vercel.app`), sem barra no final. Depois de trocar, faça **Redeploy** do frontend: o Vite grava essa URL no build.*
6. Clique em **Deploy**. A Vercel criará o build de produção de forma ultra-rápida.
7. Parabéns! Seu sistema estará no ar e pronto para ser acessado por qualquer dispositivo.

---

## 💎 Diferenciais do Sistema

* **Interface Premium**: Experiência visual rica com transições suaves, tipografia moderna e componentes baseados no conceito de design moderno (vidro/gradientes).
* **Risco Zero de Furo de Estoque**: Centralização perfeita entre unidades e fardos no banco de dados.
* **Totalmente em Nuvem**: Acessível de qualquer dispositivo com conexão à internet.
* **Foco no que Importa**: Módulos simplificados de auditoria e revisão de notas fiscais sem complicadores burocráticos.

---

*ERP SySilveira v2.0 — Simplificando a gestão, potencializando as vendas.*
