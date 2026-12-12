import React, { useEffect, useState } from 'react';
import { CATALOG_BY_ID, type HeroId } from '@coc-panel/shared';

interface GameIconProps {
  entityId: string;
  size?: number;
  className?: string;
  /** Sobrepõe um selo com o ícone do Herói dono (ex: fila global de Equipamentos ou Pets) */
  heroBadgeId?: HeroId;
  /** URL oficial opcional obtida via CoC API */
  apiIconUrl?: string;
  title?: string;
}

interface EmblemStyle {
  bg1: string;
  bg2: string;
  border: string;
  accent: string;
  glyph: string;
  label: string;
}

const SPECIAL_STYLES: Record<string, EmblemStyle> = {
  // Heróis
  barbarian_king: { bg1: '#7c2d12', bg2: '#431407', border: '#f59e0b', accent: '#fde047', glyph: '👑', label: 'BK' },
  archer_queen: { bg1: '#581c87', bg2: '#2e1065', border: '#e879f9', accent: '#f0abfc', glyph: '🏹', label: 'AQ' },
  grand_warden: { bg1: '#1e3a8a', bg2: '#172554', border: '#60a5fa', accent: '#bfdbfe', glyph: '🪄', label: 'GW' },
  royal_champion: { bg1: '#0f766e', bg2: '#042f2e', border: '#2dd4bf', accent: '#99f6e4', glyph: '🛡️', label: 'RC' },
  minion_prince: { bg1: '#312e81', bg2: '#1e1b4b', border: '#818cf8', accent: '#c7d2fe', glyph: '🦇', label: 'MP' },
  dragon_duke: { bg1: '#991b1b', bg2: '#450a0a', border: '#fb923c', accent: '#fde047', glyph: '🐉', label: 'DD' },

  // Defesas Core
  spiky_tower: { bg1: '#3b0764', bg2: '#09090b', border: '#e879f9', accent: '#f5d0fe', glyph: '🌵', label: 'SPK' },
  firecracker_tower: { bg1: '#9a3412', bg2: '#1c1917', border: '#f97316', accent: '#fef08a', glyph: '🎆', label: 'FCR' },
  revenge_tower: { bg1: '#7f1d1d', bg2: '#09090b', border: '#ef4444', accent: '#fca5a5', glyph: '⚡', label: 'REV' },
  super_wizard_tower: { bg1: '#1d4ed8', bg2: '#0f172a', border: '#38bdf8', accent: '#bae6fd', glyph: '🧙', label: 'SWT' },
  guardian_shrine: { bg1: '#3730a3', bg2: '#0f172a', border: '#fbbf24', accent: '#fde68a', glyph: '⛩️', label: 'GRD' },
  squad_barracks: { bg1: '#7c2d12', bg2: '#1c1917', border: '#fbbf24', accent: '#fef08a', glyph: '🚩', label: 'SQD' },
  monolith: { bg1: '#1f2937', bg2: '#09090b', border: '#a855f7', accent: '#e879f9', glyph: '🗿', label: 'MON' },
  eagle_artillery: { bg1: '#78350f', bg2: '#292524', border: '#fbbf24', accent: '#fef08a', glyph: '🦅', label: 'EAG' },
  scattershot: { bg1: '#7f1d1d', bg2: '#27272a', border: '#f97316', accent: '#fdba74', glyph: '☄️', label: 'SCT' },
  inferno_tower: { bg1: '#991b1b', bg2: '#1c1917', border: '#ef4444', accent: '#fca5a5', glyph: '🔥', label: 'INF' },
  x_bow: { bg1: '#4c1d95', bg2: '#18181b', border: '#c084fc', accent: '#f5d0fe', glyph: '🎯', label: 'XBW' },
  spell_tower: { bg1: '#1e40af', bg2: '#0f172a', border: '#38bdf8', accent: '#bae6fd', glyph: '🧪', label: 'SPT' },
  firespitter: { bg1: '#9a3412', bg2: '#1c1917', border: '#fb923c', accent: '#fed7aa', glyph: '🌋', label: 'FIR' },
  air_defense: { bg1: '#92400e', bg2: '#1c1917', border: '#f59e0b', accent: '#fde68a', glyph: '🚀', label: 'AD' },
  ricochet_cannon: { bg1: '#334155', bg2: '#0f172a', border: '#eab308', accent: '#fef08a', glyph: '💣', label: 'RIC' },
  multi_archer_tower: { bg1: '#14532d', bg2: '#052e16', border: '#4ade80', accent: '#bbf7d0', glyph: '🏹', label: 'MAT' },

  // Ofensiva
  clan_castle: { bg1: '#78350f', bg2: '#1c1917', border: '#f59e0b', accent: '#fef08a', glyph: '🏰', label: 'CC' },
  laboratory: { bg1: '#155e75', bg2: '#083344', border: '#22d3ee', accent: '#a5f3fc', glyph: '⚗️', label: 'LAB' },
  army_camp: { bg1: '#7c2d12', bg2: '#292524', border: '#fb923c', accent: '#fed7aa', glyph: '⛺', label: 'AC' },
  hero_hall: { bg1: '#581c87', bg2: '#1e1b4b', border: '#f59e0b', accent: '#fde047', glyph: '🏛️', label: 'HH' },
  blacksmith: { bg1: '#3f3f46', bg2: '#18181b', border: '#f97316', accent: '#fdba74', glyph: '⚒️', label: 'BLK' },
  pet_house: { bg1: '#166534', bg2: '#052e16', border: '#4ade80', accent: '#bbf7d0', glyph: '🐾', label: 'PET' },

  // Itens Mágicos & Minérios
  hammer_of_building: { bg1: '#1e3a8a', bg2: '#0f172a', border: '#60a5fa', accent: '#fbbf24', glyph: '🔨', label: 'MC' },
  hammer_of_fighting: { bg1: '#7f1d1d', bg2: '#1f2937', border: '#f87171', accent: '#fbbf24', glyph: '⚔️', label: 'ML' },
  hammer_of_spells: { bg1: '#581c87', bg2: '#1e1b4b', border: '#c084fc', accent: '#fbbf24', glyph: '⚡', label: 'MF' },
  hammer_of_heroes: { bg1: '#312e81', bg2: '#09090b', border: '#a855f7', accent: '#fde047', glyph: '👑', label: 'MH' },
  book_of_building: { bg1: '#1d4ed8', bg2: '#172554', border: '#93c5fd', accent: '#fef08a', glyph: '📘', label: 'LC' },
  book_of_fighting: { bg1: '#b91c1c', bg2: '#450a0a', border: '#fca5a5', accent: '#fef08a', glyph: '📕', label: 'LL' },
  book_of_spells: { bg1: '#7e22ce', bg2: '#3b0764', border: '#d8b4fe', accent: '#fef08a', glyph: '🔮', label: 'LF' },
  book_of_heroes: { bg1: '#27272a', bg2: '#09090b', border: '#f59e0b', accent: '#fde047', glyph: '📖', label: 'LH' },
  book_of_everything: { bg1: '#92400e', bg2: '#451a03', border: '#fde047', accent: '#ffffff', glyph: '✨', label: 'LT' },
  builder_potion: { bg1: '#78350f', bg2: '#451a03', border: '#fbbf24', accent: '#fef08a', glyph: '🧴', label: 'PC' },
  research_potion: { bg1: '#0369a1', bg2: '#0c4a6e', border: '#38bdf8', accent: '#bae6fd', glyph: '🧪', label: 'PP' },
  pet_potion: { bg1: '#15803d', bg2: '#052e16', border: '#4ade80', accent: '#bbf7d0', glyph: '🐾', label: 'PA' },

  // Minérios & Medalhas
  ore_shiny: { bg1: '#1e3a8a', bg2: '#172554', border: '#38bdf8', accent: '#e0f2fe', glyph: '💎', label: 'BRI' },
  ore_glowy: { bg1: '#6b21a8', bg2: '#3b0764', border: '#e879f9', accent: '#fae8ff', glyph: '🔮', label: 'REL' },
  ore_starry: { bg1: '#92400e', bg2: '#451a03', border: '#fbbf24', accent: '#fef9c3', glyph: '⭐', label: 'EST' },
  war_medals: { bg1: '#92400e', bg2: '#451a03', border: '#fbbf24', accent: '#fef08a', glyph: '🏅', label: 'CWL' },

  // Pets
  greedy_raven: { bg1: '#312e81', bg2: '#09090b', border: '#fbbf24', accent: '#fde047', glyph: '🐦‍⬛', label: 'RAV' },
  spirit_fox: { bg1: '#065f46', bg2: '#022c22', border: '#34d399', accent: '#a7f3d0', glyph: '🦊', label: 'FOX' },
  phoenix: { bg1: '#9a3412', bg2: '#431407', border: '#fb923c', accent: '#fde047', glyph: '🔥', label: 'PHX' },
  unicorn: { bg1: '#86198f', bg2: '#4a044e', border: '#f0abfc', accent: '#ffffff', glyph: '🦄', label: 'UNI' },
  frosty: { bg1: '#075985', bg2: '#082f49', border: '#38bdf8', accent: '#e0f2fe', glyph: '❄️', label: 'FRS' },
  diggy: { bg1: '#713f12', bg2: '#422006', border: '#eab308', accent: '#fef08a', glyph: '🦔', label: 'DIG' },
  sneezy: { bg1: '#3f6212', bg2: '#1a2e05', border: '#a3e635', accent: '#ecfccb', glyph: '🫧', label: 'SNZ' },
  angry_jelly: { bg1: '#6d28d9', bg2: '#2e1065', border: '#a78bfa', accent: '#ede9fe', glyph: '🪼', label: 'JEL' },
  electro_owl: { bg1: '#1d4ed8', bg2: '#172554', border: '#60a5fa', accent: '#dbeafe', glyph: '🦉', label: 'OWL' },
  poison_lizard: { bg1: '#166534', bg2: '#052e16', border: '#22c55e', accent: '#bbf7d0', glyph: '🦎', label: 'LIZ' },
  mighty_yak: { bg1: '#7c2d12', bg2: '#431407', border: '#fb923c', accent: '#ffedd5', glyph: '🐃', label: 'YAK' },
  lassi: { bg1: '#1e40af', bg2: '#0f172a', border: '#93c5fd', accent: '#e0f2fe', glyph: '🐕', label: 'LAS' }
};

