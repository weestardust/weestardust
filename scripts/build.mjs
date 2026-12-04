#!/usr/bin/env node
// Gera os cartões SVG do perfil (tema escuro e claro) e o README.md a partir de profile.json.
// Uso: node scripts/build.mjs   (sem dependências)

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = join(ROOT, 'scripts', 'icons');
const OUT = join(ROOT, 'assets');
const profile = JSON.parse(readFileSync(join(ROOT, 'profile.json'), 'utf8'));
const USER = profile.username;

// ---------------------------------------------------------------- temas

const THEMES = {
  dark: {
    bg: ['#03121a', '#05222c', '#0a3c46'],
    star: '#e9fdff', starOp: 0.85,
    text: '#e9fbff', muted: '#8fb9c3', gray: '#9198a1',
    accent: '#2fd4c0', accent2: '#4fb3ff', accent3: '#9ff5d6',
    border: '#2fd4c0', borderOp: 0.28,
    chip: '#ffffff', chipOp: 0.05,
    pill: '#0d1a20',
    nebula: 0.34, glow: 0.55,
    planet: ['#d4fff3', '#25b5ad', '#0b3a5e'],
    sun: ['#fffbe8', '#ffd76e', '#ff9d3c'],
  },
  light: {
    bg: ['#f8fefe', '#e5f6f5', '#dbeefc'],
    star: '#16808c', starOp: 0.55,
    text: '#0b2730', muted: '#4b6c76', gray: '#59636e',
    accent: '#0b968b', accent2: '#1d78c0', accent3: '#0c9f74',
    border: '#0b968b', borderOp: 0.24,
    chip: '#ffffff', chipOp: 0.75,
    pill: '#f6f8fa',
    nebula: 0.28, glow: 0.3,
    planet: ['#d8fff5', '#22b0a6', '#145a88'],
    sun: ['#fffdf0', '#ffcf4d', '#f28a1f'],
  },
};

const SANS = "'Segoe UI Variable Display','Segoe UI',Inter,system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif";
const MONO = "ui-monospace,'Cascadia Code','SF Mono',Menlo,Consolas,'Liberation Mono',monospace";
const W = 840; // largura dos cartões cheios (coluna do README no GitHub)

// ---------------------------------------------------------------- utilitários

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;

