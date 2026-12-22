// Candle drawings, used when a product has no photo. Shared by the shop and the admin page.
"use strict";
(function () {
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="rg-fg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFF8E1"/><stop offset=".35" stop-color="#FFD76A"/><stop offset="1" stop-color="#F08A24"/></linearGradient>
    <linearGradient id="rg-gold" x1="0" x2="1"><stop offset="0" stop-color="#8C6420"/><stop offset=".45" stop-color="#F0CE7C"/><stop offset="1" stop-color="#7C561A"/></linearGradient>
    <linearGradient id="rg-shade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".14"/><stop offset=".35" stop-color="#fff" stop-opacity=".25"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
    <radialGradient id="rg-halo"><stop offset="0" stop-color="#FFD36B" stop-opacity=".55"/><stop offset=".5" stop-color="#F5A623" stop-opacity=".12"/><stop offset="1" stop-color="#F5A623" stop-opacity="0"/></radialGradient>
  </defs></svg>`;
  document.addEventListener("DOMContentLoaded", () => document.body.insertAdjacentHTML("afterbegin", defs));

  const flame = (x, y, s) => `<path class="fl" d="M${x} ${y - 26 * s}c${8 * s} ${11 * s} ${11 * s} ${20 * s} ${6 * s} ${27 * s}a${6 * s} ${6 * s} 0 0 1-${12 * s} 0c-${5 * s}-${7 * s}-${2 * s}-${16 * s} ${6 * s}-${27 * s}Z" fill="url(#rg-fg)"/>`;
  const daisy = (r, col, ctr) => Array.from({ length: 12 }, (_, k) => `<ellipse cx="0" cy="${-r * 0.55}" rx="${r * 0.18}" ry="${r * 0.5}" fill="${col}" transform="rotate(${k * 30})"/>`).join("") + `<circle r="${r * 0.28}" fill="${ctr}"/>`;
  const safe = (c) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#FFF6E4");

  const ART = {
    pillar: (c) => `<ellipse cx="80" cy="132" rx="40" ry="6" fill="#000" opacity=".08"/><path d="M50 52h60v72q0 8-30 8t-30-8Z" fill="${c}"/><path d="M50 52h60v72q0 8-30 8t-30-8Z" fill="url(#rg-shade)"/><ellipse cx="80" cy="52" rx="30" ry="6" fill="${c}"/><ellipse cx="80" cy="53" rx="22" ry="3.5" fill="#000" opacity=".06"/><rect x="58" y="88" width="44" height="20" rx="3" fill="#FFFDF8" stroke="#C99536"/><path d="M80 52v-8" stroke="#2A1A0E" stroke-width="2.5"/>${flame(80, 44, 1)}`,
    floral: (c) => `<ellipse cx="80" cy="120" rx="56" ry="12" fill="#000" opacity=".08"/><ellipse cx="80" cy="96" rx="54" ry="22" fill="url(#rg-gold)"/><path d="M26 96v12q54 30 108 0V96" fill="url(#rg-gold)"/><ellipse cx="80" cy="94" rx="48" ry="18" fill="${c}"/><g transform="translate(80 92) scale(1 .42)">${daisy(40, "#FFFDF5", "#F2B705")}</g>${flame(80, 90, 1)}`,
    jar: (c) => `<ellipse cx="80" cy="128" rx="44" ry="8" fill="#000" opacity=".08"/><path d="M42 50h76v68q0 10-10 10H52q-10 0-10-10Z" fill="url(#rg-gold)"/><path d="M48 58h64v56H48Z" fill="${c}" opacity=".92"/><ellipse cx="80" cy="58" rx="32" ry="5" fill="#FFFBF1"/><circle cx="80" cy="92" r="16" fill="none" stroke="#B5832A" stroke-width="2.5"/><path d="M72 98q8-16 16 0M80 82v6" stroke="#B5832A" stroke-width="2.5" fill="none" stroke-linecap="round"/><ellipse cx="80" cy="50" rx="38" ry="6" fill="#E6C06B"/><path d="M80 58v-8" stroke="#2A1A0E" stroke-width="2.5"/>${flame(80, 48, 1)}`,
    flower: (c) => `<ellipse cx="80" cy="122" rx="54" ry="10" fill="#000" opacity=".08"/><ellipse cx="80" cy="102" rx="52" ry="18" fill="#E2DCD0"/><ellipse cx="80" cy="96" rx="50" ry="16" fill="${c}" opacity=".95"/><g transform="translate(70 94) scale(1 .5)">${daisy(30, "#F0703A", "#F7C948")}</g><g transform="translate(104 98) scale(1 .5)">${daisy(16, "#E0384A", "#F7C948")}</g><ellipse cx="46" cy="100" rx="10" ry="4" fill="#4E9A5B"/>${flame(80, 90, 0.9)}`,
    urli: (c) => `<ellipse cx="80" cy="124" rx="58" ry="10" fill="#000" opacity=".08"/><path d="M20 90q8 0 10 6t10 0 10 6 10 0 10 6 10 0 10 6 10 0 10 6 10 0 10 6 10 0q-2 26-60 30T20 90Z" fill="url(#rg-gold)"/><ellipse cx="80" cy="92" rx="56" ry="14" fill="#F7E6C4"/><ellipse cx="80" cy="92" rx="46" ry="10" fill="${c}" opacity=".55"/><ellipse cx="58" cy="94" rx="12" ry="5" fill="#4E9A5B" transform="rotate(-15 58 94)"/><ellipse cx="104" cy="94" rx="12" ry="5" fill="#4E9A5B" transform="rotate(15 104 94)"/><g transform="translate(80 90) scale(1 .5)">${daisy(22, "#F08AA0", "#F7C948")}</g>${flame(80, 86, 0.9)}`,
    poker: (c) => `<ellipse cx="80" cy="130" rx="44" ry="8" fill="#000" opacity=".08"/><path d="M38 46h84l-6 76q-1 8-9 8H53q-8 0-9-8Z" fill="#DCE7EA" opacity=".7"/><path d="M44 66h72l-4 52q-1 6-7 6H55q-6 0-7-6Z" fill="${c}"/><ellipse cx="80" cy="66" rx="36" ry="7" fill="${c}" stroke="#E6E6E6"/><path d="M64 60c-10-10-22 2-10 12l10 8 10-8c12-10 0-22-10-12Z" fill="#D62C3C"/><path d="M96 58c-10-10-22 2-10 12l10 8 10-8c12-10 0-22-10-12Z" fill="#E5414F"/><path d="M80 66v-10" stroke="#2A1A0E" stroke-width="2.5"/>${flame(80, 54, 0.9)}`,
    bubble: (c) => `<ellipse cx="80" cy="130" rx="48" ry="8" fill="#000" opacity=".08"/>${[0, 1, 2].map((r) => [0, 1, 2].map((k) => `<circle cx="${50 + k * 30}" cy="${66 + r * 26}" r="16" fill="${r === 2 ? c : "#FFFFFF"}" stroke="#EADFC8"/><circle cx="${45 + k * 30}" cy="${60 + r * 26}" r="4" fill="#fff" opacity=".8"/>`).join("")).join("")}<path d="M80 52v-10" stroke="#2A1A0E" stroke-width="2.5"/>${flame(80, 40, 0.9)}`,
    daisy: (c) => `<ellipse cx="80" cy="112" rx="66" ry="16" fill="#9FD3E0" opacity=".45"/><ellipse cx="80" cy="110" rx="50" ry="10" fill="#BDE3EC" opacity=".6"/><g transform="translate(80 94) scale(1 .55)">${daisy(48, c, "#FFFFFF")}${daisy(30, "#F7F1E7", "#FFFFFF")}<g opacity=".35">${daisy(30, c, "#FFFFFF")}</g></g>${flame(80, 90, 0.9)}`,
  };

  // The colour of the wall behind each candle in the shop.
  const GROUND = { pillar: "#5B1A2A", floral: "#1F5A45", jar: "#8E1426", flower: "#F2A7B0", urli: "#17414F", poker: "#F6C9CC", bubble: "#C8142F", daisy: "#0E4A58" };

  window.RArt = {
    ground: (kind) => GROUND[kind] || GROUND.pillar,
    kinds: Object.keys(ART),
    names: { pillar: "Pillar candle", floral: "Floral tea light", jar: "Glass jar", flower: "Flower tea light", urli: "Diya urli", poker: "Glass with hearts", bubble: "Bubble candle", daisy: "Floating daisy" },
    draw: (kind, color) => `<svg viewBox="0 0 160 140" aria-hidden="true">${(ART[kind] || ART.pillar)(safe(color))}</svg>`,
  };
})();
