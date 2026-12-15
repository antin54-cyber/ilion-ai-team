#!/usr/bin/env node
// Навчальний проєкт: збір відкритих даних з books.toscrape.com (сайт-пісочниця, створений для навчання збору даних)
// у таблицю CSV (відкривається в Excel і Google Таблицях) та звіт HTML.
// Запуск: node zbir.mjs [--limit N] [--out папка]
// Без сторонніх бібліотек: Node 18+ (вбудований fetch).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://books.toscrape.com/';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const LIMIT = Number(opt('--limit', '0')) || Infinity; // скільки категорій обійти (для швидкої перевірки)
const OUT = opt('--out', join(import.meta.dirname, 'rezultat'));
const PAUZA_MS = 300; // ввічлива пауза між запитами

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RATING = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5 };
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

let zapytiv = 0;
async function get(url, sproby = 3) {
  for (let i = 1; i <= sproby; i++) {
    try {
      await sleep(PAUZA_MS);
      zapytiv++;
      const r = await fetch(url, { headers: { 'User-Agent': 'portfolio-demo-scraper/1.0' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i === sproby) throw new Error(`${url}: ${e.message}`);
      await sleep(1000 * i);
    }
  }
}

// Список категорій з бічного меню головної сторінки.
function kategorii(html) {
  const blok = html.split('<ul class="nav nav-list">')[1] || '';
  const re = /<a href="(catalogue\/category\/books\/[^"]+)">\s*([^<]+?)\s*<\/a>/g;
  const out = [];
  for (const m of blok.matchAll(re)) out.push({ url: BASE + m[1], nazva: decode(m[2]) });
  return out;
}

// Книжки зі сторінки категорії + посилання на наступну сторінку.
function knyzhky(html, pageUrl, kategoriya) {
  const out = [];
  for (const art of html.split('<article class="product_pod">').slice(1)) {
    const nazva = decode((art.match(/<h3><a href="[^"]+" title="([^"]+)"/) || [])[1] || '');
    const href = (art.match(/<h3><a href="([^"]+)"/) || [])[1] || '';
    const tsina = Number(((art.match(/<p class="price_color">[^0-9]*([0-9.]+)<\/p>/) || [])[1]) || NaN);
    const reiting = RATING[(art.match(/star-rating (\w+)/) || [])[1]] || null;
    const ye = /In stock/.test(art);
    out.push({ nazva, kategoriya, tsina_gbp: tsina, reiting, v_naiavnosti: ye ? 'так' : 'ні', posylannia: new URL(href, pageUrl).href });
  }
  const next = (html.match(/<li class="next"><a href="([^"]+)"/) || [])[1];
  return { out, next: next ? new URL(next, pageUrl).href : null };
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

async function main() {
  const t0 = Date.now();
  const golovna = await get(BASE + 'index.html');
  const kats = kategorii(golovna).slice(0, LIMIT);
  if (!kats.length) throw new Error('Не знайшов категорій: сайт змінив розмітку?');
  const vsi = [];
  for (const k of kats) {
    let url = k.url, storinok = 0;
    while (url) {
      const { out, next } = knyzhky(await get(url), url, k.nazva);
      vsi.push(...out); storinok++; url = next;
    }
    process.stdout.write(`${k.nazva}: ${vsi.filter((b) => b.kategoriya === k.nazva).length} книжок, сторінок ${storinok}\n`);
  }
  // Перевірки якості: без порожніх назв, ціни — числа, без дублікатів посилань.
  const pomylky = vsi.filter((b) => !b.nazva || !Number.isFinite(b.tsina_gbp) || !b.reiting);
  const unik = new Set(vsi.map((b) => b.posylannia)).size;

  mkdirSync(OUT, { recursive: true });
  const kolonky = ['nazva', 'kategoriya', 'tsina_gbp', 'reiting', 'v_naiavnosti', 'posylannia'];
  const zagolovky = ['Назва', 'Категорія', 'Ціна, £', 'Рейтинг (1–5)', 'У наявності', 'Посилання'];
  const csv = '﻿' + [zagolovky.join(';'), ...vsi.map((b) => kolonky.map((c) => csvCell(c === 'tsina_gbp' ? String(b[c]).replace('.', ',') : b[c])).join(';'))].join('\n');
  writeFileSync(join(OUT, 'knyzhky.csv'), csv);
  writeFileSync(join(OUT, 'knyzhky.json'), JSON.stringify(vsi, null, 1));

  // Підсумок по категоріях для звіту.
  const poKat = {};
  for (const b of vsi) (poKat[b.kategoriya] ??= []).push(b);
  const riadky = Object.entries(poKat).map(([k, bs]) => ({
    k, n: bs.length,
    sered: bs.reduce((s, b) => s + b.tsina_gbp, 0) / bs.length,
    reit: bs.reduce((s, b) => s + b.reiting, 0) / bs.length,
  })).sort((a, b) => b.n - a.n);
  const sek = ((Date.now() - t0) / 1000).toFixed(0);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Звіт збору: books.toscrape.com</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:24px;color:#1d2321;background:#f6f3ec}h1{font-size:24px;margin:0 0 4px}p{color:#5d6763}
.kpi{display:flex;gap:24px;flex-wrap:wrap;margin:16px 0}.kpi div{background:#fff;border:1px solid #d4cdbd;border-radius:12px;padding:12px 16px}.kpi b{display:block;font-size:24px}
table{border-collapse:collapse;background:#fff;width:100%;max-width:760px}td,th{padding:8px 12px;border-bottom:1px solid #e5dfd2;text-align:left}td.n{text-align:right;font-variant-numeric:tabular-nums}
.demo{background:#1d2321;color:#f6f3ec;padding:6px 12px;border-radius:8px;display:inline-block;font-size:13px}</style></head><body>
<span class="demo">Навчальний проєкт для портфоліо · дані з сайту-пісочниці для навчання збору даних</span>
<h1>Звіт збору даних: books.toscrape.com</h1>
<p>Зібрано ${new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' })} за ${sek} с, запитів до сайту: ${zapytiv}, пауза між запитами ${PAUZA_MS} мс.</p>
<div class="kpi"><div><b>${vsi.length}</b>книжок</div><div><b>${Object.keys(poKat).length}</b>категорій</div><div><b>${unik}</b>унікальних посилань</div><div><b>${pomylky.length}</b>рядків з помилками</div></div>
<table><thead><tr><th>Категорія</th><th>Книжок</th><th>Середня ціна, £</th><th>Середній рейтинг</th></tr></thead><tbody>
${riadky.map((r) => `<tr><td>${esc(r.k)}</td><td class="n">${r.n}</td><td class="n">${r.sered.toFixed(2)}</td><td class="n">${r.reit.toFixed(1)}</td></tr>`).join('\n')}
</tbody></table><p>Повна таблиця — <a href="knyzhky.csv">knyzhky.csv</a> (Excel, Google Таблиці), сирі дані — <a href="knyzhky.json">knyzhky.json</a>.</p></body></html>`;
  writeFileSync(join(OUT, 'zvit.html'), html);
  console.log(`Готово: ${vsi.length} книжок, ${Object.keys(poKat).length} категорій, унікальних ${unik}, з помилками ${pomylky.length}, запитів ${zapytiv}, ${sek} с → ${OUT}`);
  if (pomylky.length || unik !== vsi.length) process.exitCode = 1;
}

main().catch((e) => { console.error('Помилка:', e.message); process.exit(2); });
