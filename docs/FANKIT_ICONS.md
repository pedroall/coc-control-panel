# Ícones Oficiais via Supercell Fan Kit (Uso Local)

Os ícones proprietários da Supercell **não** são versionados no Git (`.gitignore`) nem incluídos em pacotes de release/OTA/GitHub Pages, garantindo separação da licença GPLv3. Por padrão, o app usa emblemas vetoriais SVG próprios e URLs oficiais da API do Clash of Clans.

Caso queira usar os PNGs oficiais do **Supercell Fan Kit** (`https://fankit.supercell.com`) na sua instância local, siga os passos abaixo.

> *This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.*

---

## 1. Quais categorias marcar no Fan Kit

No portal `https://fankit.supercell.com` → **Clash of Clans**, marque **apenas** estas categorias (preferencialmente **1 categoria por vez** se o filtro estiver em modo AND, ou para listas menores e mais rápidas):

- **Buildings** *(construções ofensivas e de recursos)*
- **Defences** *(defesas e armadilhas)*
- **Characters** *(tropas e heróis)*
- **Hero Equipment** *(equipamentos de heróis)*
- **Hero Pets** *(pets)*
- **Spells** *(feitiços)*
- **Siege Machines** *(máquinas de cerco)*
- **Magic Items** *(martelos, livros e poções)*
- **Resources** *(minérios, ouro, elixir e medalhas de liga)*
- **League Icons** *(emblemas das ligas)*
- **Guardian** *(Santuário Guardião)*
- **Squads** *(Quartel de Esquadrão)*
- **Icons** *(ícones compactos de UI)*

Evite marcar *Home Village* (no Frontify o filtro é **OU/OR**, então marcar *Home Village* puxa milhares de skins, cenários e eventos que atrasam o carregamento dos itens mais antigos), além de *Banners*, *Builder Base*, *Clan Capital*, *Decorations*, *Hero Skins*, *Loading Screens*, *Music & SFX*, *Obstacles*, *Sceneries*, *Super Troops*, *Memes* e *Emotes*.

> **Dica rápida:** para garantir 100% sem corte de paginação, você pode rodar o script abaixo filtrando **1 categoria por vez** nos grupos que faltam (ex.: só **Magic Items**, só **Hero Equipment**, só **Resources**, só **Spells**, só **Defences**). Todos salvam na mesma pasta `~/Downloads/fankit-coc/`.

---

## 2. Script para Console do Navegador (coleta dos links do Fan Kit)

1. Aplique o filtro desejado em `https://fankit.supercell.com`.
2. Abra o DevTools (**`F12`** → aba **Console**; no Chrome, se pedir na 1ª vez, digite `allow pasting` + Enter).
3. Cole o script abaixo e pressione **Enter** *(para interromper a qualquer momento, digite `window.__stop = true`)*:

