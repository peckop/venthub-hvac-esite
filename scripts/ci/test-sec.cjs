#!/usr/bin/env node
/**
 * ALT-38d · TEST SEÇİCİ — PR'da TÜM paket yerine YALNIZ değişenle ilgili testleri koşturur (karar 308, B2).
 *
 * TEK DEĞİŞMEZ: yanlış yön HEP `tam`dır (tam = vitest'in listelediği HER test koşar). Seçici bir testi yanlışlıkla elerse o testin
 * koruduğu kural SESSİZCE kırılır ve kimse kırmızı görmez; fazladan test seçmenin bedeli ise yalnız dakikadır.
 * Bu yüzden şüphe, hata, bilinmeyen, hesaplanamayan her durum `tam` döner; `sec` ASLA fırlatmaz.
 *
 * KARAR (bir değişen dosya `y` için):
 *   1. KÜRESEL dosya (kilit, paket, yapılandırma, iş akışı, vitest/playwright yapılandırması, test kurulum dosyaları, `scripts/ci/`,
 *      migration'lar, haritanın "kurulum evresinde okunan" yolları) → `tam`.
 *   2. Haritanın BİLMEDİĞİ kök ad (yeni üst dizin / kök dosya) → `tam` (sınıflanamayan).
 *   3. Silinmiş/taşınmış KOD dosyası → `tam` (içe aktaran test, dosya yokken `vitest related` grafiğinde görünmez).
 *   4. Değişen TEST dosyası → o dosya seçilir.
 *   5. `vitest related` (içe aktarma grafiği; yalnız içe aktarılabilir dosya değiştiyse hesaplanır) ∪
 *   6. HARİTA eşleşmesi: testin KOŞARKEN okuduğu dosya/dizin (ölçüm: test-haritasi-kaydedici.cjs) ya da `import.meta.glob` deseni
 *      değişen yolu kapsıyorsa. Neden ikisi birden: `related` vite'ın `?raw` / `import.meta.glob` okumalarını GÖRMEZ (78 test),
 *      harita ise içe aktarma grafiğini görmez; biri diğerinin kör noktasını kapatır.
 *   7. HER ZAMAN koşanlar: haritada kaydı OLMAYAN test (yeni test atlanamaz), kaydı bayat olan test (kaynağı ölçümden sonra değişmiş),
 *      `belirsiz` işaretli test (izlenemeyen alt süreç, ölçümde atlanan/kırmızı olan test, çıkarılamayan desen).
 *
 * `tam` sonucunda `secilen` de TÜM test dosyalarıdır: `tam` bayrağını okumayı unutan bir tüketici bile hepsini koşturur (boş liste
 * "hiçbir şey koşma" demek olurdu; o yön asla varsayılan olmamalı).
 *
 * Kullanım (kütüphane): const { sec } = require('./scripts/ci/test-sec.cjs');
 * Kullanım (komut):     node scripts/ci/test-sec.cjs [--kok <dizin>] [--harita scripts/ci/test-haritasi.json] [--cikti secilen.txt]
 *                       [--degisen-dosya yollar.txt] [--test-listesi liste.json] [--vitestsiz] [--json]
 *   --kok        depo kökü (varsayılan: betiğin iki üstü). vitest, test kaynakları, sınıflayıcı ve git çalışma dizini BU köke bağlanır:
 *                betik tabandan RUNNER_TEMP'e çıkarılıp koşturulabilir (`--kok "$GITHUB_WORKSPACE" --harita "$RUNNER_TEMP/test-haritasi.json"`).
 *   --vitestsiz  vitest AÇMAZ (kurulumdan önce koşar): test listesi `git ls-files` ile (vitest listesinin ÜST KÜMESİ: dağıtıcı kendi
 *                `vitest list`iyle kesiştirmeli). İçe aktarılabilir dosya değiştiyse karar vitest ister: `tam=true` + "vitest gerekli" nedeni;
 *                kurulumdan sonra bu bayraksız yeniden koşulur. Yalnız md/csv/sql/yaml gibi dosyalar değiştiyse seçimi kendisi verir.
 *   --yerel      YEREL kullanım (`pnpm test:ilgili`): değişen dosyalar tabana (`--taban`, varsayılan origin/master, yoksa master) göre git'ten
 *                alınır (kayıtlı + kaydedilmemiş izlenen dosyalar + izlenmeyen yeni dosyalar), seçilen testler vitest ile koşar. TAM'a
 *                düşerse `TAM: <sebep>` yazılır ve HİÇBİR test koşmaz (yerelde tam paket yok; CI koşar). `--kuru` yalnız seçimi listeler.
 *                Çıkış kodu = seçilen testleri koşturan vitest'in çıkış kodu.
 *                ALT-303 (yalnız `--yerel`): `apps/<ad>/**` değişiklikleri kök seçimden AYRILIR (yalnız `apps/<ad>/vitest.config.*` olan uygulamalar; olmayana
 *                UYARI yazılır). Kök seçimi yalnız kökte değişiklik varsa yapılır (yoksa atlanır, TAM yazılmaz). Uygulama başına: değişen test dosyaları ∪ uygulamanın
 *                KENDİ vitest'iyle `related` ∪ dosya sistemini okuyan testler (statik tarama: `related` bunları göremez); hata/belirsizlikte uygulamanın TÜM testleri
 *                (sebebi yazılır). Çıktıda iki bölüm ayrıdır (`== Kök testleri ==`, `== Uygulama: <paket> (apps/<ad>) ==`); çıkış kodu ikisinin en kötüsü.
 *                CI kolu (`--yerel` yok) DEĞİŞMEDİ: `apps/**` değişikliği orada hâlâ "haritanın bilmediği kök" ile TAM'dır.
 *   Değişen dosyalar varsayılan olarak `git diff -z --name-only --no-renames HEAD^1 HEAD`ten (PR'ın birleştirme commit'i) okunur.
 *   Çıkış kodu DAİMA 0'dır; hata `tam` olarak yazılır. `$GITHUB_OUTPUT` varsa `tam=`, `secilen-sayisi=`, `toplam=`, `neden=` eklenir.
 *   `--cikti` dosyası satır başına bir test yoludur (`tam` ise TÜM testler); tam ve liste YOKSA (git/harita hatası) dosya yazılmaz, eskisi silinir:
 *   tüketici önce `tam` çıktısına bakmalı. Aynı girdi → aynı sıralı çıktı (değişen dosya ve test listesi SIRASI fark etmez).
 *
 * BAĞLAMA ŞARTLARI (ci.yml / test-shard için; bu betik bunları DOĞRULAYAMAZ, bu yüzden burada yazılı):
 *   1. Yalnız `pull_request` olayında, varsayılan (birleştirme commit'i) checkout'ta, `fetch-depth` >= 2 ile. Push ve elle koşumda
 *      seçim YOK SAYILIR (tam koşu).
 *   2. Betik ve harita PR'ın KENDİ kopyasından değil TABANDAN (`git show HEAD^1:scripts/ci/test-sec.cjs`) çıkarılıp koşturulur
 *      (degisiklik-sinifi.cjs / edited-ayna.cjs ile aynı güven sınırı). PR bunlara dokunuyorsa zaten `scripts/ci/` küreseldir: `tam`.
 *   3. Seçim yalnız DARALTIR: çıktı yoksa/okunamazsa HER ŞEY koşar.
 *
 * DÜRÜSTÇE ELE ALINMAYAN SINIRLAR:
 *   1. Harita bir ÖLÇÜMDÜR: ölçüm koşusunda çalışmayan bir kol (platforma/ortama bağlı atlanan test, koşullu okuma) eksik kalabilir.
 *      Kapatan: atlanan test `belirsiz` sayılır; master push TAM koşar; haritanın gece yenilenmesi önerilir (cetvel §6).
 *   2. Test dosyasının DOLAYLI bağımlılığı (içe aktardığı yardımcı modülün sonradan başka dosya okuması) test kaynağının özetini
 *      değiştirmez; `related` o PR'da testi seçer ama harita yenilenene dek SONRAKİ PR'lar yeni okumayı görmez. Master push TAM koşar.
 *   3. Yalnız YOL bakılır; içerik, dosya modu ve sembolik bağ değil.
 */
'use strict';

const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const nodeModule = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const HARITA_SURUMU = 1;
/** İçe aktarma grafiğini kuran paralel işçi süreçlerinin üst sınırı (belleği ve CI çekirdeğini aşmamak için); `VENTHUB_TEST_SEC_ISCI` ile (1..8) ezilir, 1 = sıralı. */
const ISCI_AZAMI = 4;
const ISCI_ZAMAN_ASIMI_MS = 15 * 60 * 1000;
/** Bu sayıya ULAŞAN ya da AŞAN değişiklik listesi `tam`dır (kaba bir PR değil; degisiklik-sinifi.cjs ile aynı sınır). */
const DOSYA_SINIRI = 2000;
const EN_UZUN_YOL = 1024;
const NEDEN_AZAMI = 300;
/** ALT-83b: bayat + kayıtsız test oranı bunu AŞARSA seçimin neden satırı tazeleme uyarısı taşır (bloklamaz); kırmızı eşik INV-TEST-HARITA-1'de yüzde 20. */
const BAYAT_UYARI_ORANI = 0.1;
/** Uyarı yalnız bu ASGARİ sayıda ya da daha büyük test listesinde verilir (birim test düzenekleri küçük liste kurar). */
const BAYAT_UYARI_ASGARI_TEST = 100;
const GIT_CIKTI_AZAMI = 16 * 1024 * 1024;
const GIT_ZAMAN_ASIMI_MS = 30000;
const GIT_ARGUMANLARI = Object.freeze(['diff', '--name-only', '-z', '--no-renames', 'HEAD^1', 'HEAD']);
const TEST_DESENI = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
/** Ölçüm aracı: bunlardan biri değişirse haritadaki ölçümler artık geçerli sayılmaz (harita bayat → `tam`). */
const ARAC_DOSYALARI = Object.freeze([
  'scripts/ci/test-haritasi-kaydedici.cjs',
  'scripts/ci/test-haritasi-kurulum.ts',
  'scripts/ci/test-haritasi-kurulum-son.ts',
  'scripts/ci/test-haritasi.vitest.config.ts',
]);

/**
 * KÜRESEL girdiler (değişirse `tam`). Yazım biçimleri degisiklik-sinifi.cjs ile BİREBİR aynı:
 *   `dizin/`   dizin öneki (`/` sınırında), `ad` kökteki tam dosya, `a*b` kökteki ad deseni (en çok bir `*`), `dizin/ad` tam yol.
 * Kök yazımlar YALNIZ kökte eşleşir (`docs/package.json` küresel değildir).
 */
const KURESEL_GIRDILER = Object.freeze([
  '.github/',
  '.githooks/',
  'scripts/ci/',
  'supabase/migrations/',
  'scripts/assert-node-major.mjs',
  'scripts/setup-hooks.mjs',
  // KOŞUM KAPANIMI: her vitest koşumunda yüklenen ama HİÇBİR testin okuma kaydında görünmeyen yerel dosyalar. `vitest.global-setup.ts` ana süreçte koşar ve
  // bunu `createRequire` ile yükler (kaydedici worker'da çalıştığı için görmez; harita bunu yalnız kendi testine bağlar). Yeni bir bağımlılık `vitest*` kök
  // dosyalarına eklenirse buraya da yazılmak ZORUNDADIR: `INV-TEST-SEC-1` blok 7 koşum kapanımını kaynaktan çıkarır ve listede olmayanı KIRMIZI yapar.
  'scripts/board/vitest-defter-ortami.cjs',
  'scripts/board/vitest-home-ortami.cjs',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.npmrc',
  '.nvmrc',
  '.node-version',
  '.gitignore',
  '.gitattributes',
  'tsconfig*.json',
  'vitest*',
  'playwright*',
  'next.config.*',
  'eslint.config.*',
  '.eslintrc*',
  'tailwind.config.*',
  'postcss.config.*',
  'knip.*',
  'middleware.*',
]);
/** Sınıflayıcının (degisiklik-sinifi.cjs) `HER_ZAMAN_TAM` listesinden YENİDEN KULLANILMAYAN girdiler: bunlar daraltılmak İSTENEN yüzeylerdir. */
const SINIFLAYICIDAN_ALINMAYAN = Object.freeze(['src/', 'public/']);
/** İçe aktarılabilir uzantılar: bunlardan biri değiştiyse `vitest related` (içe aktarma grafiği) hesaplanır. Belge/CSV/SQL için HESAPLANMAZ. */
const ICE_AKTARILABILIR = /\.(?:[cm]?[jt]sx?|json|css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|glb|gltf|hdr|wasm|html)$/i;
/** Silinince içe aktaran testi kırabilen kod yüzeyleri. */
const KOD_YUZEYLERI = Object.freeze(['src/', 'scripts/', 'supabase/functions/', 'tools/', 'tests/', 'e2e/']);

/** Hata nesnesinden mesaj: nesnenin KENDİSİ okunurken de fırlayabilir, bu işlev asla fırlatmaz. */
function hataMetni(e) {
  try {
    if (typeof e === 'string') return e;
    if (e && typeof e.message === 'string') return e.message;
  } catch {
    /* okunamayan hata nesnesi */
  }
  return 'bilinmeyen hata';
}

function kontrolKodu(k) {
  return k < 0x20 || (k >= 0x7f && k <= 0x9f) || k === 0x2028 || k === 0x2029;
}

function kontrolVarMi(metin) {
  for (let i = 0; i < metin.length; i++) if (kontrolKodu(metin.charCodeAt(i))) return true;
  return false;
}

/**
 * Ham yolu normalleştirir (degisiklik-sinifi.cjs ile aynı kurallar). Dönüş `{ yol }` ya da `{ sebep }` (reddedildi: çağıran `tam` der).
 * `\` → `/`, `./` ve `//` atılır; `..`, mutlak yol, boş, NUL/kontrol karakteri, 1024+ karakter ve metin olmayan girdi REDDEDİLİR.
 */
