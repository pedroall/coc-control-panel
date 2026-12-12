# Build do APK Android Autônomo (Release Assinado) + Updates Automáticos OTA

O **Clash Control Panel** roda **100% autônomo no celular**, sem depender de servidor backend nem de API externa:
- Todos os algoritmos (`@coc-panel/shared`) executam diretamente no dispositivo.
- Contas salvas localmente com backup/restauração JSON em 1 toque (`android:allowBackup="false"`).
- **Segurança endurecida em produção**:
  - Build **Release** (`android:debuggable="false"`, `minifyEnabled true`, `shrinkResources true`) assinado com keystore privada RSA-4096.
  - Tráfego HTTP em texto claro **desativado** (`cleartext: false` + `android:usesCleartextTraffic="false"`).
  - Content Security Policy (CSP) estrita em `index.html`.
  - **Updates Automáticos OTA via HTTPS** com host fixado (`VITE_ALLOWED_OTA_HOSTS`), **SHA-256 obrigatório** e suporte a **assinatura criptográfica assimétrica ECDSA P-256**.

---

## Como gerar o `.apk` Release Assinado

### Pré-requisitos
- **Java JDK 21 LTS** (ou JDK 17) — detectado automaticamente por `npm run android:apk`.
- **Android SDK** — rode `npm run android:setup-sdk` caso ainda não tenha em `~/Android/Sdk`.

### Comandos
```bash
# 1. (Opcional, 1ª vez) Gerar keystore privada RSA-4096 em certs/android-release.keystore (gitignored)
#    Se você pular este passo, `npm run android:apk` gera automaticamente na 1ª execução.
npm run android:keystore

# 2. (Opcional) Gerar par de chaves ECDSA P-256 para assinatura assimétrica dos bundles OTA
npm run ota:keygen

# 3. Compilar e gerar o APK Release Assinado (client/android/app/build/outputs/apk/release/app-release.apk)
npm run android:apk
```

Para build de depuração local (não distribuir): `npm run android:apk:debug`.