function getCategoryStyle(entityId: string): EmblemStyle {
  if (SPECIAL_STYLES[entityId]) return SPECIAL_STYLES[entityId];
  const item = CATALOG_BY_ID[entityId];
  if (!item) {
    return { bg1: '#1e293b', bg2: '#0f172a', border: '#64748b', accent: '#cbd5e1', glyph: '⚔️', label: entityId.slice(0, 3).toUpperCase() };
  }

  const initials = item.namePt
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || item.namePt.slice(0, 2).toUpperCase();

  if (item.category === 'equipment') {
    const isEpic = item.rarity === 'epic';
    return {
      bg1: isEpic ? '#6b21a8' : '#1e40af',
      bg2: isEpic ? '#2e1065' : '#0f172a',
      border: isEpic ? '#e879f9' : '#38bdf8',
      accent: isEpic ? '#fae8ff' : '#bae6fd',
      glyph: isEpic ? '✦' : '◆',
      label: initials
    };
  }
  if (item.category === 'spell' || item.category === 'dark_spell') {
    return {
      bg1: item.category === 'dark_spell' ? '#312e81' : '#1d4ed8',
      bg2: '#0f172a',
      border: item.category === 'dark_spell' ? '#a855f7' : '#38bdf8',
      accent: '#f0abfc',
      glyph: '✨',
      label: initials
    };
  }
  if (item.category === 'troop' || item.category === 'dark_troop') {
    return {
      bg1: item.category === 'dark_troop' ? '#3b0764' : '#7c2d12',
      bg2: '#0f172a',
      border: item.category === 'dark_troop' ? '#c084fc' : '#f59e0b',
      accent: '#fde68a',
      glyph: '⚔️',
      label: initials
    };
  }
  if (item.category === 'siege') {
    return { bg1: '#713f12', bg2: '#1c1917', border: '#eab308', accent: '#fef08a', glyph: '🪵', label: initials };
  }
  if (item.category === 'trap') {
    return { bg1: '#3f3f46', bg2: '#18181b', border: '#ef4444', accent: '#fca5a5', glyph: '💣', label: initials };
  }
  if (item.category === 'building_resource') {
    return { bg1: '#78350f', bg2: '#292524', border: '#fbbf24', accent: '#fef08a', glyph: '🪙', label: initials };
  }
  return { bg1: '#334155', bg2: '#0f172a', border: '#94a3b8', accent: '#e2e8f0', glyph: '🛡️', label: initials };
}

