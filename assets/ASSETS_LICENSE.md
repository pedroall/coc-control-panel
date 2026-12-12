# Licença de Assets do Jogo & Aviso Legal (Supercell Fan Content Policy)

## Separação de Licenças
- **Código-fonte da aplicação** (`/shared`, `/server`, `/client/src`, `/scripts`, vetores SVG próprios): licenciado sob **GNU GPLv3** (consulte `/LICENSE`).
- **Assets oficiais do Supercell Fan Kit** (`/client/public/game-assets/official/`): **NÃO são licenciados sob GPLv3** (consulte `/client/public/game-assets/official/LICENSE.md`). Todos os direitos autorais, marcas registradas e imagens oficiais pertencem exclusivamente à **Supercell Oy** e são usados estritamente em caráter não-comercial sob a **Supercell Fan Content Policy**.

## Aviso Legal Obrigatório (Supercell Fan Content Policy)
> *This material is unofficial and is not endorsed by Supercell. For more information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.*

> Este material não é oficial e não é endossado pela Supercell. Para mais informações, consulte a Política de Conteúdo de Fãs da Supercell: https://supercell.com/en/fan-content-policy/

## Exibição de Ícones
O componente `GameIcon` busca os ícones nesta ordem:
1. PNG oficial do **Supercell Fan Kit** em `/game-assets/official/<categoria>/<id>.png` (regido pela Fan Content Policy, excluído da GPLv3);
2. URL oficial retornada pela API do Clash of Clans (quando sincronizado via `#TAG`);
3. Emblema vetorial próprio de alta definição (SVG GPL) como fallback garantido para zero imagens quebradas.
