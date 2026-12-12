# Build do APK Android Autônomo + Updates Automáticos OTA (Capacitor)

O **Clash Control Panel** roda **100% autônomo no celular**, sem depender de servidor backend nem de API externa:
- Todos os algoritmos (`@coc-panel/shared`: agenda, prioridades, itens mágicos, medalhas de liga, minérios, importador JSON com Diff Visual) executam diretamente no dispositivo.
- As contas ficam salvas localmente com backup/restauração JSON em 1 toque.
- Conectar a um servidor/API remoto é **totalmente opcional** (configurável direto na barra superior em **Config & Updates**).
- Suporte nativo a **Área de Transferência (1 toque para colar o JSON do Clash of Clans)** e **Notificações Locais Nativas do Android**.
- **Updates Automáticos OTA via GitHub Pages (`@capgo/capacitor-updater`)**: o APK consulta `ota/version.json` no seu GitHub Pages, baixa `ota/bundle.zip`, extrai e atualiza toda a interface e algoritmos **sem precisar gerar ou reinstalar um novo APK** (mantendo todas as suas contas intactas!).

---

## Como gerar o `.apk`

### Pré-requisitos
- **Java JDK 21 LTS** (ou JDK 17) — *O script `npm run android:apk` detecta automaticamente o JDK 21 sem precisar alterar o Java padrão do sistema.*
- **Android SDK** — rode `npm run android:setup-sdk` para baixar e instalar automaticamente em `~/Android/Sdk`, ou configure `ANDROID_HOME` manualmente.

### Comandos
```bash
# A URL do GitHub Pages é lida automaticamente de GITHUB_PAGES_URL (ou VITE_PAGES_URL) no .env da raiz.
# Opcionalmente, você pode sobrescrevê-la na linha de comando:
# export VITE_PAGES_URL="https://seu-usuario.github.io/seu-repo"

# 1. Instalar o Android SDK caso ainda não tenha
npm run android:setup-sdk

# 2. Compilar shared + frontend React e sincronizar com o projeto nativo client/android/
npm run android:sync

# 3. Compilar o APK Debug (gera em client/android/app/build/outputs/apk/debug/app-debug.apk)
npm run android:apk
```

Ou abra a pasta `client/android/` diretamente no **Android Studio** e clique em **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