function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353), (h = (h << 13) | (h >>> 19));
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (c) => c.replace('#', '').match(/../g).map((x) => parseInt(x, 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
function lum(c) {
  const [r, g, b] = hex(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Clareia/escurece uma cor de marca até ficar legível sobre o fundo.
function legible(color, bg, min = 3) {
  const toward = lum(bg) < 0.3 ? '#ffffff' : '#000000';
  for (let t = 0; t <= 1; t += 0.05) { const c = mix(color, toward, t); if (contrast(c, bg) >= min) return c; }
  return toward;
}

const iconCache = {};
function icon(name, x, y, size, fill) {
  if (!(name in iconCache)) {
    const f = join(ICONS, `${name}.svg`);
    const src = existsSync(f) ? readFileSync(f, 'utf8') : '';
    const rule = /fill-rule="evenodd"/.test(src) ? ' fill-rule="evenodd"' : '';
    iconCache[name] = [...src.matchAll(/ d="([^"]+)"/g)].map((m) => `<path${rule} d="${m[1]}"`);
  }
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${size / 24})">${iconCache[name].map((p) => `${p} fill="${fill}"/>`).join('')}</g>`;
}

// estrela de 4 pontas
const sparkle = (cx, cy, r, fill, extra = '') =>
  `<path d="M${r1(cx)} ${r1(cy - r)}Q${r1(cx)} ${r1(cy)} ${r1(cx + r)} ${r1(cy)}Q${r1(cx)} ${r1(cy)} ${r1(cx)} ${r1(cy + r)}Q${r1(cx)} ${r1(cy)} ${r1(cx - r)} ${r1(cy)}Q${r1(cx)} ${r1(cy)} ${r1(cx)} ${r1(cy - r)}Z" fill="${fill}"${extra}/>`;

function starfield(w, h, n, seed, T) {
  const rand = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = r1(rand() * w), y = r1(rand() * h), r = r1(0.35 + rand() ** 3 * 1.3);
    const op = r1((0.25 + rand() * 0.6) * T.starOp);
    out += rand() < 0.35
      ? `<circle class="tw" cx="${x}" cy="${y}" r="${r}" fill="${T.star}" opacity="${op}" style="animation-duration:${r1(2.5 + rand() * 4)}s;animation-delay:-${r1(rand() * 6)}s"/>`
      : `<circle cx="${x}" cy="${y}" r="${r}" fill="${T.star}" opacity="${op}"/>`;
  }
  for (let i = 0; i < Math.max(2, n / 40); i++) {
    const x = rand() * w, y = rand() * h;
    out += sparkle(x, y, 2.5 + rand() * 2.5, T.star, ` class="tw" opacity="${r1(0.5 * T.starOp + 0.3)}" style="animation-duration:${r1(3 + rand() * 3)}s;animation-delay:-${r1(rand() * 5)}s"`);
  }
  return out;
}

const STYLE = `<style>
.s{font-family:${SANS}}.m{font-family:${MONO}}
@keyframes tw{0%,100%{opacity:.15}50%{opacity:1}}
.tw{animation:tw 4s ease-in-out infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.cur{animation:blink 1.1s steps(1) infinite}
@keyframes shoot{0%{transform:translate(0,0);opacity:0}3%{opacity:1}14%{transform:translate(300px,120px);opacity:0}100%{transform:translate(300px,120px);opacity:0}}
.shoot{animation:shoot 8s ease-out infinite}
@keyframes float{0%,100%{transform:translate(0,0)}50%{transform:translate(0,-6px)}}
.float{animation:float 7s ease-in-out infinite}
@keyframes drift{0%,100%{transform:translate(0,0)}33%{transform:translate(5px,-4px)}66%{transform:translate(-3px,3px)}}
.drift{animation:drift 9s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:.75}50%{opacity:1}}
.pulse{animation:pulse 4s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.tw,.cur,.shoot,.float,.drift,.pulse{animation:none}}
</style>`;

// Cartão base: fundo em degradê, nebulosa, campo de estrelas e borda.
function card(w, h, T, { seed, stars = 90, label, nebula = [[0.15, 0.2], [0.85, 0.9]], bg = true }, inner) {
  const neb = nebula.map(([fx, fy], i) =>
    `<ellipse cx="${r1(fx * w)}" cy="${r1(fy * h)}" rx="${r1(w * 0.38)}" ry="${r1(h * 0.75)}" fill="url(#n${i})"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.bg[0]}"/><stop offset=".55" stop-color="${T.bg[1]}"/><stop offset="1" stop-color="${T.bg[2]}"/></linearGradient>
<radialGradient id="n0"><stop offset="0" stop-color="${T.accent}" stop-opacity="${T.nebula}"/><stop offset="1" stop-color="${T.accent}" stop-opacity="0"/></radialGradient>
<radialGradient id="n1"><stop offset="0" stop-color="${T.accent3}" stop-opacity="${r1(T.nebula * 0.7)}"/><stop offset="1" stop-color="${T.accent3}" stop-opacity="0"/></radialGradient>
<radialGradient id="n2"><stop offset="0" stop-color="${T.accent2}" stop-opacity="${r1(T.nebula * 0.6)}"/><stop offset="1" stop-color="${T.accent2}" stop-opacity="0"/></radialGradient>
<linearGradient id="tg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${T.accent2}"/><stop offset=".5" stop-color="${T.accent}"/><stop offset="1" stop-color="${T.accent3}"/></linearGradient>
<filter id="blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
<clipPath id="clip"><rect width="${w}" height="${h}" rx="18"/></clipPath>
</defs>
${STYLE}
${bg ? `<rect width="${w}" height="${h}" rx="18" fill="url(#bg)"/>` : ''}
<g clip-path="url(#clip)">${bg ? neb : ''}${starfield(w, h, stars, seed, T)}</g>
${bg ? `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="17.5" fill="none" stroke="${T.border}" stroke-opacity="${T.borderOp}"/>` : ''}
${inner}
</svg>`;
}

const sectionLabel = (x, y, text, T) =>
  sparkle(x + 6, y - 4, 6, T.accent3) +
  `<text class="m" x="${x + 20}" y="${y}" font-size="12" letter-spacing="3" font-weight="600" fill="${T.accent}">${esc(text.toUpperCase())}</text>`;

const ellipsePath = (cx, cy, rx, ry) =>
  `M${r1(cx - rx)} ${r1(cy)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;

// esfera com degradê e sombra, cores [claro, médio, escuro]
function sphere(cx, cy, r, colors, id, extra = '') {
  const [hi, mid, lo] = colors;
  return `<defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${hi}"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></radialGradient></defs>
<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r}" fill="url(#${id})"${extra}/>`;
}

// Planeta com anel. A parte da frente do anel (e da lua, se houver) é desenhada por cima do planeta.
function ringedPlanet(cx, cy, r, T, { tilt = -16, op = 1, id = 'p', moon = false } = {}) {
  const mid = T.planet[1];
  const ring = (o1, o2) => `<ellipse cx="${cx}" cy="${cy}" rx="${r1(r * 1.85)}" ry="${r1(r * 0.36)}" fill="none" stroke="${T.accent2}" stroke-opacity="${o1}" stroke-width="${r1(r * 0.07)}"/>
<ellipse cx="${cx}" cy="${cy}" rx="${r1(r * 1.62)}" ry="${r1(r * 0.3)}" fill="none" stroke="${T.accent3}" stroke-opacity="${o2}" stroke-width="${r1(r * 0.04)}"/>`;
  const moonEl = moon
    ? `<circle r="${r1(r * 0.11)}" fill="${T.accent3}"><animateMotion dur="11s" repeatCount="indefinite" path="${ellipsePath(cx, cy, r1(r * 1.45), r1(r * 0.42))}"/></circle>`
    : '';
  return `<defs>
<radialGradient id="${id}h"><stop offset=".55" stop-color="${mid}" stop-opacity=".45"/><stop offset="1" stop-color="${mid}" stop-opacity="0"/></radialGradient>
<clipPath id="${id}f"><rect x="${cx - r * 3}" y="${cy}" width="${r * 6}" height="${r * 3}"/></clipPath>
<clipPath id="${id}b"><rect x="${cx - r * 3}" y="${cy - r * 3}" width="${r * 6}" height="${r * 3}"/></clipPath>
</defs>
<g opacity="${op}" transform="rotate(${tilt} ${cx} ${cy})">
<circle cx="${cx}" cy="${cy}" r="${r1(r * 1.6)}" fill="url(#${id}h)"/>
${ring(0.55, 0.45)}
${moon ? `<g clip-path="url(#${id}b)">${moonEl}</g>` : ''}
${sphere(cx, cy, r, T.planet, `${id}g`)}
<g clip-path="url(#${id}f)">${ring(0.8, 0.7)}</g>
${moon ? `<g clip-path="url(#${id}f)">${moonEl}</g>` : ''}
</g>`;
}

// planetinha simples que flutua (classe float ou drift), com crateras opcionais
function smallPlanet(cx, cy, r, colors, id, { cls = 'float', dur = 7, delay = 0, craters = false } = {}) {
  const cr = craters
    ? `<circle cx="${r1(cx - r * 0.3)}" cy="${r1(cy + r * 0.15)}" r="${r1(r * 0.22)}" fill="#000" opacity=".15"/><circle cx="${r1(cx + r * 0.35)}" cy="${r1(cy - r * 0.3)}" r="${r1(r * 0.14)}" fill="#000" opacity=".12"/>`
    : '';
  return `<g class="${cls}" style="animation-duration:${dur}s;animation-delay:-${delay}s">
<circle cx="${cx}" cy="${cy}" r="${r1(r * 1.9)}" fill="${colors[1]}" opacity=".12"/>
${sphere(cx, cy, r, colors, id)}${cr}</g>`;
}

// Marte com o raio do Aladdin Sane — "Life on Mars?"
function mars(cx, cy, r, T) {
  const bolt = (s, dx = 0, dy = 0) => {
    const pts = [[-0.32, -0.95], [0.16, -0.95], [-0.05, -0.18], [0.3, -0.18], [-0.26, 0.95], [-0.08, 0.12], [-0.42, 0.12]];
    return pts.map(([x, y]) => `${r1(cx + dx + x * r * s)},${r1(cy + dy + y * r * s)}`).join(' ');
  };
  return `<defs>
<radialGradient id="mg" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffc39a"/><stop offset=".45" stop-color="#e0623a"/><stop offset="1" stop-color="#6d1d10"/></radialGradient>
<radialGradient id="mh"><stop offset=".55" stop-color="#ff7a4d" stop-opacity=".35"/><stop offset="1" stop-color="#ff7a4d" stop-opacity="0"/></radialGradient>
<clipPath id="mc"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
</defs>
<g class="float" style="animation-duration:8s">
<circle cx="${cx}" cy="${cy}" r="${r1(r * 1.7)}" fill="url(#mh)"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#mg)"/>
<g clip-path="url(#mc)" opacity=".9">
<circle cx="${r1(cx + r * 0.45)}" cy="${r1(cy + r * 0.4)}" r="${r1(r * 0.16)}" fill="#000" opacity=".14"/>
<circle cx="${r1(cx - r * 0.55)}" cy="${r1(cy - r * 0.45)}" r="${r1(r * 0.1)}" fill="#000" opacity=".12"/>
<polygon points="${bolt(0.92)}" fill="#e8312f" stroke="#e8312f" stroke-width="3" stroke-linejoin="round"/>
<polygon points="${bolt(0.5, -0.03 * r, 0)}" fill="#3aa6f2"/>
</g>
</g>
<text class="m" x="${cx}" y="${r1(cy + r + 30)}" font-size="12" text-anchor="middle" fill="${T.muted}" letter-spacing="1">life on mars<tspan fill="#e8613a">?</tspan></text>`;
}

// ---------------------------------------------------------------- cartões

function hero(T) {
  const h = 280;
  const constel = [[566, 40], [598, 62], [632, 44], [664, 58], [650, 30]];
  const inner = `
<g class="shoot"><line x1="40" y1="0" x2="130" y2="38" stroke="url(#sh)" stroke-width="2" stroke-linecap="round"/></g>
<defs><linearGradient id="sh" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="130" y2="38"><stop offset="0" stop-color="${T.star}" stop-opacity="0"/><stop offset="1" stop-color="${T.star}"/></linearGradient></defs>
<polyline points="${constel.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${T.accent}" stroke-opacity=".45" stroke-width="1"/>
${constel.map(([x, y], i) => sparkle(x, y, i === 2 ? 5 : 3.5, T.star, ` opacity="${T.starOp}"`)).join('')}
${smallPlanet(515, 118, 7, [T.accent3, T.accent, mix(T.accent, '#000000', 0.45)], 'sp1', { cls: 'drift', dur: 10 })}
${smallPlanet(585, 232, 15, ['#cfe9ff', T.accent2, mix(T.accent2, '#000000', 0.55)], 'sp2', { dur: 6, delay: 2, craters: true })}
${smallPlanet(800, 250, 9, [T.planet[0], T.accent, mix(T.accent, '#000000', 0.5)], 'sp3', { cls: 'drift', dur: 12, delay: 4 })}
<g class="float">${ringedPlanet(700, 150, 60, T, { moon: true })}</g>
<text class="m" x="48" y="88" font-size="16" fill="${T.muted}">${esc(profile.greeting)}</text>
<text class="s" x="46" y="160" font-size="68" font-weight="800" letter-spacing="-1.5" fill="url(#tg)" filter="url(#blur)" opacity="${T.glow}">${esc(USER)}</text>
<text class="s" x="46" y="160" font-size="68" font-weight="800" letter-spacing="-1.5" fill="url(#tg)">${esc(USER)}</text>
${sparkle(56, 205, 7, T.accent3)}
<text class="s" x="72" y="211" font-size="17" fill="${T.text}">${esc(profile.location)}</text>
<g fill="none" stroke="${T.accent2}" stroke-width="1.3"><circle cx="56" cy="236" r="6"/><path d="M56 227v4M56 241v4M47 236h4M61 236h4"/></g>
<circle class="tw" cx="56" cy="236" r="1.8" fill="${T.accent2}" style="animation-duration:1.6s"/>
<text class="m" x="72" y="241" font-size="13" letter-spacing="1.5" fill="${T.accent2}">${esc(profile.coordinates)}</text>`;
  return card(W, h, T, { seed: 'hero', stars: 150, label: `${profile.greeting} Eu sou ${USER}, de ${profile.location}.`, nebula: [[0.2, 0.15], [0.85, 0.65], [0.5, 1.1]] }, inner);
}

function pill(s, T) {
  const h = 48, w = Math.round(54 + s.label.length * 8.6 + 22);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(s.label)}">
<title>${esc(s.label)}</title>${STYLE}
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.accent2}"/><stop offset=".5" stop-color="${T.accent}"/><stop offset="1" stop-color="${T.accent3}"/></linearGradient></defs>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${h / 2 - 1}" fill="${T.pill}" stroke="url(#b)" stroke-opacity=".7" stroke-width="1.5"/>
${s.glyph
    ? `<text x="31" y="33" font-family="Georgia,'Times New Roman',Times,serif" font-size="25" text-anchor="middle" fill="${T.gray}">${esc(s.glyph)}</text>`
    : icon(s.icon, 20, 13, 22, T.gray)}
<text class="s" x="54" y="30" font-size="15" font-weight="600" fill="${T.text}">${esc(s.label)}</text>
${sparkle(w - 18, 14, 3, T.accent3, ' class="tw" style="animation-duration:3s"')}
</svg>`;
}

function about(T) {
  const rows = [];
  for (const { cmd, out } of profile.about) rows.push({ cmd }, { out });
  rows.push({ cursor: true });
  const top = 82, lh = 27, h = Math.max(230, top + (rows.length - 1) * lh + 34);
  const prompt = `<tspan fill="${T.accent2}">✦ ~</tspan> <tspan fill="${T.accent}">$</tspan> `;
  const body = rows.map((r, i) => {
    const y = top + i * lh;
    if (r.cursor) return `<text class="m" x="32" y="${y}" font-size="15" xml:space="preserve">${prompt}</text><rect class="cur" x="90" y="${y - 14}" width="9" height="18" fill="${T.accent3}"/>`;
    if (r.cmd) return `<text class="m" x="32" y="${y}" font-size="15" fill="${T.text}" xml:space="preserve">${prompt}${esc(r.cmd)}</text>`;
    return `<text class="m" x="32" y="${y}" font-size="15" fill="${T.muted}">${esc(r.out)}</text>`;
  }).join('\n');
  const inner = `
<rect x="1" y="1" width="${W - 2}" height="42" rx="17" fill="${T.star}" fill-opacity=".05"/>
<line x1="1" y1="44" x2="${W - 1}" y2="44" stroke="${T.border}" stroke-opacity="${T.borderOp}"/>
<circle cx="26" cy="22" r="6" fill="${T.accent3}"/><circle cx="46" cy="22" r="6" fill="${T.accent}"/><circle cx="66" cy="22" r="6" fill="${T.accent2}"/>
<text class="m" x="${W / 2}" y="27" font-size="13" text-anchor="middle" fill="${T.muted}">sobre mim — ~/${esc(USER)}</text>
${mars(700, h / 2 + 8, 46, T)}
${body}`;
  return card(W, h, T, { seed: 'about', stars: 70, label: 'Sobre mim: ' + profile.about.map((a) => a.out).join(' · ') + '. Ao lado, Marte com o raio do Aladdin Sane: Life on Mars?', nebula: [[0.9, 0.6], [0.1, 1]] }, inner);
}

function stack(T) {
  const cols = 5, gap = 14, cw = (W - 56 - gap * (cols - 1)) / cols, ch = 46;
  const rows = Math.ceil(profile.stack.length / cols);
  const top = 62, h = top + rows * (ch + gap) + 14;
  const chipBg = mix(T.bg[1], T.chip, T.chipOp);
  const chips = profile.stack.map((t, i) => {
    const x = 28 + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
    return `<rect x="${r1(x)}" y="${y}" width="${r1(cw)}" height="${ch}" rx="12" fill="${T.chip}" fill-opacity="${T.chipOp}" stroke="${T.border}" stroke-opacity="${T.borderOp}"/>
${icon(t.icon, x + 14, y + 12, 22, legible(t.color, chipBg, 3))}
<text class="s" x="${r1(x + 46)}" y="${y + 29}" font-size="15" font-weight="600" fill="${T.text}">${esc(t.name)}</text>`;
  }).join('\n');
  return card(W, h, T, { seed: 'stack', stars: 70, label: 'Tech stack: ' + profile.stack.map((t) => t.name).join(', '), nebula: [[0.05, 0.1], [0.95, 0.9]] },
    sectionLabel(28, 40, 'tech stack', T) + chips);
}

// Sistema solar: sol no meio, planetas em órbita. Projetos públicos têm nome; os privados
// orbitam como planetas "confidenciais": no lugar do nome, as coordenadas celestes de uma estrela
// ou exoplaneta de verdade.
// Referência ao Guia do Mochileiro das Galáxias: o selo DON'T PANIC e a toalha.
// Ascensão reta e declinação (J2000), arredondadas ao minuto. O nome não aparece no cartão.
const SKY_CODES = [
  ["Sirius", "06h45 −16°43"], ["Betelgeuse", "05h55 +07°24"], ["Vega", "18h37 +38°47"],
  ["Polaris", "02h32 +89°16"], ["Proxima Centauri b", "14h30 −62°41"], ["Antares", "16h29 −26°26"],
  ["TRAPPIST-1e", "23h06 −05°02"], ["Kepler-452b", "19h44 +44°17"], ["51 Pegasi b", "22h57 +20°46"],
  ["Rigel", "05h15 −08°12"], ["Aldebaran", "04h36 +16°31"], ["Arcturus", "14h16 +19°11"],
];

function solarSystem(T) {
  const h = 430, cx = W / 2, cy = 214;
  const dark = (c, k = 0.5) => mix(c, '#000000', k);
  const named = [
    ['#d6ecff', T.accent2, dark(T.accent2, 0.55)],
    [T.planet[0], T.accent, dark(T.accent)],
    [T.accent3, T.accent3, dark(T.accent3, 0.55)],
  ];
  const others = [
    ['#d6ecff', T.accent2, dark(T.accent2, 0.55)],
    [T.planet[0], T.accent, dark(T.accent)],
    [T.accent3, T.accent3, dark(T.accent3, 0.55)],
    ['#ffe9d6', '#ff9f70', '#8a3a1c'],
    ['#eef0ff', '#a8b8ff', '#3b4a8c'],
    ['#fff3d6', '#e7b765', '#7a5318'],
  ];
  // três órbitas: privados na de dentro e na de fora, projetos com nome na do meio.
  // A de fora não passa de 300 de raio, senão as coordenadas saem do cartão.
  const orbits = [{ rx: 150, ry: 46, dur: 26 }, { rx: 225, ry: 70, dur: 40 }, { rx: 300, ry: 93, dur: 60 }];

  // projetos com nome dividem a mesma órbita (mesma velocidade, então os nomes nunca se cruzam);
  // os privados ficam nas outras
  const perOrbit = orbits.map(() => []);
  const namedSlots = [1, 1, 1, 1];
  profile.projects.forEach((p, i) => perOrbit[namedSlots[i % 4]].push({ project: p, colors: named[i % named.length] }));
  const privateCount = profile.privateRepos || 0;
  const privSlots = [2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 2];
  const rand = rng('private');
  for (let i = 0; i < privateCount; i++) {
    perOrbit[privSlots[i % privSlots.length]].push({
      secret: true, ringed: i === 0,
      r: r1(4 + rand() * 3), code: SKY_CODES[i % SKY_CODES.length][1],
      colors: others[Math.floor(rand() * others.length)],
    });
  }

  const orbitLines = orbits.map((o, i) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${o.rx}" ry="${o.ry}" fill="none" stroke="${T.accent}" stroke-opacity="${i % 2 ? 0.28 : 0.2}" ${i % 2 ? '' : 'stroke-dasharray="2 6"'}/>`).join('\n');

  const br = rng('belt');
  let belt = '';
  for (let i = 0; i < 90; i++) {
    const a = br() * Math.PI * 2, k = 0.86 + br() * 0.08, ob = orbits[2];
    belt += `<circle cx="${r1(cx + Math.cos(a) * ob.rx * k)}" cy="${r1(cy + Math.sin(a) * ob.ry * k)}" r="${r1(0.6 + br() * 1.1)}" fill="${T.star}" opacity="${r1(0.2 + br() * 0.4)}"/>`;
  }

  const halo = mix(T.bg[1], T.bg[2], 0.4);
  const haloAttr = `stroke="${halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`;
  let n = 0;
  const drawn = perOrbit.flatMap((list, oi) => list.map((b, k) => {
    const o = orbits[oi], id = n++;
    const phase = (oi * 0.13 + k / list.length) % 1;
    const motion = `<animateMotion dur="${o.dur}s" begin="-${r1(o.dur * phase)}s" repeatCount="indefinite" path="${ellipsePath(0, 0, o.rx, o.ry)}"/>`;
    let body;
    if (b.project) {
      const r = 11, p = b.project;
      body = `${sphere(0, 0, r, b.colors, `pl${id}`)}
<text class="s" x="${r + 8}" y="-1" font-size="14" font-weight="700" fill="${T.text}" ${haloAttr}>${esc(p.repo)}</text>
<text class="m" x="${r + 8}" y="14" font-size="11" fill="${T.muted}" ${haloAttr}>${esc(p.language || 'projeto')}</text>`;
    } else {
      const r = b.ringed ? 7 : b.r;
      const planet = b.ringed
        ? `<g transform="rotate(-18)"><ellipse rx="16" ry="4.2" fill="none" stroke="${T.accent2}" stroke-opacity=".7" stroke-width="1.5"/>${sphere(0, 0, r, others[5], `pl${id}`)}<path d="M-16 0a16 4.2 0 0 0 32 0" fill="none" stroke="${T.accent2}" stroke-opacity=".9" stroke-width="1.5"/></g>`
        : sphere(0, 0, r, b.colors, `pl${id}`);
      const bx = (b.ringed ? 18 : r) + 6;
      body = `${planet}<text class="m" x="${bx}" y="3.5" font-size="10" letter-spacing=".3" fill="${T.muted}" stroke="${halo}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${esc(b.code)}</text>`;
    }
    return { named: !!b.project, svg: `<g transform="translate(${cx} ${cy})"><g>${body}${motion}</g></g>` };
  }));
  // nomes sempre por cima dos planetas confidenciais
  const planets = [...drawn.filter((d) => !d.named), ...drawn.filter((d) => d.named)].map((d) => d.svg).join('\n');

  const [s0, s1, s2] = T.sun;
  const sun = `<defs>
<radialGradient id="sunc" cx=".4" cy=".38" r=".7"><stop offset="0" stop-color="${s0}"/><stop offset=".55" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></radialGradient>
<radialGradient id="sung"><stop offset=".3" stop-color="${s1}" stop-opacity=".55"/><stop offset="1" stop-color="${s1}" stop-opacity="0"/></radialGradient>
</defs>
<circle class="pulse" cx="${cx}" cy="${cy}" r="70" fill="url(#sung)"/>
<circle cx="${cx}" cy="${cy}" r="27" fill="url(#sunc)"/>`;

  // legenda (canto inferior esquerdo)
  const lines = profile.projects.map((p, i) =>
    `<tspan fill="${named[i % named.length][1]}">●</tspan> <tspan fill="${T.text}" font-weight="700">${esc(p.repo)}</tspan> <tspan fill="${T.muted}">— ${esc(p.description || '')}</tspan>`);
  if (privateCount) lines.push(`<tspan fill="${T.accent2}">⌖</tspan> <tspan fill="${T.text}" font-weight="700">${privateCount} confidenciais</tspan> <tspan fill="${T.muted}">— privados, marcados com coordenadas de estrelas reais</tspan>`);
  const legendTop = h - 22 - (lines.length - 1) * 21;
  const legend = lines.map((l, i) => `<text class="s" x="28" y="${legendTop + i * 21}" font-size="13" xml:space="preserve">${l}</text>`).join('\n');

  // selo DON'T PANIC, em letras grandes e amigáveis
  const bw = 196, bh = 46, bx = W - 28 - bw, by = h - 34 - bh;
  const friendly = `'Arial Rounded MT Bold','Varela Round',Nunito,${SANS}`;
  const panic = `<g transform="rotate(-4 ${bx + bw / 2} ${by + bh / 2})">
<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="12" fill="${T.accent}" fill-opacity=".12" stroke="${T.accent}" stroke-opacity=".7" stroke-width="1.5"/>
<text x="${bx + bw / 2}" y="${by + 31}" font-family="${friendly}" font-size="23" font-weight="800" letter-spacing="2" text-anchor="middle" fill="${T.accent3}" filter="url(#blur)" opacity="${T.glow}">DON'T PANIC</text>
<text x="${bx + bw / 2}" y="${by + 31}" font-family="${friendly}" font-size="23" font-weight="800" letter-spacing="2" text-anchor="middle" fill="${T.accent3}">DON'T PANIC</text>
</g>
<text class="m" x="${bx + bw / 2}" y="${h - 14}" font-size="11" text-anchor="middle" fill="${T.muted}">e não esqueça a toalha</text>`;

  const total = profile.projects.length + privateCount;
  const inner = `${sectionLabel(28, 40, 'sistema solar', T)}
<text class="m" x="${W - 28}" y="40" font-size="11.5" text-anchor="end" fill="${T.muted}">${total} mundos em órbita ✦</text>
${orbitLines}
<g class="tw" style="animation-duration:9s">${belt}</g>
${sun}
${planets}
${legend}
${panic}`;
  return card(W, h, T, {
    seed: 'solar', stars: 80,
    label: `Sistema solar animado com ${total} planetas em órbita: ${profile.projects.map((p) => `${p.repo} (${p.description || ''})`).join(', ')} e ${privateCount} repositórios privados confidenciais. Don't panic.`,
    nebula: [[0.5, 0.5], [0.1, 0.1], [0.9, 0.95]],
  }, inner);
}