/**
 * Cache em memória de PNGs locais já recortados (remove excesso de bordas transparentes
 * para que ícones pequenos ou com muito espaço vazio preencham melhor o quadro da UI).
 */
const trimmedIconCache = new Map<string, string>();

function autoTrimLoadedImage(img: HTMLImageElement, srcKey: string): string | null {
  const cached = trimmedIconCache.get(srcKey);
  if (cached) return cached;

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h || w > 1024 || h > 1024) return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowOffset + x * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return null;
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;

    // Só recorta se houver mais de ~14% de margem transparente desperdiçada
    if (cw >= w * 0.86 && ch >= h * 0.86) {
      trimmedIconCache.set(srcKey, srcKey);
      return null;
    }

    const side = Math.max(cw, ch);
    const pad = Math.max(2, Math.round(side * 0.05));
    const outSize = side + pad * 2;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outSize;
    outCanvas.height = outSize;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const dx = Math.round((outSize - cw) / 2);
    const dy = Math.round((outSize - ch) / 2);
    outCtx.drawImage(canvas, minX, minY, cw, ch, dx, dy, cw, ch);

    const trimmedUrl = outCanvas.toDataURL('image/png');
    trimmedIconCache.set(srcKey, trimmedUrl);
    return trimmedUrl;
  } catch {
    // Imagens cross-origin sem CORS (ex: API externa) seguem renderização padrão
    return null;
  }
}

