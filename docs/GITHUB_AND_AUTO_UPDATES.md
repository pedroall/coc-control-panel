# Publicação no GitHub & Auto-Updates nas 4 Plataformas

## 1. Como levar o projeto para o GitHub

1. Crie um repositório vazio no GitHub (sem README nem LICENSE — sugestão: `clash-control-panel`).
2. Inicialize o Git limpo na pasta do projeto e envie a branch `main`:

```bash
cd ~/dev/clash_of_clans_control_panel
git init -b main
git status          # confira se .env, certs/, data/, node_modules/ e assets oficiais NÃO aparecem
git add .
git commit -m "Initial release: Clash Control Panel"
git remote add origin https://github.com/<SEU_USUARIO>/<SEU_REPO>.git
git push -u origin main
```

3. Configure o **GitHub Pages** no repositório:
   - **Settings → Pages → Build and deployment → Source:** selecione **GitHub Actions**.
   - **Settings → Actions → General → Workflow permissions:** confirme permissão de leitura e escrita (o workflow `.github/workflows/deploy-and-ota.yml` já declara `contents: write`, `pages: write` e `id-token: write`).

A cada `git push` na `main`, o workflow publica automaticamente:
- O site/PWA em `https://<SEU_USUARIO>.github.io/<SEU_REPO>/`
- O manifesto `ota/version.json` e o pacote `ota/bundle.zip` (com SHA-256) no GitHub Pages e na Release `ota-latest`.

---

## 2. Como configurar os auto-updates nas 4 plataformas

### 1) GitHub Pages
- Totalmente automático após ativar **Source: GitHub Actions**. Cada push na `main` incrementa a versão (`1.0.<run_number>`) e republica o site.

### 2) PWA Instalável (Navegador Desktop / Mobile)
- Acesse `https://<SEU_USUARIO>.github.io/<SEU_REPO>/` e instale o app (*Instalar aplicativo* / *Adicionar à tela inicial*).
- O Service Worker (`sw.js`) monitora novas builds em segundo plano e exibe o aviso de atualização em 1 toque.

### 3) APK Android Autônomo (Capacitor OTA)
Compile o APK embutindo a URL do seu GitHub Pages para updates OTA desde o primeiro boot:

```bash
export VITE_PAGES_URL="https://<SEU_USUARIO>.github.io/<SEU_REPO>"
npm run android:setup-sdk   # apenas na 1ª vez
npm run android:sync
npm run android:apk
```

- Instale `client/android/app/build/outputs/apk/debug/app-debug.apk` no celular.
- O `@capgo/capacitor-updater` consulta `ota/version.json`, baixa `ota/bundle.zip` e atualiza o app sem precisar recompilar ou reinstalar o APK.
- Também é possível configurar/trocar a URL do GitHub Pages a qualquer momento dentro do app em **Conexão / API Opcional → Config & Updates**.

### 4) Servidor Desktop Localhost (HTTPS / TLS 1.3)
1. No arquivo `.env` local, defina:
   ```env
   GITHUB_PAGES_URL=https://<SEU_USUARIO>.github.io/<SEU_REPO>
   ```
2. Compile e inicie o servidor:
   ```bash
   npm run certs:dev   # apenas na 1ª vez
   npm run build
   npm start
   ```
3. Acesse `https://localhost:8443` — o backend usa `/api/update/check` e `/api/update/apply` para validar o SHA-256 do `ota/bundle.zip` e atualizar o frontend local direto do GitHub Pages.