function button(label, T) {
  const w = Math.round(70 + label.length * 8.6), h = 52;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>${STYLE}
<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.accent2}"/><stop offset=".5" stop-color="${T.accent}"/><stop offset="1" stop-color="${T.accent3}"/></linearGradient></defs>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${h / 2 - 1}" fill="url(#b)" opacity=".16"/>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${h / 2 - 1}" fill="none" stroke="url(#b)" stroke-width="2"/>
${sparkle(30, h / 2, 7, T.accent3, ' class="tw" style="animation-duration:3s"')}
<text class="s" x="48" y="${h / 2 + 5.5}" font-size="16" font-weight="700" fill="${T.text}">${esc(label)} →</text>
</svg>`;
}

function footer(T) {
  const h = 70;
  return card(W, h, T, { seed: 'footer', stars: 40, label: 'Obrigado pela visita', bg: false },
    `<text class="s" x="${W / 2}" y="${h / 2 + 5}" font-size="14" text-anchor="middle" fill="${T.muted}" letter-spacing="1">✦  obrigado pela visita  ✦</text>`);
}

// ---------------------------------------------------------------- dados

async function api(path) {
  const headers = { 'User-Agent': 'profile-readme-builder', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

// ---------------------------------------------------------------- saída

const picture = (name, alt, size = 'width="100%"') =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="assets/${name}-light.svg"><img alt="${esc(alt)}" src="assets/${name}-dark.svg" ${size}></picture>`;

async function main() {
  // recomeça do zero para não sobrar cartão antigo
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.endsWith('.svg')) rmSync(join(OUT, f));
  const write = (name, fn) => { for (const t of Object.keys(THEMES)) writeFileSync(join(OUT, `${name}-${t}.svg`), fn(THEMES[t])); };

  for (const p of profile.projects) {
    if (p.language) continue;
    try { p.language = (await api(`/repos/${USER}/${p.repo}`)).language; } catch (e) { console.warn('aviso:', e.message); }
  }

  write('hero', hero);
  profile.social.forEach((s) => write(`social-${(s.icon || s.label).toLowerCase()}`, (T) => pill(s, T)));
  write('about', about);
  write('stack', stack);
  write('solar', solarSystem);
  write('button-repos', (T) => button('explorar repositórios', T));
  write('footer', footer);

  const repos = `https://github.com/${USER}?tab=repositories`;
  const readme = `<!-- Gerado por scripts/build.mjs a partir de profile.json. Edite o profile.json e rode: node scripts/build.mjs -->
<div align="center">

${picture('hero', `${profile.greeting} Eu sou ${USER}, de ${profile.location}.`)}

${profile.social.map((s) => `<a href="${s.url}">${picture(`social-${(s.icon || s.label).toLowerCase()}`, s.label, 'height="48"')}</a>`).join('&nbsp;&nbsp;')}

${picture('about', 'Sobre mim: ' + profile.about.map((a) => a.out).join(' · '))}

${picture('stack', 'Tech stack: ' + profile.stack.map((t) => t.name).join(', '))}

<a href="${repos}">${picture('solar', 'Sistema solar: planetas em órbita — ' + profile.projects.map((p) => p.repo).join(', ') + ' e ' + (profile.privateRepos || 0) + ' repositórios confidenciais')}</a>

<a href="${repos}">${picture('button-repos', 'Explorar repositórios', 'height="52"')}</a>

${picture('footer', 'Obrigado pela visita')}

</div>
`;
  writeFileSync(join(ROOT, 'README.md'), readme);
  console.log('ok: assets/ e README.md gerados');
}

main().catch((e) => { console.error(e); process.exit(1); });
