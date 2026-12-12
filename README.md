# Clash Control Panel *(Unofficial Companion for Clash of Clans)*

Aplicação **independente e não oficial** em **100% TypeScript** para gerenciamento avançado multi-conta no **Clash of Clans**, com suporte nativo e **atualizações automáticas** em 4 plataformas:

1. **GitHub Pages** (deploy automático a cada `push` na `main` via GitHub Actions)
2. **PWA Instalável** (Service Worker offline-first com aviso de nova versão em 1 toque)
3. **APK Android Autônomo (Capacitor)** — funciona 100% no dispositivo sem servidor, com **notificações locais nativas** e **updates OTA automáticos** extraindo `ota/bundle.zip` do GitHub Pages sem precisar reinstalar o APK
4. **Servidor Desktop Localhost (HTTPS / TLS 1.3 + SQLite AES-256-GCM)** — opcional para sincronização centralizada e API oficial do Clash, com auto-update via `/api/update/check` e `/api/update/apply`

---

## Principais Funcionalidades
- **Central de Comando Multi-Contas & Agenda Inteligente**:
  - Defina os dias e horários semanais em que você pode jogar e farmar.
  - O painel calcula o **horário ideal para entrar no jogo** (quando os upgrades finalizam juntos), o loot necessário, o **Score de Eficiência (0–100%)**, sugestões **Anti-Idle** de encaixe perfeito e alertas de **Poção do Construtor** para puxar timers da madrugada para o seu bloco livre.
  - Exportação direta para calendário (`.ics`) e notificações nativas/PWA.
- **Visão Geral Guiada + Recálculo em Tempo Real**:
  - Cada conta possui uma aba **Visão Geral** com lentes de autoanálise e ações imediatas, além de recálculo instantâneo em todas as abas ao concluir timers, usar Martelos/Livros/Poções ou alterar níveis.
  - Todos os campos numéricos utilizam controles ergonômicos com botões **`-` e `+`** nas laterais para PC e mobile (substituindo o `0` corretamente ao digitar).
- **Cadastro Interativo Completo & Perfil**:
  - Extrai todos os parâmetros da vila: CV (1–19), Construtores, **Passe Dourado (0/10/15/20%)**, **Aprendiz de Construtor**, **Assistente de Laboratório**, **Alquimista**, **Prospector**, **Novas Ligas Ranqueadas** (Esqueleto até Lendária I), Guerras/semana e **Modo CWL** (trava de Heróis).
  - **Importação de JSON Oficial do Jogo com Diff Visual** (tanto no cadastro quanto na aba Perfil) + sincronização opcional pela **API Oficial do Clash of Clans** no backend.
- **Motor de Prioridades Personalizável**:
  - Escolha entre **Normal (Maxing)** ou **Coringa (Strategic Rush)** + **Misto / Aéreo / Terrestre** + sliders de ajuste fino.
- **Otimizador de Itens Mágicos & Planejador de Medalhas da Liga (CWL)**:
  - Algoritmo que avalia **Martelos** (respeitando cooldown de 7 dias), **Livros**, **Poção do Construtor**, **Poção de Pesquisa** e **Poção de Animais**, adaptando o horizonte ao estilo da conta (**CV atual** para Normal; **até CV 19** para Coringa).
- **Equipamentos de Heróis & Calculadora de Gargalo de Minérios**:
  - **2 Setups ideais recomendados para cada um dos 6 Heróis** (incluindo Príncipe Servo e Duque Dragão) + **Fila Global Unificada** com ícone do Equipamento e ícone do Herói dono lado a lado + estimativa de dias por gargalo usando o **Bônus Estrela escalado por CV** + Guerras.
- **Pets & Editor Rápido de Níveis**:
  - Todos os 12 Pets (incluindo Espirro e Corvo Ganancioso, com tetos Nv.15 e Nv.10 atualizados) com herói ideal, prioridade e timers; editor em massa com busca, filtros universais (Conta/Tipo/Nome) e botão `Máx`.

---

## Como Rodar & Publicar Updates Automáticos

### 1. GitHub Pages + OTA Automático (APK / PWA / Localhost)
1. Suba o repositório para o GitHub na branch `main`.
2. Em **Settings → Pages → Build and deployment**, selecione **Source: GitHub Actions**.
3. A cada `push` na `main`, o workflow `.github/workflows/deploy-and-ota.yml` irá:
   - Compilar o frontend com versão incremental (`v1.0.<run_number>`) e `VITE_PAGES_URL` automático.
   - Publicar o site + PWA no **GitHub Pages**.
   - Gerar `ota/version.json` e `ota/bundle.zip` (com hash SHA-256) tanto no GitHub Pages quanto na Release `ota-latest`.
4. No **APK**, **PWA** ou **Localhost**, abra **Config & Updates** na barra superior e informe a URL do seu GitHub Pages (ex: `https://seu-usuario.github.io/clash_of_clans_control_panel`) — a partir daí, novas versões são detectadas e aplicadas automaticamente!

### 2. Servidor Localhost Desktop (HTTPS / TLS 1.3 Opcional)
```bash
cp .env.example .env
# Defina DB_ENCRYPTION_KEY (>= 32 chars) e opcionalmente GITHUB_PAGES_URL, COC_API_KEY e APP_ACCESS_PASSWORD
npm install
npm run certs:dev
npm run dev
```
- Frontend (Vite HTTPS): `https://localhost:5173`
- Backend API (Node HTTPS TLS 1.3): `https://localhost:8443`

Produção local + pacote OTA:
```bash
npm run build
npm run ota:pack
npm start
```
Arquivos prontos de reverse proxy com TLS 1.3 e HSTS estão em `deploy/nginx.conf` e `deploy/Caddyfile`.

### 3. APK Android Autônomo
Consulte [`MOBILE_APK.md`](./MOBILE_APK.md).

### 4. Ícones do Jogo (Separação GPL vs Fan Content Policy)
Os ícones oficiais em `client/public/game-assets/official/` provêm exclusivamente do **Supercell Fan Kit** (`https://fankit.supercell.com`) e estão **explicitamente excluídos da licença GNU GPLv3**, sendo utilizados apenas de forma não-comercial sob a **Supercell Fan Content Policy** (consulte [`assets/ASSETS_LICENSE.md`](./assets/ASSETS_LICENSE.md) e [`client/public/game-assets/official/LICENSE.md`](./client/public/game-assets/official/LICENSE.md)). Caso algum ícone não esteja presente, o app exibe automaticamente URLs da API oficial ou emblemas vetoriais SVG próprios.

---

## Licenças & Aviso Legal
- **Código-fonte**: licenciado sob **GNU GPLv3** ([`LICENSE`](./LICENSE)).
- **Aviso Legal (Supercell Fan Content Policy)**:
  > *This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.*
  >
  > *Este material não é oficial e não é endossado pela Supercell. Para mais informações consulte a Política de Conteúdo de Fãs da Supercell: https://supercell.com/en/fan-content-policy/* ([`assets/ASSETS_LICENSE.md`](./assets/ASSETS_LICENSE.md)).