/**
 * Renderiza o ícone do Clash of Clans com cascata automática:
 * 1) Asset local opcional em /game-assets/official/<categoria>/<id>.png
 * 2) URL oficial da API do Clash of Clans (se fornecida)
 * 3) Emblema vetorial estilizado de alta nitidez (GPL fallback) para zero imagens quebradas.
 */
export const GameIcon: React.FC<GameIconProps> = ({
  entityId,
  size = 42,
  className = '',
  heroBadgeId,
  apiIconUrl,
  title
}) => {
  const catalogItem = CATALOG_BY_ID[entityId];
  const officialSrc = catalogItem
    ? `./game-assets/official/${catalogItem.iconAssetPath}`
    : `./game-assets/official/flat/${entityId}.png`;

  const [imgStage, setImgStage] = useState<'official' | 'api' | 'fallback'>('official');
  const [adaptedSrc, setAdaptedSrc] = useState<string | null>(() => {
    const cached = trimmedIconCache.get(officialSrc);
    return cached && cached !== officialSrc ? cached : null;
  });

  useEffect(() => {
    setImgStage('official');
    const cached = trimmedIconCache.get(officialSrc);
    setAdaptedSrc(cached && cached !== officialSrc ? cached : null);
  }, [officialSrc, apiIconUrl]);

  const style = getCategoryStyle(entityId);

  const rawSrc =
    imgStage === 'official' ? officialSrc : imgStage === 'api' && apiIconUrl ? apiIconUrl : null;
  const currentSrc = imgStage === 'official' && adaptedSrc ? adaptedSrc : rawSrc;

  const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (imgStage !== 'official' || adaptedSrc) return;
    const trimmed = autoTrimLoadedImage(e.currentTarget, officialSrc);
    if (trimmed && trimmed !== officialSrc) {
      setAdaptedSrc(trimmed);
    }
  };

  const handleImgError = () => {
    if (imgStage === 'official' && apiIconUrl) {
      setImgStage('api');
    } else {
      setImgStage('fallback');
    }
  };

  const padClass = size <= 26 ? 'p-0' : size <= 36 ? 'p-0.5' : 'p-1';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      title={title ?? catalogItem?.namePt ?? entityId}
    >
      {currentSrc ? (
        <img
          src={currentSrc}
          alt={catalogItem?.namePt ?? entityId}
          onLoad={handleImgLoad}
          onError={handleImgError}
          className={`h-full w-full rounded-xl object-contain border border-slate-700/70 bg-obsidian-950/90 ${padClass} shadow`}
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className="rounded-xl shadow-md"
          aria-label={catalogItem?.namePt ?? entityId}
        >
          <defs>
            <linearGradient id={`g_${entityId}_${size}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={style.bg1} />
              <stop offset="100%" stopColor={style.bg2} />
            </linearGradient>
          </defs>
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="14"
            fill={`url(#g_${entityId}_${size})`}
            stroke={style.border}
            strokeWidth="3"
          />
          <rect
            x="6"
            y="6"
            width="52"
            height="22"
            rx="9"
            fill="rgba(255,255,255,0.08)"
          />
          <text
            x="32"
            y="33"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="24"
          >
            {style.glyph}
          </text>
          <text
            x="32"
            y="53"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={style.accent}
            fontFamily="system-ui, sans-serif"
          >
            {style.label}
          </text>
        </svg>
      )}

      {heroBadgeId && (
        <div
          className="absolute -bottom-1.5 -right-1.5 rounded-full ring-2 ring-obsidian-950 shadow-lg"
          title={`Herói: ${CATALOG_BY_ID[heroBadgeId]?.namePt ?? heroBadgeId}`}
        >
          <GameIcon entityId={heroBadgeId} size={Math.max(18, Math.round(size * 0.48))} />
        </div>
      )}
    </div>
  );
};
