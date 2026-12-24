#!/usr/bin/env node
'use strict';
/**
 * PR ŞARTNAME KAPISI (ARC-424, OPS-786, Recep talimatı 21 Aralık 2026): yeni site sayfa kodu şartnamesiz birleşmez.
 *
 * Cetvel: docs/standards/yeni-site-sayfa-yapim-standard.md (S10 PR gövdesi satırı, S13 kartta şartname bağı; sahibi TASARIM). Kapı yalnız `Şartname: <kart>` önekini ve kart numarası biçimini ölçer; `· satırlar: n-m` ve "bu PR'da değil" satırları insan/denetçi okumasındadır.
 * Kalıp: scripts/board/pr-kayit-kapisi.cjs (saf mantık burada, CI yalnız girdiyi ortamdan okur; LLM yok, yeni sır yok).
 *
 * KURAL. PR şu yollardan birinin altında ÜRETİM kodu değiştiriyorsa gövdede `Şartname: <ÖN EK>-<sayı>` satırı ŞART:
 *   - apps/site/app/[lang]/(vitrin)/   (vitrin rotaları)
 *   - apps/site/app/[lang]/(panel)/    (panel/ERP ekranları; cetvel §7 panel sayfalarını da kapsar)
 *   - apps/site/components/kabuk/      (site kabuğu: üst bant, menü, alt bilgi)
 *   - apps/site/lib/teklif/            (teklif akışı)
 *   - apps/site/lib/katalog/sayfa/     (katalog sayfa kütüphanesi)
 * Satırdaki kart numarası Kanban numarası kalıbındadır (ör. `Şartname: TSR-149, satırlar: 1-40`); `Şartname: yok` GEÇMEZ.
 *
 * MUAFİYET (tek, açık): kapsamdaki YOLLARDAN yalnız test ve belge dosyaları değiştiyse (`*.test.ts(x)`, `*.spec.ts(x)`,
 * `__snapshots__/*.snap`, `*.md`) kapı aranmaz; `__tests__/` içindeki test uzantısız dosya (üretim yardımcısı) muaf DEĞİL. Kapsam dışı dosya (başka klasör) kapıyı hiç ilgilendirmez.
 * Başka muafiyet yoktur: ne bot ne gövde istisnası ne etiket. Eksik şartnameli sayfa işi için çare şartnameyi yazıp numarasını eklemektir.
 *
 * FAIL-CLOSED. Değişen dosya listesi okunamazsa (`dosyalar` null) sonuç KIRMIZI ve sebebi "ölçülemedi"dir; "ölçülemedi" asla yeşil sayılmaz.
 *
 * GÜVENLİK. PR gövdesi yalnız ortam değişkeniyle gelir (PR_GOVDE), yalnız desenle okunur, açıklamaya YAZILMAZ. Git yalnız argüman
 * dizisiyle (`execFileSync`), kabuk yok. Kod çitleri ve HTML yorumları içindeki satırlar sayılmaz (şablon örneği kapıyı geçirmesin).
 *
 * Sınır: betik PR'ın kendi kopyasından koşar (pr-kayit-kapisi ile aynı güven sınırı); betiği değiştiren PR tam farkı okuyan denetçiden geçer.
 */

const childProcess = require('node:child_process');
const { govdeyiTemizle } = require('./pr-kayit-kapisi.cjs');

/** Kapsam öneki; `/` ile biter (`apps/site/app/[lang]/(vitrin)x/` eşleşmez). */
const KAPSAM_ONEKLERI = Object.freeze(['apps/site/app/[lang]/(vitrin)/', 'apps/site/app/[lang]/(panel)/', 'apps/site/components/kabuk/', 'apps/site/lib/teklif/', 'apps/site/lib/katalog/sayfa/']);
// `__tests__/` içindeki üretim yardımcısı (veri.ts) muaf DEĞİL: yalnız test uzantılı dosya, `__snapshots__/` içinde yalnız `.snap`, ve `.md`.
const TEST_BELGE_DESENLERI = Object.freeze([/\.(?:test|spec)\.[cm]?[jt]sx?$/, /(?:^|\/)__snapshots__\/[^/]+\.snap$/, /\.md$/i]);
const KANBAN_NO = '[A-Z][A-Z0-9]{1,3}-\\d+';

