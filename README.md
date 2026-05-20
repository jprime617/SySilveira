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

Este projeto foi totalmente preparado para produção e pode ser hospedado de forma segura e gratuita na nuvem usando **GitHub**, **Neon DB**, **Render** e **Vercel**.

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
4. Essa URI é a sua `DATABASE_URL` e será usada na configuração do Render.

*Nota: Não é necessário criar tabelas manualmente no Neon. O backend irá criá-las automaticamente através de migrações no momento do deploy!*

---

### 🌐 4. Hospedando o Backend no Render
O Backend (Express API) será hospedado gratuitamente no **Render**.
1. Crie uma conta em [render.com](https://render.com) e conecte sua conta do GitHub.
2. Clique em **New +** e selecione **Web Service**.
3. Conecte o repositório do seu projeto.
4. Preencha as seguintes configurações básicas:
   * **Name**: `sysilveira-backend`
   * **Language**: `Node`
   * **Root Directory**: `backend` *(Importante: aponte para a pasta backend!)*
   * **Build Command**: `npm install && npm run db:migrate` *(Isso instalará as dependências e executará automaticamente todas as migrações no banco do Neon!)*
   * **Start Command**: `npm start`
5. No bloco **Environment Variables** (Variáveis de Ambiente), adicione:
   * `DATABASE_URL`: *Insira a Connection String completa copiada do Neon DB.*
   * `JWT_SECRET`: *Uma senha forte de segurança para geração de tokens de login (ex: `chave_secreta_erpsysilveira`).*
   * `PORT`: `3333`
   * `NODE_ENV`: `production`
6. Clique em **Create Web Service**. O Render irá iniciar a compilação e rodar as migrações no Neon automaticamente.
7. Quando terminar, copie a URL gerada pelo Render (ex: `https://sysilveira-backend.onrender.com`).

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
   * **Value**: *A URL completa do backend gerada pelo Render (ex: `https://sysilveira-backend.onrender.com`).*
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