function yoluNormalle(ham) {
  if (typeof ham !== 'string') return { sebep: 'yol bir metin değil' };
  if (ham.length > EN_UZUN_YOL) return { sebep: `yol ${EN_UZUN_YOL} karakterden uzun` };
  if (kontrolVarMi(ham)) return { sebep: 'yol kontrol karakteri (NUL, satır sonu vb.) içeriyor' };
  const duz = ham.split('\\').join('/');
  if (duz.charAt(0) === '/' || /^[A-Za-z]:/.test(duz)) return { sebep: 'yol mutlak' };
  const parcalar = [];
  for (const parca of duz.split('/')) {
    if (parca === '' || parca === '.') continue;
    if (parca === '..') return { sebep: "yol '..' bileşeni içeriyor" };
    parcalar.push(parca);
  }
  if (parcalar.length === 0) return { sebep: 'yol boş' };
  return { yol: parcalar.join('/') };
}

/** Kök desen eşleşmesi: en çok bir `*`; baş ve son birbirine BİNMEZ. */
function kokDeseniEslesirMi(desen, ad) {
  const yildiz = desen.indexOf('*');
  if (yildiz === -1) return ad === desen;
  const bas = desen.slice(0, yildiz);
  const son = desen.slice(yildiz + 1);
  return ad.length >= bas.length + son.length && ad.startsWith(bas) && ad.endsWith(son);
}

/** Küresel girdilerden birine uyan yolun neden metni, uymuyorsa null. */
function kureselGirdiNedeni(yol, girdiler) {
  const kokteMi = yol.indexOf('/') === -1;
  for (const girdi of girdiler) {
    if (typeof girdi !== 'string' || girdi === '') continue;
    if (girdi.endsWith('/')) {
      if (yol.startsWith(girdi) || yol === girdi.slice(0, -1)) return `küresel yol (${girdi})`;
    } else if (girdi.indexOf('/') !== -1) {
      if (yol === girdi) return `küresel dosya (${girdi})`;
    } else if (kokteMi && kokDeseniEslesirMi(girdi, yol)) {
      return `küresel dosya (${girdi})`;
    }
  }
  return null;
}