function yolNormallestir(yol) {
  return String(yol).replace(/\\/g, '/').replace(/^\.\//, '');
}

/** Kapsamdaki dosya mı? */
function kapsamdaMi(yol) {
  const y = yolNormallestir(yol);
  return KAPSAM_ONEKLERI.some((o) => y.startsWith(o) && y.length > o.length);
}

/** Test ya da belge dosyası mı (muaf)? */
function testVeyaBelgeMi(yol) {
  const y = yolNormallestir(yol);
  return TEST_BELGE_DESENLERI.some((d) => d.test(y));
}

/** `Şartname: <kart>` satırlarındaki Kanban numaraları (ASCII `Sartname` de kabul; satır başında, çit/yorum dışı). */
function sartnameKartlari(govde) {
  const temiz = govdeyiTemizle(govde);
  const kalip = new RegExp(`^[ \\t>*_-]*[ŞşSs]artname[ \\t]*:[ \\t]*(${KANBAN_NO}(?:[ \\t]*(?:,|ve|and|&)?[ \\t]*${KANBAN_NO})*)`, 'gmu');
  const kartlar = new Set();
  let e;
  while ((e = kalip.exec(temiz)) !== null) {
    for (const k of e[1].match(new RegExp(KANBAN_NO, 'g')) || []) kartlar.add(k);
  }
  return [...kartlar];
}

/**
 * Saf karar. `dosyalar`: PR'ın değiştirdiği yollar (null = okunamadı).
 * @returns {{gecti: boolean, tur: string, sebep: string, kartlar: string[]}}
 */
function degerlendir({ govde, dosyalar }) {
  if (!Array.isArray(dosyalar)) {
    return { gecti: false, tur: 'olculemedi', sebep: 'değişen dosya listesi okunamadı (ölçülemedi yeşil sayılmaz)', kartlar: [] };
  }
  const etkili = dosyalar.filter((d) => kapsamdaMi(d) && !testVeyaBelgeMi(d));
  if (etkili.length === 0) {
    const kapsamda = dosyalar.filter(kapsamdaMi).length;
    return {
      gecti: true,
      tur: kapsamda > 0 ? 'muaf-test-belge' : 'kapsam-disi',
      sebep: kapsamda > 0 ? `kapsamdaki ${kapsamda} dosyanın tümü test ya da belge: şartname aranmaz` : 'kapsamda dosya yok: şartname aranmaz',
      kartlar: [],
    };
  }
  const kartlar = sartnameKartlari(govde);
  if (kartlar.length > 0) {
    return { gecti: true, tur: 'sartname', sebep: `şartname kartı: ${kartlar.join(', ')} (${etkili.length} üretim dosyası kapsamda)`, kartlar };
  }
  return {
    gecti: false,
    tur: 'sartname-yok',
    sebep:
      `PR vitrin/panel/katalog sayfa kodu değiştiriyor (${etkili.length} dosya) ama gövdede \`Şartname: <ÖN EK>-<sayı>\` satırı yok ` +
      '(ör. `Şartname: TSR-149, satırlar: 1-40`). Önce şartname kartını yaz (cetvel: docs/standards/yeni-site-sayfa-yapim-standard.md, S10: `Şartname: <kart> · satırlar: n-m`), numarasını gövdeye ekle. ' +
      'Yalnız test ya da belge değişen PR muaftır.',
    kartlar: [],
  };
}

/** PR'ın değiştirdiği dosyalar (merge-ref: HEAD^1..HEAD). Okunamazsa null. */
function degisenDosyalar(calistir = childProcess.execFileSync) {
  try {
    const cikti = calistir('git', ['diff', '--name-only', '-z', '--no-renames', 'HEAD^1', 'HEAD'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 30000 });
    return String(cikti).split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

module.exports = { degerlendir, sartnameKartlari, kapsamdaMi, testVeyaBelgeMi, degisenDosyalar, KAPSAM_ONEKLERI };

if (require.main === module) {
  const fs = require('node:fs');
  const s = degerlendir({ govde: process.env.PR_GOVDE || '', dosyalar: degisenDosyalar() });
  const satir = `SARTNAME-KAPISI: ${s.gecti ? 'GEÇTİ' : 'KIRMIZI'} · tür=${s.tur} · ${s.sebep}`;
  console.log(satir);
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### PR şartname kapısı\n\n- ${satir}\n`);
    } catch {
      /* özet yazılamazsa kapı kararı değişmez */
    }
  }
  if (!s.gecti) {
    console.log(`::error title=PR şartname kapısı::${s.sebep}`);
    process.exit(1);
  }
}