```js
(async () => {
  window.__stop = false;
  const ICON_WIDTH = 256; // mude para null se quiser resolução original
  const collected = new Map(); // baseUrl -> { name, url }

  const sanitize = (s) =>
    (s || '')
      .trim()
      .toLowerCase()
      .replace(/\.png$/i, '')
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9._-]/g, '');

  const extractName = (img, baseUrl) => {
    const card =
      img.closest(
        'article, li, figure, [role="listitem"], [data-test-id], div[class*="asset"], div[class*="card"], div[class*="item"]'
      ) || img.parentElement?.parentElement;
    if (card) {
      const texts = [...card.querySelectorAll('span, p, div, a, h3, h4')]
        .map((el) => el.textContent?.trim() || '')
        .filter(
          (t) =>
            t.length >= 2 &&
            t.length <= 80 &&
            !/^(PNG|JPG|SVG|WEBP|MP4|\d+\s*[×x]\s*\d+|\d+\s*(KB|MB))/i.test(t)
        );
      if (texts.length) return sanitize(texts[0]);
    }
    if (img.alt && img.alt.trim().length > 1) return sanitize(img.alt);
    return sanitize(decodeURIComponent(baseUrl.split('/').pop() || 'asset'));
  };

  const scan = () => {
    for (const img of document.querySelectorAll('img')) {
      const src = img.currentSrc || img.src || '';
      if (!src.startsWith('http')) continue;
      if (!/frontify|supercell|cloudfront|amazonaws/i.test(src)) continue;
      if (img.naturalWidth > 0 && img.naturalWidth < 40) continue;

      const baseUrl = src.split('?')[0];
      if (collected.has(baseUrl)) continue;

      const finalUrl = ICON_WIDTH ? `${baseUrl}?width=${ICON_WIDTH}&format=png` : baseUrl;
      const name = extractName(img, baseUrl) || `asset_${collected.size + 1}`;
      collected.set(baseUrl, { name, url: finalUrl });
    }
  };

  const findScroller = () => {
    const candidates = [
      document.scrollingElement,
      ...document.querySelectorAll('main, [class*="scroll"], [class*="gallery"], [class*="grid"], div')
    ].filter((el) => el && el.scrollHeight > el.clientHeight + 200);
    candidates.sort((a, b) => b.scrollHeight - a.scrollHeight);
    return candidates[0] || document.scrollingElement;
  };

  const clickLoadMore = () => {
    for (const btn of document.querySelectorAll('button, a')) {
      const txt = (btn.textContent || '').trim();
      if (/^(load more|show more|carregar mais|ver mais)$/i.test(txt) && btn.offsetParent !== null) {
        btn.click();
        return true;
      }
    }
    return false;
  };

  const scroller = findScroller();
  let idleRounds = 0;
  let lastCount = 0;

  console.log('[FanKit] Varredura iniciada... (digite window.__stop = true para parar)');
  while (!window.__stop && idleRounds < 15) {
    scan();
    const clicked = clickLoadMore();
    if (collected.size === lastCount && !clicked) {
      idleRounds++;
    } else {
      idleRounds = 0;
      lastCount = collected.size;
      console.log(`[FanKit] Coletados: ${collected.size} ícones...`);
    }
    scroller.scrollBy(0, Math.max(800, Math.floor(scroller.clientHeight * 0.9)));
    if (idleRounds >= 3) scroller.scrollTop = scroller.scrollHeight;
    await new Promise((r) => setTimeout(r, 1200));
  }
  scan();

  const usedNames = new Map();
  const lines = [
    '#!/usr/bin/env bash',
    'set -e',
    'OUT_DIR="$HOME/Downloads/fankit-coc"',
    'mkdir -p "$OUT_DIR"',
    `echo "Baixando ${collected.size} icones para $OUT_DIR..."`,
    'cat <<\'EOF\' | xargs -P 8 -n 2 sh -c \'curl -fsSL "$1" -o "$0/$2" || echo "Falhou: $2"\' "$OUT_DIR"'
  ];

  for (const { name, url } of collected.values()) {
    const n = (usedNames.get(name) || 0) + 1;
    usedNames.set(name, n);
    const fname = n === 1 ? `${name}.png` : `${name}_${n}.png`;
    lines.push(`"${url}" "${fname}"`);
  }
  lines.push('EOF');
  lines.push('echo "Concluido! Arquivos salvos em $OUT_DIR"');

  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/x-shellscript' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'fankit_download.sh';
  document.body.appendChild(a);
  a.click();
  a.remove();

  console.log(`[FanKit] Finalizado! ${collected.size} ícones exportados em fankit_download.sh`);
})();
```

---

## 3. Baixar os PNGs em paralelo no terminal

```bash
bash ~/Downloads/fankit_download.sh
```

Os arquivos serão salvos em `~/Downloads/fankit-coc/`.

---

## 4. Organizar os PNGs na pasta local do painel

Execute o comando abaixo na raiz do projeto para mapear os nomes do Fan Kit (incluindo prefixos como `building_hv_`, `hero_equipment_`, `icon_hv_`, `league_badge_` e sufixos de nível `_lvl12`, `_level_15`, `_2k`) para `client/public/game-assets/official/`:

```bash
cd ~/dev/clash_of_clans_control_panel
FANKIT_DIR="$HOME/Downloads/fankit-coc" node -e '
import("node:fs").then(async fs => {
  const path = await import("node:path");
  const { COC_CATALOG, LEAGUES } = await import("./shared/dist/index.js");
  const src = process.env.FANKIT_DIR;
  const dst = "client/public/game-assets/official";
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");

  const byName = new Map();
  for (const c of COC_CATALOG) {
    byName.set(norm(c.id), c.iconAssetPath);
    byName.set(norm(c.nameEn), c.iconAssetPath);
  }
  for (const l of LEAGUES) {
    byName.set(norm("leaguebadge" + l.id), l.iconAssetPath);
  }
  byName.set("leaguebadgevalyrie", "leagues/valkyrie.png");
  byName.set("leaguebadgelegend", "leagues/legend_1.png");
  byName.set("rankedmedals", "flat/war_medals.png");

  const stripMeta = (f) =>
    f
      .replace(/\.png$/i, "")
      .replace(/^(building_hv_|building_|icon_hv_hero_pets_|icon_hv_dark_spell_|icon_hv_siege_machine_|icon_hv_spell_|icon_hv_|icon_|hero_equipement_[a-z]{2}_|hero_equipment_[a-z]{2}_|heroequipment_[a-z]{2}_|herogear_[a-z]{2}_|hg_[a-z]{2}_|hero_equipement_|troop_hv_|troop_|siege_machine_|pet_)/i, "")
      .replace(/(_level_?\d+|_lvl_?\d+|_2k|_4k|_new|_full|_empty|_marketing|_grasspng|_grass|_\d+)$/gi, "");

  const skipWords = ["skin", "cyberclash", "japan", "darkdays", "lny", "wwe", "event", "scenery", "banner", "loading", "meme", "emote", "wallpaper"];
  let ok = 0;

  for (const f of fs.readdirSync(src).sort()) {
    const low = f.toLowerCase();
    if (!low.endsWith(".png") || skipWords.some(w => low.includes(w))) continue;
    const rawKey = norm(f.replace(/\.png$/i, ""));
    const cleanKey = norm(stripMeta(f));
    const rel = byName.get(rawKey) || byName.get(cleanKey) || byName.get(cleanKey + "spell");
    if (rel) {
      const out = path.join(dst, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(path.join(src, f), out);
      ok++;
    }
  }
  console.log("Ícones organizados em", dst, ":", ok);
});
'
```

### Verificar cobertura atual no catálogo

```bash
node -e "
import('node:fs').then(async fs => {
  const { COC_CATALOG, MAGIC_ITEM_NAMES_PT } = await import('./shared/dist/index.js');
  const dst = 'client/public/game-assets/official';
  let have = 0;
  const miss = {};
  for (const c of COC_CATALOG) {
    if (fs.existsSync(dst + '/' + c.iconAssetPath)) have++;
    else (miss[c.iconAssetPath.split('/')[0]] ||= []).push(c.id);
  }
  const missMagic = Object.keys(MAGIC_ITEM_NAMES_PT).filter(id => !fs.existsSync(dst + '/flat/' + id + '.png'));
  const missOres = ['ore_shiny','ore_glowy','ore_starry'].filter(id => !fs.existsSync(dst + '/flat/' + id + '.png'));
  console.log('Catálogo:', have + '/' + COC_CATALOG.length);
  for (const [k, v] of Object.entries(miss)) console.log('  Faltam em ' + k + ' (' + v.length + '):', v.join(', '));
  console.log('Faltam itens mágicos (' + missMagic.length + '):', missMagic.join(', '));
  console.log('Faltam minérios (' + missOres.length + '):', missOres.join(', '));
});
"
```

> **Atenção antes de gerar um APK público:** limpe `client/public/game-assets/official/` (deixando apenas `.gitkeep`) antes de `npm run android:sync` se for distribuir o APK publicamente.
