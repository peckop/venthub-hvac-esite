#!/usr/bin/env node
/**
 * ALT-360 · `ci` TOPLAYICISI — zorunlu kontrol `ci`nin KARARI. Derleme işi (`ci-derleme`, iş kimliği `ci`) ve `test-shard` matrisi bitince `needs` ile tetiklenir;
 * kararı bu betik verir. Eski tasarımda `ci` işi shard'ları API'den 25 dk bekliyordu ve runner'ı boşuna tutuyordu (ölçüm, son 20 PR: bekleme adımı ort 293 sn,
 * en çok 1509 sn); toplayıcı runner tutmaz, yalnız sonuçları okur.
 *
 * GÜVENLİK YÖNÜ (OPS şartları, 22 Aralık): her belirsizlik KIRMIZIDIR.
 *   · Derleme işi `success` değilse (failure, cancelled, skipped, eksik) KIRMIZI.
 *   · pull_request olayında (edited HARİÇ) `test-shard` matrisi `success` OLMALI: failure, cancelled, skipped (hiç başlamayan/atlanan) ve eksik KIRMIZI.
 *   · Öteki olaylarda (master push, elle koşum, edited) shard işi koşmaz: `skipped` beklenir; `success` de kabul (ileride orada da koşarsa kapıyı kırmaz),
 *     failure/cancelled yine KIRMIZI.
 *   · Okunamayan girdi (bozuk JSON, tanınmayan olay, beklenen iş yok, bilinmeyen sonuç) KIRMIZI.
 *
 * Ortam: NEEDS_JSON (`toJSON(needs)`), OLAY (`github.event_name`), EYLEM (`github.event.action`, boş olabilir).
 * Çıkış: 0 yalnız karar yeşilse. Cetvel: docs/standards/test-karnesi-standard.md §4.2. Test: scripts/ci/__tests__/ci-toplayici.test.ts, src/__tests__/conformance/ci-test-shard.test.ts.
 */
'use strict';

/** needs anahtarları: ci.yml'deki iş KİMLİKLERİ (görünen adlar değil). */
const DERLEME_ISI = 'ci';
const SHARD_ISI = 'test-shard';
const OLAYLAR = ['pull_request', 'push', 'workflow_dispatch', 'schedule'];
const SONUCLAR = ['success', 'failure', 'cancelled', 'skipped'];

const tekSatir = (m) => String(m).replace(/[\r\n]+/g, ' ').slice(0, 400);

/** Bir `needs` girdisinin sonucu; tanınmıyorsa null. */
function sonucOku(needs, isId) {
  const k = needs && typeof needs === 'object' ? needs[isId] : undefined;
  const r = k && typeof k === 'object' ? k.result : undefined;
  return typeof r === 'string' && SONUCLAR.includes(r) ? r : null;
}

/** Shard işinin bu olayda KOŞMASI gerekir mi (ci.yml'deki `if` ile aynı kural: pull_request ve `edited` değil). */
const shardBeklenir = (olay, eylem) => olay === 'pull_request' && eylem !== 'edited';

/**
 * Saf karar. FIRLATMAZ. Dönüş: `{ tamam: boolean, nedenler: string[] }`.
 * `needs`: `toJSON(needs)` ayrıştırılmış hâli; `olay`/`eylem`: github.event_name / github.event.action.
 */
function karar({ needs, olay, eylem }) {
  const nedenler = [];
  if (!OLAYLAR.includes(olay)) nedenler.push(`olay tanınmıyor (${JSON.stringify(olay)}): kararın dayanağı yok`);
  const derleme = sonucOku(needs, DERLEME_ISI);
  if (derleme === null) nedenler.push(`derleme işi (${DERLEME_ISI}) sonucu okunamadı: eksik ya da bilinmeyen`);
  else if (derleme !== 'success') nedenler.push(`derleme işi (ci-derleme) ${derleme}`);
  const shard = sonucOku(needs, SHARD_ISI);
  const beklenir = shardBeklenir(olay, eylem);
  if (shard === null) nedenler.push(`test-shard sonucu okunamadı: eksik ya da bilinmeyen`);
  else if (beklenir && shard !== 'success') nedenler.push(`test-shard ${shard}: pull_request'te dört shard'ın HEPSİ success olmalı (iptal, atlanan ve hiç başlamayan shard KIRMIZIDIR)`);
  else if (!beklenir && shard !== 'skipped' && shard !== 'success') nedenler.push(`test-shard ${shard}`);
  return { tamam: nedenler.length === 0, nedenler };
}

/** Komut satırı çekirdeği; dönüş çıkış kodu. */
function main(ortam = process.env, yaz = (m) => process.stdout.write(`${m}\n`)) {
  let needs = null;
  try {
    needs = JSON.parse(ortam.NEEDS_JSON || '');
  } catch (e) {
    yaz(`::error::ci toplayıcı: NEEDS_JSON okunamadı (${tekSatir(e.message)})`);
    return 1;
  }
  const r = karar({ needs, olay: ortam.OLAY, eylem: ortam.EYLEM || '' });
  if (r.tamam) {
    yaz(`::notice::ci toplayıcı: yeşil (olay ${ortam.OLAY}${ortam.EYLEM ? `/${ortam.EYLEM}` : ''}; ci-derleme ${sonucOku(needs, DERLEME_ISI)}, test-shard ${sonucOku(needs, SHARD_ISI)})`);
    return 0;
  }
  for (const n of r.nedenler) yaz(`::error::ci toplayıcı: ${tekSatir(n)}`);
  return 1;
}

module.exports = { karar, main, shardBeklenir, sonucOku, DERLEME_ISI, SHARD_ISI };

if (require.main === module) process.exitCode = main();