/** Sınıflayıcı nesnesinden (degisiklik-sinifi.cjs dışa aktarımı) yeniden kullanılacak küresel girdiler. Geçersiz nesne → boş. */
function siniflayiciGirdileri(siniflayici) {
  try {
    const liste = siniflayici && siniflayici.HER_ZAMAN_TAM;
    if (!Array.isArray(liste)) return [];
    return liste.filter((g) => typeof g === 'string' && !SINIFLAYICIDAN_ALINMAYAN.includes(g));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// GLOB: `import.meta.glob` desenleri için küçük, DUYARLI eşleştirici. Tanımadığı söz dizimi (extglob) için DAHA GENİŞ eşleşir.
// ---------------------------------------------------------------------------------------------------------------------------

const KACIS_OZEL = /[.+^${}()|[\]\\]/g;

/** `{a,b}` kümelerini açar (iç içe olabilir). Açılım 1000'i aşarsa null (çağıran önek eşleşmesine düşer). */
function suslerleAc(desen) {
  const ac = (metin) => {
    let derinlik = 0;
    let bas = -1;
    for (let i = 0; i < metin.length; i++) {
      const c = metin.charAt(i);
      if (c === '\\') {
        i += 1;
        continue;
      }
      if (c === '{') {
        if (derinlik === 0) bas = i;
        derinlik += 1;
      } else if (c === '}' && derinlik > 0) {
        derinlik -= 1;
        if (derinlik === 0) {
          const ic = metin.slice(bas + 1, i);
          const parcalar = [];
          let d = 0;
          let son = 0;
          for (let j = 0; j < ic.length; j++) {
            const k = ic.charAt(j);
            if (k === '\\') j += 1;
            else if (k === '{') d += 1;
            else if (k === '}') d -= 1;
            else if (k === ',' && d === 0) {
              parcalar.push(ic.slice(son, j));
              son = j + 1;
            }
          }
          parcalar.push(ic.slice(son));
          if (parcalar.length < 2) return [metin];
          const onek = metin.slice(0, bas);
          const sonek = metin.slice(i + 1);
          const cikti = [];
          for (const parca of parcalar) for (const acik of ac(onek + parca + sonek)) cikti.push(acik);
          return cikti;
        }
      }
    }
    return [metin];
  };
  const sonuc = ac(desen);
  return sonuc.length > 1000 ? null : sonuc;
}

/** Süssüz tek desen → RegExp ya da null (extglob `@(`, `+(`, `!(`, `?(`, `*(` gibi tanınmayan söz dizimi). */
function tekDesenRegexi(desen) {
  let r = '^';
  const n = desen.length;
  let i = 0;
  while (i < n) {
    const c = desen.charAt(i);
    const sonraki = desen.charAt(i + 1);
    if (/[@+!?*]/.test(c) && sonraki === '(') return null;
    if (c === '*') {
      if (sonraki === '*') {
        const onceAyrac = i === 0 || desen.charAt(i - 1) === '/';
        const sonraAyrac = i + 2 === n || desen.charAt(i + 2) === '/';
        if (onceAyrac && sonraAyrac) {
          if (i + 2 === n) {
            r += '.*';
            i += 2;
          } else {
            r += '(?:.*/)?';
            i += 3;
          }
          continue;
        }
        r += '.*';
        i += 2;
        continue;
      }
      r += '[^/]*';
      i += 1;
      continue;
    }
    if (c === '?') {
      r += '[^/]';
      i += 1;
      continue;
    }
    if (c === '[') {
      const kapanis = desen.indexOf(']', i + 2);
      if (kapanis === -1) {
        r += '\\[';
        i += 1;
        continue;
      }
      let sinif = desen.slice(i + 1, kapanis);
      if (sinif.charAt(0) === '!') sinif = `^${sinif.slice(1)}`;
      r += `[${sinif.split('\\').join('\\\\')}]`;
      i = kapanis + 1;
      continue;
    }
    if (c === '\\') {
      r += sonraki.replace(KACIS_OZEL, '\\$&');
      i += 2;
      continue;
    }
    r += c.replace(KACIS_OZEL, '\\$&');
    i += 1;
  }
  try {
    return new RegExp(`${r}$`);
  } catch {
    return null;
  }
}

/** Desenin SABİT önek dizini (ilk özel karakterli bileşenden önceki kısım); özel karakter yoksa desenin kendisi (dosya). */
function sabitOnek(desen) {
  const sabit = [];
  for (const b of desen.split('/')) {
    if (/[*?[\]{}()!@+\\]/.test(b)) break;
    sabit.push(b);
  }
  return sabit.join('/');
}

/**
 * Bir desen DİZİSİNİ (`!` ile başlayanlar olumsuz) derler. Dönüş: `{ arti: [(yol)=>bool], eksi: [...] }`.
 * Tanınmayan söz dizimi olumlu desende SABİT ÖNEKİN tüm alt ağacına (öneki yoksa her şeye) genişler (daha çok eşleşir: güvenli),
 * olumsuz desende YOK SAYILIR (daha az dışlar: güvenli).
 */
function desenleriDerle(desenler) {
  const arti = [];
  const eksi = [];
  for (const ham of desenler) {
    if (typeof ham !== 'string' || ham === '') continue;
    const olumsuz = ham.charAt(0) === '!';
    const metin = olumsuz ? ham.slice(1) : ham;
    const acik = suslerleAc(metin);
    const eslestiriciler = [];
    let tanindi = acik !== null;
    if (acik) {
      for (const d of acik) {
        const regex = tekDesenRegexi(d);
        if (regex === null) {
          tanindi = false;
          break;
        }
        eslestiriciler.push((yol) => regex.test(yol));
      }
    }
    if (!tanindi) {
      if (olumsuz) continue;
      const onek = sabitOnek(metin);
      arti.push(onek === '' ? () => true : (yol) => yol === onek || yol.startsWith(`${onek}/`));
      continue;
    }
    (olumsuz ? eksi : arti).push(...eslestiriciler);
  }
  return { arti, eksi };
}

/** `yol` verilen desen dizisinin (olumsuzlar düşüldükten sonra) KAPSAMINDA mı? */
function globEslesir(desenler, yol) {
  const derli = desenleriDerle(desenler);
  return derli.arti.some((f) => f(yol)) && !derli.eksi.some((f) => f(yol));
}

// ---------------------------------------------------------------------------------------------------------------------------
// HARİTA
// ---------------------------------------------------------------------------------------------------------------------------

function dizgeDizisiMi(deger) {
  return Array.isArray(deger) && deger.every((x) => typeof x === 'string');
}

/** Haritanın biçimini doğrular. Dönüş: sorun metni ya da null. */
function haritaSorunu(harita) {
  if (!harita || typeof harita !== 'object' || Array.isArray(harita)) return 'harita yok ya da nesne değil';
  if (harita.surum !== HARITA_SURUMU) return `harita sürümü ${String(harita.surum)} (beklenen ${HARITA_SURUMU})`;
  if (typeof harita.arac !== 'string' || harita.arac === '') return 'harita ölçüm aracı özeti taşımıyor';
  if (!dizgeDizisiMi(harita.kokler) || harita.kokler.length === 0) return 'harita kök listesi yok';
  if (!dizgeDizisiMi(harita.kuresel || []) || !dizgeDizisiMi(harita.kuresel_desenler || [])) return 'harita küresel listeleri geçersiz';
  if (!harita.testler || typeof harita.testler !== 'object' || Array.isArray(harita.testler)) return 'harita test kayıtları yok';
  for (const [ad, kayit] of Object.entries(harita.testler)) {
    if (!kayit || typeof kayit !== 'object' || Array.isArray(kayit)) return `kayıt geçersiz: ${ad}`;
    if (typeof kayit.sha !== 'string') return `kaydın özeti yok: ${ad}`;
    for (const alan of ['okunan', 'dizin', 'ozy', 'desenler', 'surec', 'belirsiz']) {
      if (kayit[alan] !== undefined && !dizgeDizisiMi(kayit[alan])) return `kayıt alanı geçersiz: ${ad}.${alan}`;
    }
  }
  return null;
}

function ekle(harita, anahtar, test) {
  const liste = harita.get(anahtar);
  if (liste) liste.push(test);
  else harita.set(anahtar, [test]);
}

/**
 * Haritadan ters indeks: yol → testler (okunan), dizin → testler, alt ağaç → testler, desen grubu → testler.
 * ÖNBELLEKLENMEZ (nesne kimliğine göre önbellek, aynı nesnenin yerinde değiştirilmesi halinde bayat indeks verirdi; kurma maliyeti ms).
 */
function indeksKur(harita) {
  const okunan = new Map();
  const dizin = new Map();
  const ozy = new Map();
  const desenGruplari = new Map();
  for (const [test, kayit] of Object.entries(harita.testler)) {
    for (const p of kayit.okunan || []) ekle(okunan, p, test);
    for (const p of kayit.dizin || []) ekle(dizin, p, test);
    for (const p of kayit.ozy || []) ekle(ozy, p, test);
    if (kayit.desenler && kayit.desenler.length > 0) {
      const imza = JSON.stringify(kayit.desenler);
      let grup = desenGruplari.get(imza);
      if (!grup) {
        grup = { derli: desenleriDerle(kayit.desenler), testler: [] };
        desenGruplari.set(imza, grup);
      }
      grup.testler.push(test);
    }
  }
  return { okunan, dizin, ozy, desenGruplari: [...desenGruplari.values()] };
}

/** `a/b/c.md` → ['a', 'a/b'] (yolu İÇEREN dizinler, kökten derine). */
function ustDizinler(yol) {
  const parcalar = yol.split('/');
  const cikti = [];
  for (let i = 1; i < parcalar.length; i++) cikti.push(parcalar.slice(0, i).join('/'));
  return cikti;
}

/** Bir değişen yolu okuyan/kapsayan testler (Set). */
function haritaEslesmeleri(indeks, yol) {
  const bulunan = new Set();
  const uste = ustDizinler(yol);
  const tumu = (liste) => {
    for (const t of liste || []) bulunan.add(t);
  };
  tumu(indeks.okunan.get(yol));
  for (const u of uste) tumu(indeks.okunan.get(u));
  tumu(indeks.dizin.get(uste.length > 0 ? uste[uste.length - 1] : '.'));
  tumu(indeks.ozy.get('.'));
  for (const u of uste) tumu(indeks.ozy.get(u));
  for (const grup of indeks.desenGruplari) {
    if (grup.derli.arti.some((f) => f(yol)) && !grup.derli.eksi.some((f) => f(yol))) tumu(grup.testler);
  }
  return bulunan;
}

/** Haritanın küresel listeleri (kurulum evresi okumaları, ana süreç yardımcılarının desenleri) için neden metni ya da null. */
function haritaKureselNedeni(harita, yol) {
  for (const p of harita.kuresel || []) {
    if (yol === p || yol.startsWith(`${p}/`) || p === '.') return `kurulum evresinde okunan yol (${p})`;
  }
  if ((harita.kuresel_desenler || []).length > 0 && globEslesir(harita.kuresel_desenler, yol)) return 'test dışı kodun import.meta.glob deseni kapsıyor';
  return null;
}

function tamSonuc(neden, testDosyalari) {
  const hepsi = Array.isArray(testDosyalari) ? testDosyalari.filter((t) => typeof t === 'string').sort() : [];
  return { tam: true, secilen: hepsi, neden: Array.isArray(neden) ? neden : [String(neden)] };
}

/** `degisenDosyalar` içinde `vitest related` için hesaplanacak dosyalar (var olan, test olmayan, içe aktarılabilir). */
function ilgiliAdaylari(yollar, dosyaVarMi) {
  return yollar.filter((y) => ICE_AKTARILABILIR.test(y) && !TEST_DESENI.test(y) && (typeof dosyaVarMi === 'function' ? dosyaVarMi(y) !== false : true));
}

// ---------------------------------------------------------------------------------------------------------------------------
// SAHTELENEN MODÜL (ALT-503): `vi.mock('<modül>', fabrika)` modülü GERÇEKTEN içe aktarmaz; fabrika yalnız o an bilinen dışa aktarımları verir. Modüle yeni
// bir dışa aktarım BAĞLANINCA (#4219: yükleyiciye yeni export, iki sayfa testi 53 örnek) sahteleyen test yalnız CI'da düştü: `vitest related` testi bu modül için
// görmez (grafikte kenar yok) ve harita (çalışırken okunan dosya) sahte modülü hiç okumaz. Bu kol, değişen kod dosyasını vi.mock/vi.doMock/vi.unmock ile
// SAHTELEYEN testleri de seçer (statik tarama; çözümleme yalnız göreli ve `@/` belirteçleri; paket adları kapsam dışıdır: onları bu repo değiştirmez).
// DÜRÜSTÇE ELE ALINMAYAN SINIR: belirteç değişkense / şablonlu dizgeyse (`vi.mock(ad)`) çözülemez; sahteyi bir YARDIMCI dosya kuruyorsa (test kaynağında vi.mock yok) görülmez.
// ---------------------------------------------------------------------------------------------------------------------------

/** vi.mock('...'), vi.doMock('...'), vi.unmock('...'), vi.doUnmock('...') ve `vi.mock(import('...'))` biçimleri (ilk bağımsız değişken dizgesi). */
const SAHTE_DESENI = /\bvi\s*\.\s*(?:mock|doMock|unmock|doUnmock)\s*\(\s*(?:import\s*\(\s*)?(['"`])([^'"`\n$]+)\1/g;

/** Test kaynağındaki sahtelenen modül belirteçleri. SAF. */
function sahtelenenBelirtecler(kaynak) {
  if (typeof kaynak !== 'string' || !kaynak.includes('vi')) return [];
  const bulunan = [];
  for (const m of kaynak.matchAll(SAHTE_DESENI)) bulunan.push(m[2]);
  return bulunan;
}

/** `a/b/index.ts` ve `a/b.ts` aynı modüldür: uzantı ve sondaki `/index` atılır. */
function modulAdayi(yol) {
  return String(yol)
    .replace(/\.(?:[cm]?[jt]sx?|json)$/, '')
    .replace(/\/index$/, '');
}

/** Belirteci test yoluna göre depo-göreli, uzantısız modül adına çevirir; çözülemeyen (paket adı, node:) için null. `takmaKoku`: `@/` nereye çıkar (kök testler 'src/', uygulama testleri ''). */
function sahteHedefi(belirtec, testYolu, takmaKoku) {
  let ham = null;
  if (belirtec.startsWith('./') || belirtec.startsWith('../')) ham = path.posix.join(path.posix.dirname(testYolu), belirtec);
  else if (belirtec.startsWith('@/')) ham = takmaKoku + belirtec.slice(2);
  if (ham === null) return null;
  return modulAdayi(path.posix.normalize(ham));
}

/**
 * Değişen kod dosyalarını sahteleyen testler. SAF ve FIRLATMAZ: kaynağı okunamayan test ayrı sayılır (çağıran güvenli tarafta seçer).
 *   degisen      normalleşmiş değişen yollar (testler ve kod karışık; yalnız içe aktarılabilir olanlar sayılır)
 *   testler      aday test yolları
 *   kaynakOku    (test) => string (fırlatabilir)
 * Dönüş: { secilen: string[], okunamayan: string[] }
 */
function sahteleyenTestler(degisen, testler, kaynakOku, takmaKoku) {
  const hedefler = new Set(degisen.filter((y) => ICE_AKTARILABILIR.test(y) && !TEST_DESENI.test(y)).map(modulAdayi));
  const secilen = [];
  const okunamayan = [];
  if (hedefler.size === 0 || typeof kaynakOku !== 'function') return { secilen, okunamayan };
  for (const t of testler) {
    let kaynak;
    try {
      kaynak = kaynakOku(t);
    } catch {
      okunamayan.push(t);
      continue;
    }
    for (const b of sahtelenenBelirtecler(kaynak)) {
      const hedef = sahteHedefi(b, t, takmaKoku);
      if (hedef !== null && hedefler.has(hedef)) {
        secilen.push(t);
        break;
      }
    }
  }
  return { secilen, okunamayan };
}

function secIc(girdi) {
  const { degisenDosyalar, testDosyalari, harita, ilgili, tazelik, dosyaVarMi, siniflayici, kaynakOku } = girdi;
  if (!Array.isArray(testDosyalari) || testDosyalari.length === 0 || !dizgeDizisiMi(testDosyalari)) {
    return tamSonuc(['test dosyası listesi yok ya da geçersiz: karar verilemez'], testDosyalari);
  }
  if (!Array.isArray(degisenDosyalar)) return tamSonuc(['değişen dosya listesi bir dizi değil'], testDosyalari);
  if (degisenDosyalar.length === 0) return tamSonuc(['değişen dosya listesi boş: karar verilemez'], testDosyalari);
  if (degisenDosyalar.length >= DOSYA_SINIRI) {
    return tamSonuc([`${degisenDosyalar.length} dosya değişmiş (sınır ${DOSYA_SINIRI}): kaba seçim güvenilmez`], testDosyalari);
  }
  const sorun = haritaSorunu(harita);
  if (sorun) return tamSonuc([`harita kullanılamaz: ${sorun}`], testDosyalari);
  if (tazelik && typeof tazelik === 'object' && tazelik.arac !== undefined && tazelik.arac !== harita.arac) {
    return tamSonuc(['harita bayat: ölçüm aracı (kaydedici/kurulum/yapılandırma) haritanın ölçüldüğü sürümden farklı'], testDosyalari);
  }

  const yollar = [];
  for (const ham of degisenDosyalar) {
    const norm = yoluNormalle(ham);
    if (norm.sebep) return tamSonuc([`'${String(ham).slice(0, 80)}' kullanılamaz: ${norm.sebep}`], testDosyalari);
    yollar.push(norm.yol);
  }
  const tekil = [...new Set(yollar)].sort();
  const kureselGirdileri = [...KURESEL_GIRDILER, ...siniflayiciGirdileri(siniflayici)];
  for (const y of tekil) {
    const neden = kureselGirdiNedeni(y, kureselGirdileri) || haritaKureselNedeni(harita, y);
    if (neden) return tamSonuc([`${y}: ${neden}`], testDosyalari);
  }
  const kokler = new Set(harita.kokler);
  for (const y of tekil) {
    if (!kokler.has(y.split('/')[0])) return tamSonuc([`${y}: haritanın bilmediği kök (sınıflanamayan yol)`], testDosyalari);
  }
  for (const y of tekil) {
    // Silinen TEST dosyası içe aktarılmaz (başka testi kıramaz; onu OKUYAN test haritada yoluyla bulunur): tam gerektirmez.
    const kodMu = KOD_YUZEYLERI.some((o) => y.startsWith(o)) && !/\.(?:md|mdx|txt|snap|csv)$/i.test(y) && !TEST_DESENI.test(y);
    if (kodMu && typeof dosyaVarMi === 'function' && dosyaVarMi(y) === false) {
      return tamSonuc([`${y}: silinmiş/taşınmış kod dosyası (içe aktaran testi grafikte görünmez)`], testDosyalari);
    }
  }

  const liste = new Set(testDosyalari);
  const secilen = new Set();
  const neden = [];

  const degisenTestler = tekil.filter((y) => TEST_DESENI.test(y) || liste.has(y));
  for (const y of degisenTestler) if (liste.has(y)) secilen.add(y);
  neden.push(`${tekil.length} değişen dosya; ${degisenTestler.length} tanesi test dosyası`);

  const adaylar = ilgiliAdaylari(tekil, dosyaVarMi);
  let ilgiliSayisi = 0;
  if (adaylar.length > 0) {
    let sonuc;
    try {
      sonuc = typeof ilgili === 'function' ? ilgili(adaylar) : null;
    } catch (e) {
      return tamSonuc([`vitest related hesaplanamadı (${hataMetni(e)}): güvenli tarafta tam`], testDosyalari);
    }
    if (!dizgeDizisiMi(sonuc)) return tamSonuc(['vitest related sonucu yok ya da geçersiz: güvenli tarafta tam'], testDosyalari);
    for (const t of sonuc) {
      const norm = yoluNormalle(t);
      if (norm.yol && liste.has(norm.yol)) {
        if (!secilen.has(norm.yol)) ilgiliSayisi += 1;
        secilen.add(norm.yol);
      }
    }
    neden.push(`vitest related (${adaylar.length} dosya için): ${ilgiliSayisi} yeni test`);
  } else {
    neden.push('vitest related atlandı: içe aktarılabilir dosya değişmedi');
  }

  const indeks = indeksKur(harita);
  let haritaSayisi = 0;
  for (const y of tekil) {
    for (const t of haritaEslesmeleri(indeks, y)) {
      if (liste.has(t) && !secilen.has(t)) haritaSayisi += 1;
      if (liste.has(t)) secilen.add(t);
    }
  }
  neden.push(`harita eşleşmesi: ${haritaSayisi} yeni test`);

  // ALT-503: değişen kod dosyasını vi.mock ile SAHTELEYEN testler (grafik ve harita bunları görmez). Kaynağı okunamayan test güvenli tarafta seçilir.
  if (typeof kaynakOku === 'function') {
    const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, 'src/');
    let sahteYeni = 0;
    for (const t of [...sahte.secilen, ...sahte.okunamayan]) {
      if (!secilen.has(t)) sahteYeni += 1;
      secilen.add(t);
    }
    if (sahte.secilen.length > 0 || sahte.okunamayan.length > 0) {
      neden.push(`vi.mock ile sahtelenen modül: ${sahte.secilen.length} test (${sahteYeni} yeni)${sahte.okunamayan.length > 0 ? `; kaynağı okunamayan ${sahte.okunamayan.length}` : ''}`);
    }
  }

  let belirsiz = 0;
  let kayitsiz = 0;
  let bayat = 0;
  const tazeTestler = tazelik && typeof tazelik === 'object' && tazelik.testler && typeof tazelik.testler === 'object' ? tazelik.testler : null;
  for (const t of liste) {
    const kayit = harita.testler[t];
    let nedeni = null;
    if (!kayit) {
      kayitsiz += 1;
      nedeni = 'kayitsiz';
    } else if (tazeTestler && tazeTestler[t] !== kayit.sha) {
      bayat += 1;
      nedeni = 'bayat';
    } else if (kayit.belirsiz && kayit.belirsiz.length > 0) {
      belirsiz += 1;
      nedeni = 'belirsiz';
    }
    if (nedeni) secilen.add(t);
  }
  // ALT-83b: harita çürümeye başlayınca BLOKLAMAYAN uyarı (kırmızı kapı INV-TEST-HARITA-1'dedir, yüzde 20). Aynı satıra eklenir: neden sırası/indeksleri değişmez,
  // `--yerel` çıktısı bu satırı zaten yazar. Küçük listelerde (birim test düzenekleri) uyarı verilmez. `%` işareti satirTemizle'de silindiği için "yüzde" yazılır.
  const bayatKayitsiz = bayat + kayitsiz;
  const bayatUyari =
    tazeTestler && liste.size >= BAYAT_UYARI_ASGARI_TEST && bayatKayitsiz / liste.size > BAYAT_UYARI_ORANI
      ? `; UYARI: harita yüzde ${Math.round((100 * bayatKayitsiz) / liste.size)} bayat/kayıtsız (${bayatKayitsiz}/${liste.size}), tazele: node scripts/ci/test-haritasi-uret.cjs --bayat`
      : '';
  neden.push(`her zaman koşan: ${belirsiz + kayitsiz + bayat} test (belirsiz ${belirsiz}, haritada yok ${kayitsiz}, bayat kayıt ${bayat})${bayatUyari}`);
  const sirali = [...secilen].sort();
  neden.push(`seçilen ${sirali.length}/${liste.size} test dosyası`);
  return { tam: false, secilen: sirali, neden };
}

/**
 * Seçim. SAF ve FIRLATMAZ: her hata, belirsizlik ve hesaplanamayan girdi `tam`dır.
 *   degisenDosyalar  PR'ın değişen yolları (`git diff -z --name-only --no-renames HEAD^1 HEAD`; taşıma eski+yeni yolu birlikte verir)
 *   testDosyalari    vitest'in bu koşuda listelediği test dosyaları (köke göreli POSIX)
 *   harita           scripts/ci/test-haritasi.json (ayrıştırılmış nesne)
 *   ilgili           (dosyalar: string[]) => string[]: `vitest related` sonucu (eşzamanlı; CLI önceden hesaplar)
 *   tazelik          (isteğe bağlı) { arac, testler: { yol: özet } }: haritanın bayatlığını ölçer (CLI HER ZAMAN verir)
 *   dosyaVarMi       (isteğe bağlı) (yol) => boolean: silinen kod dosyasını bulur
 *   siniflayici      (isteğe bağlı) degisiklik-sinifi.cjs dışa aktarımı: HER_ZAMAN_TAM girdileri küresele eklenir
 * Dönüş: { tam: boolean, secilen: string[] (tam ise TÜM testler), neden: string[] }
 */
function sec(girdi) {
  try {
    return secIc(girdi || {});
  } catch (e) {
    return tamSonuc([`seçim sırasında beklenmeyen hata (${hataMetni(e)}): güvenli tarafta tam`], girdi && girdi.testDosyalari);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// UYGULAMALAR (`apps/<ad>/`): YALNIZ `--yerel` (ALT-303). CI kolu (`--yerel` yok) bu bölümü HİÇ ÇAĞIRMAZ ve davranışı DEĞİŞMEDİ.
//
// Sorun: kök vitest `apps/**`'i dışlar (vitest.config.ts) ve harita `apps`'i tanımaz (`kokler`'de yok); her `apps/...` değişikliği `sec` içinde
// "haritanın bilmediği kök" ile TAM'a düşüyordu ve `--yerel` TAM'da HİÇ test koşmuyordu. Uygulamanın kendi testleri (ör. apps/site) yalnız
// uygulamanın KENDİ vitest'inde koşar (CI: .github/workflows/yeni-site.yml).
//
// Uygulama seçimi (her zaman GÜVENLİ taraf: hata ve belirsizlik = uygulamanın TÜM testleri; yerel kipte tam uygulama paketi kabul edilir):
//   1. değişen TEST dosyaları,
//   2. uygulamanın kendi vitest'iyle `related` (içe aktarma grafiği; cwd = uygulama dizini, yollar uygulamaya göreli),
//   3. DOSYA SİSTEMİNİ okuyan testler HER ZAMAN (ağacı kendisi tarar: `related` onları göremez; ör. sozluk-sizma.test.ts `readdirSync` ile gezer).
//   Küresel girdiler (package.json, tsconfig*.json, vitest*) ve silinmiş kod dosyası: TÜM uygulama.
// DÜRÜSTÇE ELE ALINMAYAN SINIR: dosya sistemini bir YARDIMCI modül üzerinden okuyan test taranmaz (yalnız test kaynağının KENDİSİ taranır).
// ---------------------------------------------------------------------------------------------------------------------------

/** Uygulamaların üst dizini. */
const UYGULAMA_KOKU = 'apps';
/** Uygulamanın kendi vitest yapılandırması: yoksa o uygulama yerelde koşturulamaz (UYARI yazılır, sessiz geçilmez). */
const UYGULAMA_AYAR_DESENI = /^vitest\.config\.[cm]?[jt]s$/;
/** Dosya sistemini okuyan test: statik tarama (test kaynağı metni). Bu testler uygulama seçiminde HER ZAMAN koşar. */
const FS_OKUMA_DESENI = /readdirSync|readFileSync|readFile\(|import\.meta\.glob|\?raw|globSync/;
/** Uygulama İÇİNDE değişince uygulamanın TÜM testlerini seçtiren girdiler (yazım biçimi KURESEL_GIRDILER ile aynı; yollar uygulama köküne göre). */
const UYGULAMA_KURESEL_GIRDILERI = Object.freeze(['package.json', 'tsconfig*.json', 'vitest*']);

/** Test kaynağı dosya sistemini okuyor mu? SAF, fırlatmaz; metin değilse (okunamadı) `true`: güvenli taraf, o test koşar. */
function fsOkumaVarMi(kaynak) {
  if (typeof kaynak !== 'string') return true;
  return FS_OKUMA_DESENI.test(kaynak);
}

/** Normalleşmiş yol `apps/<ad>/<yol>` (en az üç bileşen) ise `{ ad, goreli }`, değilse null. `apps/<dosya>` uygulama değildir. */
function uygulamaYolunuAyir(yol) {
  const parcalar = String(yol).split('/');
  if (parcalar[0] !== UYGULAMA_KOKU || parcalar.length < 3) return null;
  return { ad: parcalar[1], goreli: parcalar.slice(2).join('/') };
}

/**
 * Değişen yolları ayırır. SAF ve FIRLATMAZ.
 *   uygulamaAyari(ad)  → `{ dizin: 'apps/<ad>', paket: '<package.json adı>' }` (uygulamanın `vitest.config.*` dosyası varsa) ya da null
 *   dönüş: { uygulamalar: Map<ad, { ayar, degisen: string[] (uygulamaya GÖRELİ, normal) }>, geriKalan: string[] (kök seçime), uyarilar: string[] }
 * `apps/<ad>/...` yolu: ayarı olan uygulamaya gider; ayarı OLMAYAN uygulamaya UYARI yazılır ve kök seçime GİTMEZ (kök vitest `apps/**`'i zaten dışlar; kök
 * "bilinmeyen kök → tam" kararına gitmesi yalnız gürültüydü ve hiçbir test koşmuyordu). Geri kalan (geçersiz yol dahil) AYNEN kök seçime geçer.
 */
function uygulamaDegisenleriniAyir(degisen, uygulamaAyari) {
  const uygulamalar = new Map();
  const geriKalan = [];
  const uyarilar = [];
  if (!Array.isArray(degisen)) return { uygulamalar, geriKalan: degisen, uyarilar };
  const ayarsiz = new Map();
  for (const ham of degisen) {
    const norm = yoluNormalle(ham);
    const ayrik = norm.yol ? uygulamaYolunuAyir(norm.yol) : null;
    if (!ayrik) {
      geriKalan.push(ham);
      continue;
    }
    if (!uygulamalar.has(ayrik.ad) && !ayarsiz.has(ayrik.ad)) {
      let ayar = null;
      try {
        ayar = typeof uygulamaAyari === 'function' ? uygulamaAyari(ayrik.ad) : null;
      } catch {
        ayar = null;
      }
      if (ayar && typeof ayar === 'object' && typeof ayar.dizin === 'string') uygulamalar.set(ayrik.ad, { ayar, degisen: [] });
      else ayarsiz.set(ayrik.ad, 0);
    }
    if (uygulamalar.has(ayrik.ad)) uygulamalar.get(ayrik.ad).degisen.push(ayrik.goreli);
    else ayarsiz.set(ayrik.ad, ayarsiz.get(ayrik.ad) + 1);
  }
  for (const [ad, sayi] of ayarsiz) {
    uyarilar.push(
      `Uyarı: ${UYGULAMA_KOKU}/${ad} içinde ${sayi} dosya değişti ama ${UYGULAMA_KOKU}/${ad}/vitest.config.* YOK: bu uygulamanın testleri yerelde koşturulmadı ` +
        '(kök vitest apps/** dışlar; uygulamaya kendi vitest yapılandırması gerekir).',
    );
  }
  for (const u of uygulamalar.values()) u.degisen = [...new Set(u.degisen)].sort();
  return { uygulamalar, geriKalan, uyarilar };
}

/** Uygulamanın TÜM testleri: `secilen` bilinen tüm test listesidir (liste yoksa boş: koşucu `tam`da dosya süzgeci VERMEZ, uygulamanın tamamını koşar). */
function uygulamaTam(neden, testDosyalari) {
  const hepsi = dizgeDizisiMi(testDosyalari) ? [...new Set(testDosyalari)].sort() : [];
  return { tam: true, neden: Array.isArray(neden) ? neden : [String(neden)], secilen: hepsi };
}

function uygulamaSecIc(girdi) {
  const { degisen, testDosyalari, ilgili, fsOkuyorMu, dosyaVarMi, kaynakOku } = girdi;
  if (!dizgeDizisiMi(testDosyalari)) return uygulamaTam(['uygulamanın test listesi yok ya da geçersiz: karar verilemez'], null);
  if (!Array.isArray(degisen) || degisen.length === 0) return uygulamaTam(['uygulamada değişen dosya listesi yok ya da boş: karar verilemez'], testDosyalari);
  const yollar = [];
  for (const ham of degisen) {
    const norm = yoluNormalle(ham);
    if (norm.sebep) return uygulamaTam([`'${String(ham).slice(0, 80)}' kullanılamaz: ${norm.sebep}`], testDosyalari);
    yollar.push(norm.yol);
  }
  const tekil = [...new Set(yollar)].sort();
  for (const y of tekil) {
    const neden = kureselGirdiNedeni(y, UYGULAMA_KURESEL_GIRDILERI);
    if (neden) return uygulamaTam([`${y}: uygulama ${neden}`], testDosyalari);
  }
  for (const y of tekil) {
    // Silinen TEST dosyası içe aktarılmaz (başka testi kıramaz): tam gerektirmez. Silinen kod dosyası ise `related` grafiğinde görünmez.
    if (ICE_AKTARILABILIR.test(y) && !TEST_DESENI.test(y) && typeof dosyaVarMi === 'function' && dosyaVarMi(y) === false) {
      return uygulamaTam([`${y}: silinmiş/taşınmış dosya (içe aktaran testi grafikte görünmez)`], testDosyalari);
    }
  }

  const liste = new Set(testDosyalari);
  const secilen = new Set();
  const neden = [];

  const degisenTestler = tekil.filter((y) => liste.has(y));
  for (const y of degisenTestler) secilen.add(y);
  neden.push(`${tekil.length} değişen dosya; ${degisenTestler.length} tanesi uygulamanın test dosyası`);

  const adaylar = ilgiliAdaylari(tekil, dosyaVarMi);
  if (adaylar.length > 0) {
    let sonuc;
    try {
      sonuc = typeof ilgili === 'function' ? ilgili(adaylar) : null;
    } catch (e) {
      return uygulamaTam([`vitest related hesaplanamadı (${hataMetni(e)}): güvenli tarafta uygulamanın tüm testleri`], testDosyalari);
    }
    if (!dizgeDizisiMi(sonuc)) return uygulamaTam(['vitest related sonucu yok ya da geçersiz: güvenli tarafta uygulamanın tüm testleri'], testDosyalari);
    let yeni = 0;
    for (const t of sonuc) {
      const bulunan = yoluNormalle(t).yol;
      if (bulunan && liste.has(bulunan)) {
        if (!secilen.has(bulunan)) yeni += 1;
        secilen.add(bulunan);
      }
    }
    neden.push(`vitest related (${adaylar.length} dosya için): ${yeni} yeni test`);
  } else {
    neden.push('vitest related atlandı: içe aktarılabilir dosya değişmedi');
  }

  // ALT-503: değişen dosyayı vi.mock ile sahteleyen testler (uygulama testlerinde `@/` uygulama köküne çıkar: apps/site tsconfig `@/*` → `./*`).
  if (typeof kaynakOku === 'function') {
    const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, '');
    let sahteYeni = 0;
    for (const t of [...sahte.secilen, ...sahte.okunamayan]) {
      if (!secilen.has(t)) sahteYeni += 1;
      secilen.add(t);
    }
    if (sahte.secilen.length > 0 || sahte.okunamayan.length > 0) {
      neden.push(`vi.mock ile sahtelenen modül: ${sahte.secilen.length} test (${sahteYeni} yeni)${sahte.okunamayan.length > 0 ? `; kaynağı okunamayan ${sahte.okunamayan.length}` : ''}`);
    }
  }

  // Dosya sistemini okuyan testler HER ZAMAN koşar: ağacı kendisi tarar, `related` onları görmez. Kaynağı okunamayan ya da sınıflanamayan test OKUYOR sayılır (güvenli taraf).
  let fsToplam = 0;
  let fsYeni = 0;
  let okunamayan = 0;
  for (const t of liste) {
    let okuyor = true;
    if (typeof fsOkuyorMu === 'function') {
      try {
        okuyor = fsOkuyorMu(t) !== false;
      } catch {
        okunamayan += 1;
      }
    }
    if (okuyor) {
      fsToplam += 1;
      if (!secilen.has(t)) fsYeni += 1;
      secilen.add(t);
    }
  }
  neden.push(`dosya sistemini okuyan test (her zaman koşar): ${fsToplam} test, ${fsYeni} yeni${okunamayan > 0 ? `; kaynağı okunamayan ${okunamayan}` : ''}`);
  const siraliSecim = [...secilen].sort();
  neden.push(`seçilen ${siraliSecim.length}/${liste.size} test dosyası`);
  return { tam: false, secilen: siraliSecim, neden };
}

/**
 * Bir uygulamanın seçimi. SAF ve FIRLATMAZ: her hata ve belirsizlik `tam` (= uygulamanın TÜM testleri).
 *   degisen        uygulamaya GÖRELİ değişen yollar
 *   testDosyalari  uygulamanın vitest'inin listelediği test dosyaları (uygulamaya göreli POSIX)
 *   ilgili         (dosyalar: string[]) => string[]: uygulamanın vitest'iyle `related` sonucu (eşzamanlı; CLI önceden hesaplar)
 *   fsOkuyorMu     (test: string) => boolean: test dosya sistemini okuyor mu (`fsOkumaVarMi` ile test kaynağı)
 *   dosyaVarMi     (isteğe bağlı) (yol) => boolean: silinen dosyayı bulur
 * Dönüş: { tam: boolean, secilen: string[], neden: string[] }
 */
function uygulamaSec(girdi) {
  try {
    return uygulamaSecIc(girdi || {});
  } catch (e) {
    return uygulamaTam([`uygulama seçimi sırasında beklenmeyen hata (${hataMetni(e)}): güvenli tarafta uygulamanın tüm testleri`], girdi && girdi.testDosyalari);
  }
}

/** Dizindeki uygulamanın ayarı: `vitest.config.*` varsa `{ dizin, paket }` (paket = package.json adı; yoksa dizin), yoksa null. Asla fırlatmaz. */
function uygulamaAyariOku(kok) {
  return (ad) => {
    const dizin = path.join(kok, UYGULAMA_KOKU, ad);
    try {
      if (!fs.readdirSync(dizin).some((d) => UYGULAMA_AYAR_DESENI.test(d))) return null;
    } catch {
      return null;
    }
    let paket = `${UYGULAMA_KOKU}/${ad}`;
    try {
      const adi = JSON.parse(fs.readFileSync(path.join(dizin, 'package.json'), 'utf8')).name;
      if (typeof adi === 'string' && adi !== '') paket = adi;
    } catch {
      /* package.json yok ya da okunamadı: dizin adı gösterilir */
    }
    return { dizin: `${UYGULAMA_KOKU}/${ad}`, paket };
  };
}

/**
 * Plandaki her uygulama için seçimi hesaplar (uygulamanın KENDİ vitest oturumu: test listesi + `related`). ASLA fırlatmaz: oturum açılamaz ya da grafik
 * kurulamazsa o uygulamanın TÜM testleri seçilir. Dönüş: [{ ad, dizin, paket, toplam, sonuc }].
 */
async function uygulamaSecimleri(plan, kok, oturumAc) {
  const cikti = [];
  // GERÇEK vitest oturumu uygulama dizininde AÇILIR (cwd = uygulama): uygulamanın PostCSS yapılandırması göreli yol kullanır (`tailwindcss: { config: './tailwind.config.ts' }`);
  // cwd kök kalırsa `related` grafiği "[postcss] Cannot read properties of undefined (reading 'blocklist')" ile düşer (ALT-303'te ölçüldü: cwd=kök hata, cwd=uygulama 17 test).
  // `execFile` işçileri cwd'yi miras alır. Enjekte oturumda (testler) cwd'ye dokunulmaz.
  const gercekOturum = oturumAc === vitestOturumuAc;
  const eskiCwd = process.cwd();
  for (const [ad, u] of plan.uygulamalar) {
    let oturum = null;
    let testler = [];
    let sonuc;
    try {
      const mutlak = path.join(kok, u.ayar.dizin);
      if (gercekOturum) {
        try {
          process.chdir(mutlak);
        } catch {
          /* cwd değişmedi: grafik kurulamazsa uygulamanın tüm testleri seçilir (güvenli taraf) */
        }
      }
      oturum = await oturumAc(mutlak);
      testler = oturum.testler;
      const dosyaVarMi = (y) => fs.existsSync(path.join(mutlak, y));
      const fsOkuyorMu = (t) => fsOkumaVarMi(fs.readFileSync(path.join(mutlak, t), 'utf8'));
      const kaynakOku = (t) => fs.readFileSync(path.join(mutlak, t), 'utf8');
      const girdi = { degisen: u.degisen, testDosyalari: testler, dosyaVarMi, fsOkuyorMu, kaynakOku };
      // Grafik (en pahalı iş) yalnız karar GERÇEKTEN ona bağlıysa kurulur (kök seçimle aynı iki geçiş).
      sonuc = uygulamaSec({ ...girdi, ilgili: ilgiliGerekliSinyali });
      if (ilgiliGerekliMi(sonuc)) {
        let ilgiliSonuc = null;
        let hata = null;
        try {
          ilgiliSonuc = await oturum.ilgili(ilgiliAdaylari(u.degisen, dosyaVarMi));
        } catch (e) {
          hata = e;
        }
        sonuc = uygulamaSec({
          ...girdi,
          ilgili: () => {
            if (hata) throw hata;
            return ilgiliSonuc;
          },
        });
      }
    } catch (e) {
      sonuc = uygulamaTam([`uygulama seçimi hesaplanamadı (${hataMetni(e)}): güvenli tarafta uygulamanın tüm testleri`], testler);
    } finally {
      if (oturum) {
        try {
          await oturum.kapat();
        } catch {
          /* kapanış hatası sonucu değiştirmez */
        }
      }
      if (gercekOturum) {
        try {
          process.chdir(eskiCwd);
        } catch {
          /* eski cwd geri yüklenemedi: süreç zaten seçimi bitirip çıkıyor */
        }
      }
    }
    cikti.push({ ad, dizin: u.ayar.dizin, paket: u.ayar.paket, toplam: Array.isArray(testler) ? testler.length : 0, sonuc });
  }
  return cikti;
}

// ---------------------------------------------------------------------------------------------------------------------------
// ÖZETLER (tazelik)
// ---------------------------------------------------------------------------------------------------------------------------

/** Metin özeti: satır sonu normalleştirilir (Windows CRLF çalışma ağacı ile Linux LF aynı özeti vermeli). 16 onaltılık hane. */
function icerikOzeti(metin) {
  return crypto.createHash('sha1').update(String(metin).split('\r\n').join('\n')).digest('hex').slice(0, 16);
}

function dosyaOzeti(kok, goreli) {
  return icerikOzeti(fs.readFileSync(path.join(kok, goreli), 'utf8'));
}

/** Ölçüm aracının özeti (kaydedici + kurulum + yapılandırma). Dosya okunamazsa `yok` yazılır (özet haritadakiyle eşleşmez: bayat). */
function aracOzeti(kok) {
  const parcalar = ARAC_DOSYALARI.map((d) => {
    try {
      return `${d}:${dosyaOzeti(kok, d)}`;
    } catch {
      return `${d}:yok`;
    }
  });
  return icerikOzeti(parcalar.join('\n'));
}

/** CLI'nin `sec`e verdiği tazelik nesnesi: araç özeti + listedeki her testin kaynak özeti. */
function tazelikHesapla(kok, testDosyalari) {
  const testler = {};
  for (const t of testDosyalari) {
    try {
      testler[t] = dosyaOzeti(kok, t);
    } catch {
      testler[t] = 'okunamadi';
    }
  }
  return { arac: aracOzeti(kok), testler };
}

// ---------------------------------------------------------------------------------------------------------------------------
// vitest: test listesi + `related` (içe aktarma grafiği)
// ---------------------------------------------------------------------------------------------------------------------------

function kokDizini() {
  return path.resolve(__dirname, '..', '..');
}

function posix(yol) {
  return yol.split(path.sep).join('/');
}

// ---------------------------------------------------------------------------------------------------------------------------
// İçe aktarma grafiği: paralel kurulum (kod PR'ında seçimin süresi bununla belirlenir)
// ---------------------------------------------------------------------------------------------------------------------------

/** Dizi `n` ayrık parçaya bölünür: i. parça = sıra % n === i (birleşimleri liste, kesişimleri boş). Parçalama GİRDİ SIRASINA bağlıdır: çağıran sıralı vermelidir. SAF. */
function parcala(liste, n) {
  const sayi = Number.isInteger(n) && n > 0 ? n : 1;
  const parcalar = Array.from({ length: sayi }, () => []);
  liste.forEach((oge, sira) => parcalar[sira % sayi].push(oge));
  return parcalar;
}

/** Paralel işçi sayısı: `VENTHUB_TEST_SEC_ISCI` (1..8 tam sayı; 1 = sıralı) ya da çekirdek sayısı (en çok ISCI_AZAMI). Geçersiz ortam değeri SIRALI (1) sayılır. SAF (ortam ve çekirdek parametre). */
function isciSayisi(ortam = process.env, cekirdek = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length) {
  const ham = ortam.VENTHUB_TEST_SEC_ISCI;
  if (ham !== undefined && ham !== '') {
    const n = Number(ham);
    return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 1;
  }
  return Math.max(1, Math.min(ISCI_AZAMI, Number.isInteger(cekirdek) ? cekirdek : 1));
}

/**
 * İşçi çıktılarını (`[test, [bağımlılık...]]` dizileri) Map<test, Set<bağımlılık>> yapar. Beklenen her test TAM BİR KEZ gelmeli: eksik, yinelenen ya da
 * bilinmeyen test ve bozuk girdi FIRLATIR (çağıran sıralı kuruluma düşer; eksik bir grafik testi sessizce düşürürdü). SAF.
 */
function grafikBirlestir(parcalar, beklenenTestler) {
  const beklenen = new Set(beklenenTestler);
  const harita = new Map();
  if (!Array.isArray(parcalar)) throw new Error('işçi çıktıları dizi değil');
  for (const parca of parcalar) {
    if (!Array.isArray(parca)) throw new Error('işçi çıktısı dizi değil');
    for (const girdi of parca) {
      if (!Array.isArray(girdi) || girdi.length !== 2 || typeof girdi[0] !== 'string' || !dizgeDizisiMi(girdi[1])) throw new Error('işçi girdisi geçersiz');
      const [test, bagimliliklar] = girdi;
      if (!beklenen.has(test)) throw new Error(`işçi bilinmeyen test döndürdü: ${test.slice(0, 80)}`);
      if (harita.has(test)) throw new Error(`test iki işçide: ${test.slice(0, 80)}`);
      harita.set(test, new Set(bagimliliklar));
    }
  }
  if (harita.size !== beklenen.size) throw new Error(`işçilerden ${beklenen.size - harita.size} test eksik geldi`);
  return harita;
}

/**
 * İçe aktarma grafiği: n > 1 ise n işçi sürecinde PARALEL (her biri ayrı vitest oturumu, sıra % n kuralıyla ayrık parça); herhangi bir hata ya da tutarsızlıkta
 * SIRALI kuruluma düşer (doğruluk aynı, süre uzun). Dönüş Map<test, Set<mutlak bağımlılık>>. `isciCalistir(i, n)` ve `siraliKur()` enjekte edilir.
 */
async function grafikKur({ n, testler, isciCalistir, siraliKur }) {
  if (n > 1) {
    try {
      const parcalar = await Promise.all(Array.from({ length: n }, (_, i) => isciCalistir(i, n)));
      return grafikBirlestir(parcalar, testler);
    } catch {
      // paralel kurulum başarısız: sıralıya düş
    }
  }
  return siraliKur();
}

/** Bu betiği işçi kipinde (`--ice-isci --kok <dizin> --parca i/n`) ayrı süreçte koşturur; çıktının son satırı `{"ice":[[test,[bağımlılık...]],...]}` JSON'udur. */
function isciSureciCalistir(kok, i, n) {
  return new Promise((coz, reddet) => {
    childProcess.execFile(
      process.execPath,
      [__filename, '--ice-isci', '--kok', kok, '--parca', `${i}/${n}`],
      { maxBuffer: 256 * 1024 * 1024, timeout: ISCI_ZAMAN_ASIMI_MS, windowsHide: true, env: process.env },
      (hata, cikti) => {
        if (hata) {
          reddet(hata);
          return;
        }
        try {
          const satirlar = String(cikti).split('\n').filter((s) => s.trim() !== '');
          const sonuc = JSON.parse(satirlar[satirlar.length - 1]);
          if (!sonuc || !Array.isArray(sonuc.ice)) throw new Error('işçi çıktısı geçersiz');
          coz(sonuc.ice);
        } catch (e) {
          reddet(e);
        }
      },
    );
  });
}

/** İşçi gövdesi: kendi vitest oturumunda, SIRALI test listesinin i. parçasının bağımlılıklarını hesaplar. Dönüş `[[test, [mutlak bağımlılık...]], ...]`. */
async function iceIsci(kok, i, n) {
  const vitestNode = nodeModule.createRequire(path.join(kok, 'package.json')).resolve('vitest/node');
  const { createVitest } = await import(pathToFileURL(vitestNode).href);
  const vitest = await createVitest('test', { watch: false, reporters: [], root: kok }, {});
  try {
    const spec = await vitest.specifications.globTestSpecifications();
    const sirali = spec.map((s) => [posix(path.relative(kok, s.moduleId)), s]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const benim = parcala(sirali, n)[i] || [];
    return await Promise.all(benim.map(async ([ad, s]) => [ad, [...(await vitest.specifications.getTestDependencies(s))]]));
  } finally {
    await vitest.close();
  }
}

/** İşçi kipi girişi: `--kok` ve `--parca i/n` doğrulanır, sonuç tek satır JSON olarak yazılır; hata çıkış 1 (üst süreç sıralıya düşer). */
async function iceIsciMain(argv) {
  const al = (ad) => {
    const sira = argv.indexOf(ad);
    return sira === -1 ? undefined : argv[sira + 1];
  };
  const kok = al('--kok');
  const parca = /^(\d+)\/(\d+)$/.exec(String(al('--parca')));
  if (!kok || !parca || Number(parca[2]) < 1 || Number(parca[1]) >= Number(parca[2])) throw new Error('işçi kipi: --kok <dizin> --parca i/n gerekli');
  // Ortam (VENTHUB_DUNYA_DURUMU dahil) üst süreçten AYNEN miras kalır: işçi ile üst süreç aynı test evrenini görmeli (aksi halde birleştirme "eksik test" der ve sıralıya düşer).
  const ice = await iceIsci(path.resolve(kok), Number(parca[1]), Number(parca[2]));
  process.stdout.write(`${JSON.stringify({ ice })}\n`);
}

/**
 * vitest programatik oturumu: yapılandırma `vitest.config.ts` (ortam `VENTHUB_DUNYA_DURUMU` dikkate alınır). Dönüş:
 *   testler          vitest'in listelediği test dosyaları (köke göreli POSIX)
 *   ilgili(dosyalar) verilen dosyaları (doğrudan ya da dolaylı) içe aktaran testler; grafik ilk çağrıda kurulur ve önbelleğe alınır
 *   kapat()
 * `getTestDependencies` vitest'in iç API'sidir; yoksa `getRelevantTestSpecifications` ile (çağrı başına grafik) devam edilir,
 * ikisi de yoksa fırlatır (çağıran `tam` der).
 */
async function vitestOturumuAc(kok) {
  // vitest, BU BETİĞİN değil `kok`ün node_modules'ından çözülür (betik tabandan RUNNER_TEMP'e çıkarılıp koşturulabilir).
  const vitestNode = nodeModule.createRequire(path.join(kok, 'package.json')).resolve('vitest/node');
  const { createVitest } = await import(pathToFileURL(vitestNode).href);
  const vitest = await createVitest('test', { watch: false, reporters: [], root: kok }, {});
  const spec = await vitest.specifications.globTestSpecifications();
  const goreli = (s) => posix(path.relative(kok, s.moduleId));
  const testler = spec.map(goreli).sort();
  const mutlak = (yol) => posix(path.resolve(kok, yol));
  let bagimliliklar = null;
  // Grafik kurulumu tek süreçte ~40-57 sn (ölçüldü): işçi süreçlerine bölünür, hata/tutarsızlıkta sıralıya düşer (aynı sonuç).
  const grafigiKur = () =>
    grafikKur({
      n: isciSayisi(),
      testler,
      isciCalistir: (i, toplam) => isciSureciCalistir(kok, i, toplam),
      siraliKur: async () => new Map(await Promise.all(spec.map(async (s) => [goreli(s), await vitest.specifications.getTestDependencies(s)]))),
    });
  const ilgili = async (dosyalar) => {
    const kume = new Set(dosyalar.map(mutlak));
    if (typeof vitest.specifications.getTestDependencies === 'function') {
      if (!bagimliliklar) bagimliliklar = await grafigiKur();
      const bulunan = [];
      for (const [test, deps] of bagimliliklar) {
        for (const d of kume) {
          if (deps.has(d) || deps.has(d.split('/').join(path.sep))) {
            bulunan.push(test);
            break;
          }
        }
      }
      return bulunan.sort();
    }
    vitest.config.related = [...kume];
    const ilgiliSpec = await vitest.specifications.getRelevantTestSpecifications();
    return ilgiliSpec.map(goreli).sort();
  };
  return { testler, ilgili, kapat: () => vitest.close() };
}

// ---------------------------------------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------------------------------------

function gercekGit(args) {
  return childProcess.execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: GIT_CIKTI_AZAMI,
    timeout: GIT_ZAMAN_ASIMI_MS,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

/** `git diff -z` çıktısını yollara böler. Boş çıktı = değişiklik yok. NUL ile BİTMİYORSA kesilmiş demektir: FIRLATIR. */
function yollariAyir(ham) {
  if (typeof ham !== 'string') throw new Error('git çıktısı metin değil');
  if (ham === '') return [];
  if (!ham.endsWith('\0')) throw new Error('git çıktısı NUL ile bitmiyor (kesilmiş ya da -z yok)');
  return ham.slice(0, -1).split('\0');
}

/** Değişen yol dosyası: JSON dizisi, NUL ayraçlı ya da satır ayraçlı. */
function yolDosyasiniOku(dosya) {
  const metin = fs.readFileSync(dosya, 'utf8');
  if (metin.trimStart().startsWith('[')) return JSON.parse(metin);
  const ayrac = metin.includes('\0') ? '\0' : '\n';
  return metin.split(ayrac).map((s) => s.replace(/\r$/, '')).filter((s) => s !== '');
}

const VARSAYILAN_ARGUMANLAR = Object.freeze({ kok: null, harita: null, cikti: null, degisenDosya: null, testListesi: null, vitestsiz: false, json: false, yerel: false, taban: null, kuru: false });

function argumanlariCoz(argv) {
  const secenek = { ...VARSAYILAN_ARGUMANLAR };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--kok') secenek.kok = argv[++i];
    else if (a === '--harita') secenek.harita = argv[++i];
    else if (a === '--cikti') secenek.cikti = argv[++i];
    else if (a === '--degisen-dosya') secenek.degisenDosya = argv[++i];
    else if (a === '--test-listesi') secenek.testListesi = argv[++i];
    else if (a === '--vitestsiz') secenek.vitestsiz = true;
    else if (a === '--json') secenek.json = true;
    else if (a === '--yerel') secenek.yerel = true;
    else if (a === '--taban') secenek.taban = argv[++i];
    else if (a === '--kuru') secenek.kuru = true;
    else throw new Error(`bilinmeyen argüman: ${String(a).slice(0, 60)}`);
  }
  return secenek;
}

// ---------------------------------------------------------------------------------------------------------------------------
// YEREL kullanım (`pnpm test:ilgili`): değişen dosyalar master'a göre, seçilen testler koşar, TAM'a düşerse sebep yazılır
// ---------------------------------------------------------------------------------------------------------------------------

/** Yerel taban: `HEAD` ile `--taban` (varsayılan origin/master, yoksa master) arasındaki ORTAK ATA. Hiçbiri yoksa FIRLATIR. */
function tabanBul(gitCalistir, kok, istenen) {
  const adaylar = istenen ? [istenen] : ['origin/master', 'master'];
  for (const ref of adaylar) {
    try {
      const sha = String(gitCalistir(['-C', kok, 'merge-base', 'HEAD', ref])).trim();
      if (/^[0-9a-f]{7,40}$/.test(sha)) return sha;
    } catch {
      /* bu ref yok: sonrakini dene */
    }
  }
  throw new Error(`taban bulunamadı (${adaylar.join(', ')}): git fetch origin master`);
}

/**
 * Yerel değişenler: tabana göre çalışma ağacı farkı (kayıtlı + kaydedilmemiş izlenen dosyalar, silinenler dahil) ∪ izlenmeyen yeni dosyalar (`.gitignore` hariç).
 * ARC-143 (15 Ekim): `kokler` (haritanın bilinen kök adları) verilirse, kökü haritaca BİLİNMEYEN izlenmeyen dosyalar (ör. bir PowerShell
 * oturumunun cwd'ye yazdığı `Microsoft/Windows/PowerShell/ModuleAnalysisCache`) değişen sayılmaz ve `yoksayilan` listesine girer: eskiden
 * bunlar "sınıflanamayan yol" diye seçimi TAM'a düşürüyor ve yerelde HİÇ test koşmuyordu. Gerçek değişiklik yolu KAPANMAZ: `git add`
 * edilen ya da izlenen dosya hâlâ değişendir ve bilinmeyen kökteyse TAM kalır (CI kolu ayrı: `--degisen-dosya`/git diff, buradan geçmez).
 */
function yerelDegisenlerAyrintili(gitCalistir, kok, taban, kokler = null) {
  const izlenen = yollariAyir(gitCalistir(['-C', kok, 'diff', '--name-only', '-z', '--no-renames', taban]));
  const yeni = yollariAyir(gitCalistir(['-C', kok, 'ls-files', '--others', '--exclude-standard', '-z']));
  const bilinen = kokler instanceof Set ? yeni.filter((y) => kokler.has(String(y).replace(/\\/g, '/').split('/')[0])) : yeni;
  return { degisen: [...new Set([...izlenen, ...bilinen])].sort(), yoksayilan: yeni.filter((y) => !bilinen.includes(y)) };
}

function yerelDegisenler(gitCalistir, kok, taban, kokler = null) {
  return yerelDegisenlerAyrintili(gitCalistir, kok, taban, kokler).degisen;
}

// ARC-455 (OPS 25 Aralık): her yerel koşu JSON raporu depo DIŞI sabit bir yere yazar ve konsola sınıflama özeti basar; böylece kırmızıların
// ortam/zaman aşımı mı gerçek mi olduğu sonradan çıktı aramadan okunur. Vana: VENTHUB_TEST_RAPOR=0. Rapor yazılamazsa koşu etkilenmez (fail-open).
// shortcut: sınıflama yalnız hata metnindeki zaman aşımı/bellek/çıkış kalıplarına bakar (sezgisel); belirsiz = gerçek sayılır, özet "kesin değil" der.
const ORTAM_KALIBI = /timed out|ETIMEDOUT|ENOMEM|out of memory|heap out of memory|EMFILE|ENOSPC|EBUSY|spawnSync .* ETIMEDOUT|worker .* (?:exited|terminated)|Channel closed/i;

/** Depo dışı sabit rapor yolu (LOCALAPPDATA ya da tmp); ortam değişkeni VENTHUB_TEST_RAPOR_YOLU ile değişir. */
function raporYolu(ortam = process.env) {
  if (ortam.VENTHUB_TEST_RAPOR_YOLU) return ortam.VENTHUB_TEST_RAPOR_YOLU;
  return path.join(ortam.LOCALAPPDATA || os.tmpdir(), 'venthub-test-ilgili', 'son-kosum.json');
}

/** SAF: vitest JSON metninden dosya başına kırmızı özeti. Dönüş: { kirmizi:[{dosya,sure,hata,sinif}], ortam, gercek } ya da null (okunamadı). */
function kosuOzeti(jsonMetin, kok = '') {
  let j;
  try {
    j = JSON.parse(jsonMetin);
  } catch {
    return null;
  }
  if (!j || !Array.isArray(j.testResults)) return null;
  const kirmizi = [];
  for (const d of j.testResults) {
    if (!d || d.status !== 'failed') continue;
    const ilk = (Array.isArray(d.assertionResults) ? d.assertionResults : []).find((a) => a && a.status === 'failed');
    const hata = String((ilk && Array.isArray(ilk.failureMessages) && ilk.failureMessages[0]) || d.message || 'hata metni yok').split('\n')[0].replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200);
    const ad = posix(path.isAbsolute(String(d.name)) && kok ? path.relative(kok, d.name) : String(d.name));
    kirmizi.push({ dosya: ad, sure: Math.round(Number(d.endTime) - Number(d.startTime)) || 0, hata, sinif: ORTAM_KALIBI.test(hata) ? 'ortam' : 'gercek' });
  }
  return { kirmizi, ortam: kirmizi.filter((k) => k.sinif === 'ortam').length, gercek: kirmizi.filter((k) => k.sinif === 'gercek').length };
}

/** Raporu okur, sınıflama özetini yazar ve `bosBellekMB` ile birlikte aynı dosyaya özet ekler. Hata yutulur (fail-open). */
function raporuBitir(yol, kok, bosBellekMB, yaz) {
  try {
    const ozet = kosuOzeti(fs.readFileSync(yol, 'utf8'), kok);
    if (!ozet) return;
    fs.writeFileSync(yol.replace(/\.json$/, '') + '-ozet.json', JSON.stringify({ zaman: new Date().toISOString(), bosBellekMB, ...ozet }, null, 1));
    if (ozet.kirmizi.length === 0) return;
    yaz(`${ozet.kirmizi.length} dosya kırmızı: ortam/zaman aşımı ${ozet.ortam}, gerçek ${ozet.gercek} (sezgisel; koşu başında boş bellek ${bosBellekMB} MB). Ayrıntı: ${yol.replace(/\.json$/, '')}-ozet.json\n`);
    for (const k of ozet.kirmizi.slice(0, 40)) yaz(`  [${k.sinif}] ${k.dosya} (${k.sure} ms): ${k.hata}\n`);
  } catch {
    /* rapor okunamadı: koşu sonucu değişmez */
  }
}

/** Seçilen test dosyalarını vitest ile koşar (yerel tam paket DEĞİL). Dönüş: vitest çıkış kodu. */
function vitestiKos(kok, dosyalar, ortam = process.env, yaz = (m) => process.stdout.write(m)) {
  const vitestBin = path.join(kok, 'node_modules', 'vitest', 'vitest.mjs');
  const rapor = ortam.VENTHUB_TEST_RAPOR === '0' ? null : raporYolu(ortam);
  const bos = Math.round(os.freemem() / 1048576);
  if (rapor) {
    try {
      fs.mkdirSync(path.dirname(rapor), { recursive: true });
    } catch {
      /* rapor dizini açılamadı: koşu raporsuz sürer */
    }
  }
  // Bayat rapor önlemi (denetçi B1): önceki koşunun dosyası silinir; vitest bu koşuda yazamazsa özet eski kırmızıyı basmaz.
  if (rapor) {
    try {
      fs.rmSync(rapor, { force: true });
    } catch {
      /* silinemedi: eski rapor okunabilir, özet yine de yalnız bu koşuda üretilmiş sayılmaz diye rapor yolu koşu başına değişebilir */
    }
  }
  const raporArg = rapor ? ['--reporter=default', '--reporter=json', `--outputFile.json=${rapor}`] : [];
  const sonuc = childProcess.spawnSync(process.execPath, [vitestBin, 'run', '--passWithNoTests', ...raporArg, ...dosyalar], {
    cwd: kok,
    stdio: 'inherit',
    env: { ...process.env, VENTHUB_DUNYA_DURUMU: process.env.VENTHUB_DUNYA_DURUMU || 'dislan' },
    windowsHide: true,
  });
  if (rapor) raporuBitir(rapor, kok, bos, yaz);
  return typeof sonuc.status === 'number' ? sonuc.status : 1;
}

/**
 * ARC-423: `apps/**` yeni sitedir, kök vitest onu dışlar ve harita o kökü bilmez; bu yüzden apps/site değişikliği yerelde "TAM" deyip HİÇ test koşturmuyordu
 * ve kaynak bekçisi iki kez CI'da kırmızı çıktı (#3057, #3123). Aşağıdaki desenlerden biri değişirse ilgili apps/site testi (kendi dizininden) ayrıca koşar.
 * shortcut: yalnız yerel kol ve elle listelenen testler; apps/site için tam harita, apps/site seçimi büyürse.
 */
const SITE_EK_TESTLER = Object.freeze([
  Object.freeze({
    test: 'lib/katalog/sayfa/kaynak-bekcisi.test.ts',
    desenler: Object.freeze([/^apps\/site\/lib\/katalog\/sayfa\//, /^apps\/site\/app\/\[lang\]\/\(vitrin\)\//]),
  }),
]);

/** SAF: değişen yollara (apps/site köküne göre göreli) koşması gereken apps/site testleri. */
function siteEkTestleri(degisen) {
  const yollar = (degisen || []).map((d) => String(d).replace(/\\/g, '/'));
  return SITE_EK_TESTLER.filter((k) => yollar.some((y) => k.desenler.some((d) => d.test(y)))).map((k) => k.test);
}

/** apps/site testlerini kendi dizininden koşar (kök vitest apps/** dışlar). Önce apps/site'ın vitest'i, yoksa kökünki. Dönüş: çıkış kodu. */
function siteVitestiKos(kok, dosyalar) {
  const site = path.join(kok, 'apps', 'site');
  const ikili = [path.join(site, 'node_modules', 'vitest', 'vitest.mjs'), path.join(kok, 'node_modules', 'vitest', 'vitest.mjs')].find((p) => fs.existsSync(p));
  if (!ikili) return 1;
  const sonuc = childProcess.spawnSync(process.execPath, [ikili, 'run', '--passWithNoTests', ...dosyalar], { cwd: site, stdio: 'inherit', windowsHide: true });
  return typeof sonuc.status === 'number' ? sonuc.status : 1;
}

/**
 * ARC-449 (OPS onayı 25 Aralık, Satış haftalık önerisi): yerel koşu değişen dosyalarda ESLint'i de çalıştırır (bu hafta üç kez lint yalnız CI'da çıktı).
 * SAF: değişen yollardan lint edilecek mevcut kod dosyaları (silinmiş dosya yok). ESLint yapılandırması yoksayılanları (scripts/, apps/, tests/...)
 * `--no-warn-ignored` ile sessizce atlar. Tavanı aşarsa liste kesilmez, lint atlanır (`kes: true`): yüzlerce dosyada yerel lint dakikalar sürer, CI koşar.
 * shortcut: yalnız yerel kol; CI zaten tüm depoyu lint eder.
 */
const LINT_UZANTI = /\.(?:[cm]?[jt]sx?)$/;
const LINT_TAVAN = 60;
// Kök eslint.config.cjs bu kökleri yoksayar: "ESLint koştu" izlenimi vermemek için süzülür ve sayılır.
const LINT_YOKSAYILAN = /^(?:apps|scripts|tests|supabase)\//;
// ARC-450: apps/site kendi yapılandırmasıyla lint edilir (CI: .github/workflows/yeni-site.yml `eslint --config apps/site/eslint.config.mjs --max-warnings 0`).
const SITE_LINT = /^apps\/site\/(?!(?:.*\/)?(?:node_modules|\.next)\/)/;
const SITE_LINT_AYAR = Object.freeze(['--config', 'apps/site/eslint.config.mjs', '--max-warnings', '0']);
function lintDosyalari(degisen, varMi) {
  const mevcut = [...new Set((degisen || []).map((d) => String(d).replace(/\\/g, '/')))].filter((y) => LINT_UZANTI.test(y) && !y.startsWith('-') && varMi(y));
  const site = mevcut.filter((y) => SITE_LINT.test(y));
  const tum = mevcut.filter((y) => !LINT_YOKSAYILAN.test(y));
  const yoksayilan = mevcut.length - tum.length - site.length;
  const sayi = tum.length + site.length;
  return sayi > LINT_TAVAN ? { dosyalar: [], site: [], kes: true, sayi, yoksayilan } : { dosyalar: tum, site, kes: false, sayi, yoksayilan };
}

/** ESLint'i yalnız verilen dosyalarda koşar. Bulunamazsa 0 döner ve ölçülemediğini yazar (kırmızı değil: kapı yerelde bilgi amaçlıdır). Dönüş: çıkış kodu. */
function eslintiKos(kok, dosyalar, yaz, ayar = []) {
  const ikili = path.join(kok, 'node_modules', 'eslint', 'bin', 'eslint.js');
  if (!fs.existsSync(ikili)) {
    yaz('ESLint ÖLÇÜLEMEDİ: node_modules/eslint yok (pnpm install çalışmamış); lint CI\'da koşar.\n');
    return 0;
  }
  const sonuc = childProcess.spawnSync(process.execPath, [ikili, ...ayar, '--no-warn-ignored', ...dosyalar], { cwd: kok, stdio: 'inherit', windowsHide: true });
  return typeof sonuc.status === 'number' ? sonuc.status : 1;
}

/** `--yerel` çıktısı ve koşusu. TAM ise HİÇBİR test koşmaz (yerelde tam paket yok; CI koşar) ve sebebi yazar. Dönüş: çıkış kodu. */
function yerelBitir(sonuc, toplam, arg, vitestKos, kok, yaz) {
  if (sonuc.tam) {
    yaz(`TAM: ${sonuc.neden[0]}\n  Yerelde tam paket koşturulmaz (CI koşar); gerekirse elle: pnpm test -- --run\n`);
    return 0;
  }
  yaz(`Seçilen ${sonuc.secilen.length}/${toplam} test dosyası (${sonuc.neden.slice(1, 4).join('; ')})\n`);
  if (sonuc.secilen.length === 0) {
    yaz('Koşacak test yok.\n');
    return 0;
  }
  if (arg.kuru) {
    for (const t of sonuc.secilen) yaz(`  ${t}\n`);
    return 0;
  }
  return vitestKos(kok, sonuc.secilen);
}

/** Bir uygulamanın `vitest`i için komut (uygulamanın KENDİ vitest'i, cwd = uygulama dizini). `dosyalar` boş/null = uygulamanın tüm testleri. SAF değil: vitest konumunu çözer. */
function uygulamaKomutu(kok, uygulama, dosyalar) {
  const cwd = path.join(kok, uygulama.dizin);
  let paketYolu;
  try {
    paketYolu = nodeModule.createRequire(path.join(cwd, 'package.json')).resolve('vitest/package.json');
  } catch {
    paketYolu = path.join(kok, 'node_modules', 'vitest', 'package.json');
  }
  const liste = Array.isArray(dosyalar) ? dosyalar : [];
  return { komut: process.execPath, cwd, argumanlar: [path.join(path.dirname(paketYolu), 'vitest.mjs'), 'run', '--passWithNoTests', ...liste] };
}

/** Uygulama testlerini uygulamanın KENDİ vitest'inde koşar (CI'daki `pnpm --filter <paket> exec vitest run` ile aynı vitest ve cwd). Dönüş: vitest çıkış kodu. */
function uygulamaVitestiKos(kok, uygulama, dosyalar) {
  const k = uygulamaKomutu(kok, uygulama, dosyalar);
  const sonuc = childProcess.spawnSync(k.komut, k.argumanlar, { cwd: k.cwd, stdio: 'inherit', env: { ...process.env }, windowsHide: true });
  return typeof sonuc.status === 'number' ? sonuc.status : 1;
}

/** Bir uygulamanın `--yerel` çıktısı ve koşusu. TAM = uygulamanın TÜM testleri koşar (yerelde kabul edilir; sebep yazılır). Dönüş: çıkış kodu. */
function uygulamaBitir(u, arg, uygulamaKos, kok, yaz) {
  const s = u.sonuc;
  yaz(`== Uygulama: ${u.paket} (${u.dizin}) ==\n`);
  if (s.tam) {
    yaz(`TAM UYGULAMA: ${s.neden[0]}\n  ${u.dizin} uygulamasının TÜM testleri koşar (${u.toplam} test dosyası; yerelde kabul edilir, güvenli taraf).\n`);
    return arg.kuru ? 0 : uygulamaKos(kok, u, null);
  }
  yaz(`Seçilen ${s.secilen.length}/${u.toplam} test dosyası (${s.neden.slice(0, 3).join('; ')})\n`);
  if (s.secilen.length === 0) {
    yaz('Koşacak test yok.\n');
    return 0;
  }
  if (arg.kuru) {
    for (const t of s.secilen) yaz(`  ${u.dizin}/${t}\n`);
    return 0;
  }
  return uygulamaKos(kok, u, s.secilen);
}

/**
 * Uygulama değişikliği olan `--yerel` koşusu: iki bölüm AYRI görünür (kök, sonra her uygulama); çıkış kodu ikisinin EN KÖTÜSÜdür (biri kırmızıysa diğeri
 * yeşil olsa da kırmızı). `sonuc` null = kökte değişiklik yok, kök seçimi atlandı (TAM yazılmaz).
 */
function yerelUygulamaliBitir(sonuc, toplam, uygulamalar, arg, kosucular, kok, yaz) {
  yaz('== Kök testleri ==\n');
  let kod = 0;
  if (sonuc) kod = yerelBitir(sonuc, toplam, arg, kosucular.vitestKos, kok, yaz);
  else yaz('Kökte değişiklik yok: kök test seçimi atlandı.\n');
  for (const u of uygulamalar) kod = Math.max(kod, uygulamaBitir(u, arg, kosucular.uygulamaKos, kok, yaz));
  return kod;
}

/** Çıktıya girecek tek satırlık metin (iş akışı komutu enjeksiyonuna karşı: kontrol karakteri → boşluk, `%` silinir, `::` tek olur). */
function satirTemizle(metin) {
  const kisa = metin.length > NEDEN_AZAMI ? `${metin.slice(0, NEDEN_AZAMI)}…` : metin;
  let temiz = '';
  for (let i = 0; i < kisa.length; i++) temiz += kontrolKodu(kisa.charCodeAt(i)) ? ' ' : kisa.charAt(i);
  return temiz.split('%').join('').replace(/:{2,}/g, ':');
}

function testListesiniOku(dosya, kok) {
  const ham = JSON.parse(fs.readFileSync(dosya, 'utf8'));
  const dizi = Array.isArray(ham) ? ham : ham.testler || ham.files || [];
  return dizi
    .map((x) => (typeof x === 'string' ? x : x && (x.file || x.dosya)))
    .filter((x) => typeof x === 'string')
    .map((x) => (path.isAbsolute(x) ? posix(path.relative(kok, x)) : x.split('\\').join('/')))
    .sort();
}

/** Sınıflayıcı (degisiklik-sinifi.cjs): önce betiğin yanında, yoksa `kok`te; ikisi de yoksa null (kendi küresel listemiz üst kümedir). */
function siniflayiciYukle(kok) {
  for (const yol of [path.join(__dirname, 'degisiklik-sinifi.cjs'), path.join(kok, 'scripts', 'ci', 'degisiklik-sinifi.cjs')]) {
    try {
      return require(yol);
    } catch {
      /* bu konumda yok ya da yüklenemedi: sonrakini dene */
    }
  }
  return null;
}

const ILGILI_GEREKLI = 'vitest-related-gerekli';

/** `sec`e "içe aktarma grafiği gerekirse söyle" diye verilir: gerekmiyorsa hiç çağrılmaz, gerekiyorsa bu hata `sec`in `tam` nedenine girer. */
function ilgiliGerekliSinyali() {
  throw new Error(ILGILI_GEREKLI);
}

/** `sec` sonucu "grafik gerekli" sinyali yüzünden mi `tam` oldu (gerçek bir tam nedeni değil)? */
function ilgiliGerekliMi(sonuc) {
  return sonuc.tam === true && sonuc.neden.some((n) => n.includes(ILGILI_GEREKLI));
}

/**
 * ARC-467: kök vitest'in `exclude`unda SABİT olan yollar (vitest.config.ts: `apps/**` kendi Vitest'i ve yeni-site.yml'de koşar, `tests/smoke/**` ayrı yapılandırma,
 * `tests/e2e/empirical_*` canlı DB). Bunlar vitest'siz listeye girince harita onları ölçemediği için "her zaman koşan" sayılıyor (apps/site tek başına 800+ dosya)
 * ve seçim oranı büyüyen apps/site yüzünden %50'yi aşıyordu (#4165: 1024/2029). Kök paket koşusunda zaten hiç koşmazlar; listeden çıkarmak seçimi gevşetmez.
 */
const KOK_VITEST_DISI = /^(?:apps\/|tests\/smoke\/|tests\/e2e\/empirical_[^/]*\.test\.[cm]?[jt]sx?$)/;

/** `git ls-files` ile test dosyaları (vitest'siz kip): vitest listesinin ÜST KÜMESİ (dışlanan testler de olabilir; dağıtıcı kendi listesiyle kesiştirir). */
function gitTestListesi(gitCalistir, kok) {
  const ham = gitCalistir(['-C', kok, 'ls-files', '-z']);
  return yollariAyir(ham.endsWith('\0') || ham === '' ? ham : `${ham}\0`)
    .filter((y) => TEST_DESENI.test(y) && !KOK_VITEST_DISI.test(y) && fs.existsSync(path.join(kok, y)))
    .sort();
}

/**
 * CLI çekirdeği. Enjeksiyon (testler gerçek git/vitest kullanmasın): `gitCalistir`, `oturumAc(kok)`, `ortam`, `kok`, `yaz`, `vitestKos(kok, dosyalar)`,
 * ALT-303: `uygulamaKos(kok, uygulama, dosyalar|null)` ve `uygulamaAyari(ad)` (yalnız `--yerel`; `oturumAc` uygulama dizinleriyle de çağrılır).
 * `--kok` verilirse enjekte kökü ezer (vitest, dosya okuma ve git çalışma dizini o köke bağlanır).
 * ASLA fırlatmaz: her hata `tam` olarak yazılır. Sonucu da döner.
 */
async function calistir(argv, secenekler = {}) {
  const {
    gitCalistir = gercekGit,
    oturumAc = vitestOturumuAc,
    ortam = process.env,
    kok: kokVarsayilan = kokDizini(),
    yaz = (m) => process.stdout.write(m),
    vitestKos = vitestiKos,
    siteVitestKos = siteVitestiKos,
    uygulamaKos = uygulamaVitestiKos,
    uygulamaAyari = null,
  } = secenekler;
  let sonuc = null;
  let testler = [];
  let oturum = null;
  /** ALT-303: yalnız `--yerel`; `apps/<ad>/` değişiklikleri kökten AYRILIR ve uygulamanın kendi vitest'inde seçilir (CI kolunda hep null). */
  let uygulamaPlani = null;
  const argGuvenli = argumanlarGuvenli(argv);
  let kokKullanilan = kokVarsayilan;
  let yerelDegisen = [];
  try {
    const arg = argumanlariCoz(argv);
    const kok = arg.kok ? path.resolve(arg.kok) : kokVarsayilan;
    kokKullanilan = kok;
    const haritaYolu = path.resolve(kok, arg.harita || 'scripts/ci/test-haritasi.json');
    const siniflayici = siniflayiciYukle(kok);
    // Yerel kipte vitest.config.ts'in PR kapısı kümesini görmesi için (dünya durumu testleri dışarıda); enjekte oturumda ortam kirletilmez.
    if (arg.yerel && oturumAc === vitestOturumuAc && !process.env.VENTHUB_DUNYA_DURUMU) process.env.VENTHUB_DUNYA_DURUMU = 'dislan';
    let degisen;
    if (arg.degisenDosya) degisen = yolDosyasiniOku(arg.degisenDosya);
    else if (arg.yerel) {
      // ARC-143: haritanın bilinen kökleri okunamazsa (null) filtre YOK = eski davranış (güvenli taraf).
      let kokler = null;
      try {
        kokler = new Set(JSON.parse(fs.readFileSync(haritaYolu, 'utf8')).kokler);
        // ALT-303: `apps` haritanın kökü değildir ama uygulama değişikliği (yeni, henüz `git add` edilmemiş test dosyası dahil) GERÇEK değişikliktir: yok sayılmaz.
        kokler.add(UYGULAMA_KOKU);
      } catch {
        kokler = null;
      }
      const a = yerelDegisenlerAyrintili(gitCalistir, kok, tabanBul(gitCalistir, kok, arg.taban), kokler);
      degisen = a.degisen;
      if (a.yoksayilan.length > 0) {
        yaz(
          `Uyarı: izlenmeyen ve haritanın bilmediği kökte ${a.yoksayilan.length} dosya yok sayıldı (${a.yoksayilan.slice(0, 3).join(', ')}${a.yoksayilan.length > 3 ? ' …' : ''}); ` +
            'gerçek değişiklikse `git add` ile izlet, sonra seçime girer.\n',
        );
      }
    } else degisen = yollariAyir(gitCalistir(['-C', kok, ...GIT_ARGUMANLARI]));
    // ARC-423/449: site bekçisi ve ESLint ham değişen listeyle çalışır (uygulama ayrımından ÖNCE).
    if (arg.yerel) yerelDegisen = degisen;
    // ALT-303: `--yerel`de `apps/<ad>/` yolları kök seçimden ayrılır (kök harita `apps`'i bilmez ve kök vitest onu dışlar: eskiden hepsi TAM'a düşüp HİÇ test koşmuyordu).
    const hamDegisenSayisi = Array.isArray(degisen) ? degisen.length : 0;
    if (arg.yerel) {
      uygulamaPlani = uygulamaDegisenleriniAyir(degisen, typeof uygulamaAyari === 'function' ? uygulamaAyari : uygulamaAyariOku(kok));
      for (const uyari of uygulamaPlani.uyarilar) yaz(`${uyari}\n`);
      degisen = uygulamaPlani.geriKalan;
    }
    const uygulamaVar = uygulamaPlani !== null && uygulamaPlani.uygulamalar.size > 0;
    // ARC-423: vitest.config.* olmayan apps/site'ta bile kaynak bekçisi koşar (siteEk): erken çıkış onu öldürürdü; o durumda aşağıdaki TAM + siteEk yoluna düşülür.
    const yalnizSiteEk = arg.yerel && degisen.length === 0 && !uygulamaVar && hamDegisenSayisi > 0 && siteEkTestleri(yerelDegisen).length > 0;
    if (yalnizSiteEk) sonuc = tamSonuc(['apps/site/vitest.config.* yok: yalnız site kaynak bekçisi koşar'], testler);
    if (arg.yerel && degisen.length === 0 && !uygulamaVar && !yalnizSiteEk) {
      if (hamDegisenSayisi > 0) {
        yaz('Koşacak test yok: değişen dosyaların hepsi vitest.config.* olmayan uygulama dizinlerinde (yukarıdaki uyarı).\n');
        return { tam: false, secilen: [], neden: ['uygulama dizinlerinde vitest.config.* yok'], cikisKodu: 0 };
      }
      yaz('Değişiklik yok (tabana göre): koşacak test yok.\n');
      return { tam: false, secilen: [], neden: ['değişiklik yok'], cikisKodu: 0 };
    }
    // Kökte değişiklik yoksa (yalnız uygulama değişti) kök seçimi ATLANIR: TAM yazılmaz, kök vitest açılmaz.
    if (!arg.yerel || degisen.length > 0) {
      const harita = JSON.parse(fs.readFileSync(haritaYolu, 'utf8'));
      if (arg.testListesi) testler = testListesiniOku(arg.testListesi, kok);
      else if (arg.vitestsiz) testler = gitTestListesi(gitCalistir, kok);
      const normaller = degisen.map((d) => yoluNormalle(d).yol).filter((y) => typeof y === 'string');
      const dosyaVarMi = (y) => fs.existsSync(path.join(kok, y));
      const adaylar = ilgiliAdaylari(normaller, dosyaVarMi);
      if (arg.vitestsiz && adaylar.length > 0) {
        sonuc = tamSonuc([`vitest gerekli: içe aktarılabilir dosya değişti (${adaylar[0]}${adaylar.length > 1 ? ` +${adaylar.length - 1}` : ''}); kurulumdan sonra --vitestsiz OLMADAN koşulmalı`], testler);
      } else {
        // vitest oturumu yalnız test LİSTESİ için (~2 sn) gerekirse açılır; içe aktarma grafiği (en pahalı iş, 20-60 sn) yalnız karar GERÇEKTEN ona
        // bağlıysa kurulur: küresel dosya, bilinmeyen kök, silinen kod ve belge-yalnız değişikliklerde `sec` grafiğe hiç bakmadan karar verir.
        if (!arg.vitestsiz && testler.length === 0) {
          oturum = await oturumAc(kok);
          testler = oturum.testler;
        }
        const kaynakOku = (t) => fs.readFileSync(path.join(kok, t), 'utf8');
        const girdi = { degisenDosyalar: degisen, testDosyalari: testler, harita, tazelik: tazelikHesapla(kok, testler), dosyaVarMi, siniflayici, kaynakOku };
        sonuc = sec({ ...girdi, ilgili: ilgiliGerekliSinyali });
        if (ilgiliGerekliMi(sonuc) && adaylar.length > 0) {
          if (!oturum) oturum = await oturumAc(kok);
          const ilgiliSonuc = await oturum.ilgili(adaylar);
          sonuc = sec({ ...girdi, ilgili: () => ilgiliSonuc });
        }
      }
    }
  } catch (e) {
    // ARC-143: YEREL kipte yanlış yazılmış bayrak (ör. --maxWorkers) sessizce "TAM, hiç test koşmadı" olmasın: açık hata, çıkış 2.
    // CI kolu (--yerel yok) eski davranışta kalır: argüman çözülemezse güvenli tarafta TAM.
    if (argv.includes('--yerel') && /^bilinmeyen argüman/.test(hataMetni(e))) {
      yaz(`HATA: ${hataMetni(e)}. Geçerli: --yerel --taban <ref> --kuru --vitestsiz --json (ayrıntı: dosya başlığı). Hiçbir test koşmadı.\n`);
      return { tam: false, secilen: [], neden: [hataMetni(e)], cikisKodu: 2 };
    }
    sonuc = tamSonuc([`seçim hesaplanamadı (${hataMetni(e)}): güvenli tarafta tam`], testler);
  } finally {
    if (oturum) {
      try {
        await oturum.kapat();
      } catch {
        /* kapanış hatası sonucu değiştirmez */
      }
    }
  }
  if (argGuvenli.yerel) {
    // Uygulamaların seçimi kök oturumu KAPANDIKTAN sonra (aynı anda iki vitest oturumu açık kalmaz) ve kök kolu hata verse de koşar.
    const uygulamalar = uygulamaPlani && uygulamaPlani.uygulamalar.size > 0 ? await uygulamaSecimleri(uygulamaPlani, kokKullanilan, oturumAc) : [];
    let cikisKodu;
    let donus;
    if (uygulamalar.length === 0) {
      if (!sonuc) sonuc = tamSonuc(['seçim sonucu üretilemedi: güvenli tarafta tam'], testler);
      cikisKodu = yerelBitir(sonuc, testler.length, argGuvenli, vitestKos, kokKullanilan, yaz);
      donus = sonuc;
    } else {
      cikisKodu = yerelUygulamaliBitir(sonuc, testler.length, uygulamalar, argGuvenli, { vitestKos, uygulamaKos }, kokKullanilan, yaz);
      const ozet = uygulamalar.map((u) => ({ ad: u.ad, paket: u.paket, tam: u.sonuc.tam, secilen: u.sonuc.secilen, neden: u.sonuc.neden }));
      donus = { ...(sonuc || { tam: false, secilen: [], neden: ['kökte değişiklik yok: kök seçimi atlandı'] }), uygulamalar: ozet };
    }
    // ARC-423: TAM'a düşse de apps/site bekçisi koşar (kök vitest apps/** dışlar). ALT-303: site uygulaması zaten seçildiyse (fs okuyan testler hep koşar) tekrar koşmaz.
    const siteEk = uygulamalar.some((u) => u.ad === 'site') ? [] : siteEkTestleri(yerelDegisen);
    if (siteEk.length > 0) {
      if (argGuvenli.kuru) siteEk.forEach((t) => yaz(`  apps/site/${t}\n`));
      else {
        const k = siteVitestKos(kokKullanilan, siteEk);
        if (cikisKodu === 0) cikisKodu = k;
      }
    }
    // ARC-449: değişen dosyalarda ESLint (TAM'a düşse de koşar; vana: VENTHUB_TEST_ILGILI_LINT=0).
    if (process.env.VENTHUB_TEST_ILGILI_LINT !== '0') {
      const lint = lintDosyalari(yerelDegisen, (y) => fs.existsSync(path.join(kokKullanilan, y)));
      if (lint.yoksayilan > 0) yaz(`ESLint: ${lint.yoksayilan} değişen dosya yapılandırmada yoksayılı (apps/ (site dışı), scripts/, tests/, supabase/); lint edilmedi.\n`);
      if (lint.kes) yaz(`ESLint atlandı: ${lint.sayi} değişen kod dosyası (tavan ${LINT_TAVAN}); lint CI'da koşar.\n`);
      else {
        // Kök yapılandırması ve apps/site yapılandırması ayrı koşar (CI'daki gibi); biri kırmızıysa çıkış kodu kırmızı.
        for (const [dosyalar, ayar, ad] of [[lint.dosyalar, [], 'ESLint'], [lint.site, SITE_LINT_AYAR, 'ESLint (apps/site)']]) {
          if (dosyalar.length === 0) continue;
          if (argGuvenli.kuru) dosyalar.forEach((d) => yaz(`  eslint ${d}${ayar.length > 0 ? ' [apps/site yapılandırması]' : ''}\n`));
          else {
            yaz(`${ad}: ${dosyalar.length} değişen kod dosyası\n`);
            const l = eslintiKos(kokKullanilan, dosyalar, yaz, ayar);
            if (cikisKodu === 0) cikisKodu = l;
          }
        }
      }
    }
    return { ...donus, cikisKodu };
  }
  yazCikti(sonuc, argGuvenli, ortam, yaz, testler.length);
  return sonuc;
}

function argumanlarGuvenli(argv) {
  try {
    return argumanlariCoz(argv);
  } catch {
    return { ...VARSAYILAN_ARGUMANLAR };
  }
}

/**
 * Sonucu yazar: `--cikti` dosyası (satır başına bir test yolu; `tam` ise TÜM testler), stdout JSON özeti + `::notice::`, `$GITHUB_OUTPUT`
 * (`tam=`, `secilen-sayisi=`, `toplam=`, `neden=`: dört satır, `neden` tek satır ve temizlenmiş). `tam` ve seçilebilecek test listesi
 * YOKSA (git/harita hatası) dosya YAZILMAZ ve eskisi silinir: boş bir dosya "hiçbir şey koşma" diye okunmasın; tüketici `tam=true` görüp
 * tam koşar. FIRLATMAZ.
 */
function yazCikti(sonuc, arg, ortam, yaz, toplam) {
  const nedenTek = satirTemizle(sonuc.neden.join('; '));
  try {
    if (arg.cikti) {
      if (sonuc.tam && sonuc.secilen.length === 0) fs.rmSync(arg.cikti, { force: true });
      else fs.writeFileSync(arg.cikti, `${sonuc.secilen.join('\n')}${sonuc.secilen.length > 0 ? '\n' : ''}`, 'utf8');
    }
  } catch (e) {
    yaz(`::warning::seçim dosyası yazılamadı (${satirTemizle(hataMetni(e))}): tüketici tam koşu varsaymalı\n`);
  }
  const ozet = { tam: sonuc.tam, secilenSayisi: sonuc.secilen.length, toplam, neden: sonuc.neden };
  yaz(`${JSON.stringify(arg.json ? { ...ozet, secilen: sonuc.secilen } : ozet)}\n`);
  yaz(`::notice::test seçimi: ${sonuc.tam ? 'TAM' : `${sonuc.secilen.length}/${toplam} test dosyası`} — ${nedenTek}\n`);
  const dosya = ortam && typeof ortam.GITHUB_OUTPUT === 'string' && ortam.GITHUB_OUTPUT !== '' ? ortam.GITHUB_OUTPUT : null;
  if (dosya) {
    try {
      fs.appendFileSync(dosya, `tam=${sonuc.tam}\nsecilen-sayisi=${sonuc.secilen.length}\ntoplam=${toplam}\nneden=${nedenTek}\n`, 'utf8');
    } catch (e) {
      yaz(`::warning::GITHUB_OUTPUT yazılamadı (${satirTemizle(hataMetni(e))}): sonraki adımlar tam koşu varsaymalı\n`);
    }
  }
}

if (require.main === module && process.argv.includes('--ice-isci')) {
  // İŞÇİ kipi (içe aktarma grafiğinin bir parçası): hata çıkış 1 verir, üst süreç sıralı kuruluma düşer. CI çıktı sözleşmesi (çıkış 0) bu kipte geçerli DEĞİLDİR.
  iceIsciMain(process.argv.slice(2)).then(
    () => process.exit(0),
    (e) => {
      process.stderr.write(`[test-sec isci] HATA: ${hataMetni(e)}\n`);
      process.exit(1);
    },
  );
} else if (require.main === module) {
  // CI kipinde çıkış kodu DAİMA 0'dır (hata = tam çıktısı); `--yerel` kipinde seçilen testleri koşturan vitest'in çıkış kodu geçer.
  calistir(process.argv.slice(2)).then(
    (sonuc) => process.exit(sonuc && typeof sonuc.cikisKodu === 'number' ? sonuc.cikisKodu : 0),
    (e) => {
      process.stdout.write(`tam=true\n::notice::test seçimi: TAM — beklenmeyen hata (${satirTemizle(hataMetni(e))})\n`);
      process.exit(0);
    },
  );
}

module.exports = {
  ARAC_DOSYALARI,
  DOSYA_SINIRI,
  FS_OKUMA_DESENI,
  HARITA_SURUMU,
  ICE_AKTARILABILIR,
  KOK_VITEST_DISI,
  KURESEL_GIRDILER,
  SINIFLAYICIDAN_ALINMAYAN,
  TEST_DESENI,
  UYGULAMA_KURESEL_GIRDILERI,
  aracOzeti,
  calistir,
  dosyaOzeti,
  fsOkumaVarMi,
  globEslesir,
  grafikBirlestir,
  grafikKur,
  haritaEslesmeleri,
  haritaSorunu,
  icerikOzeti,
  ilgiliAdaylari,
  indeksKur,
  isciSayisi,
  kureselGirdiNedeni,
  parcala,
  sabitOnek,
  sahteHedefi,
  sahteleyenTestler,
  sahtelenenBelirtecler,
  satirTemizle,
  SITE_EK_TESTLER,
  sec,
  siteEkTestleri,
  lintDosyalari,
  LINT_TAVAN,
  SITE_LINT_AYAR,
  suslerleAc,
  tabanBul,
  tazelikHesapla,
  uygulamaAyariOku,
  uygulamaDegisenleriniAyir,
  uygulamaKomutu,
  uygulamaSec,
  vitestOturumuAc,
  kosuOzeti,
  raporuBitir,
  raporYolu,
  yerelDegisenler,
  yerelDegisenlerAyrintili,
  yoluNormalle,
  yollariAyir,
};
