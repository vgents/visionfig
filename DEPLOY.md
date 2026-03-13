# Deploy Vision2Fig

O Vision2Fig é uma aplicação **full-stack**: frontend (React) + backend (Express). A Vercel hospeda apenas o frontend estático. O backend precisa ser implantado separadamente.

## Arquitetura de Deploy

```
[Vercel]     →  Frontend (HTML/JS/CSS) em visionfig.vercel.app
[Render/Railway] →  Backend (Express API) em https://seu-backend.onrender.com
```

## Passo a passo

### 1. Deploy do Backend (Render ou Railway)

**Opção A: Render (gratuito)**

1. Crie conta em [render.com](https://render.com)
2. New → Web Service
3. Conecte o repositório do Vision2Fig
4. Configurações:
   - **Build Command:** `npm install`
   - **Start Command:** `npm run start`
   - **Root Directory:** (deixe vazio)
5. Adicione as variáveis de ambiente do `.env` (Supabase, Google OAuth, Mercado Pago, etc.)
6. **Importante:** Defina `APP_URL` como a URL do frontend: `https://visionfig.vercel.app`
7. Deploy. Anote a URL do backend (ex: `https://visionfig-api.onrender.com`)

**Opção B: Railway**

1. Crie conta em [railway.app](https://railway.app)
2. New Project → Deploy from GitHub
3. Selecione o repositório
4. Railway detecta Node.js. Configure:
   - **Start Command:** `npx tsx server.ts` ou `npm run start`
5. Adicione as variáveis de ambiente
6. Defina `APP_URL` = `https://visionfig.vercel.app`
7. Deploy. Anote a URL (ex: `https://visionfig-production.up.railway.app`)

### 2. Configurar Vercel

1. No painel da Vercel: Project → Settings → Environment Variables
2. Adicione:
   - **VITE_API_URL** = `https://sua-url-do-backend.onrender.com` (sem barra no final)
   - **VITE_SUPABASE_URL** = (sua URL Supabase)
   - **VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY** = (sua chave anon)

3. **Redeploy** o projeto (Deployments → ⋮ → Redeploy) para que as variáveis sejam aplicadas no build.

### 3. CORS no Backend

O backend já permite origens `*.vercel.app`, `*.onrender.com` e `*.railway.app`. Nenhuma alteração extra é necessária.

### 4. OAuth Google

No [Google Cloud Console](https://console.cloud.google.com/apis/credentials):
- Adicione `https://visionfig.vercel.app` e `https://visionfig.vercel.app/api/auth/google/callback` como URIs autorizados
- Para o callback, use a URL do **backend**: `https://seu-backend.onrender.com/api/auth/google/callback`

## Resumo

| Onde | O que roda |
|------|------------|
| Vercel | Só o frontend (HTML, JS, CSS) |
| Render/Railway | Express + todas as APIs (/api/ai-engines, /api/auth/me, etc.) |

O frontend na Vercel chama o backend via `VITE_API_URL`. Sem o backend implantado, as chamadas `/api/*` retornam 404.
