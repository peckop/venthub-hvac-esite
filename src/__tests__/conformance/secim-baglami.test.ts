// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'
import { z } from 'zod'

/**
 * INV-SECIM-BAGLAMI-1 — teklif kalemi SEÇİM BAĞLAMI migration'ının statik bekçisi (STS-3 PR-1).
 *
 * ⭐NİÇİN VAR: müşteri teklif isterken seçim ekranında girdiği bilgiler (debi, basınç ya da "girilmedi", yöntem, kademe, çalışma noktası,
 * hat, hüküm) `venthub_quote_items.selection_context` (jsonb, NULL = kayıt yok) kolonuna yazılacak. Migration iki şey ekler: nullable
 * kolon ve onu koruyan CHECK kısıtı. Bu kapı kararların geri kaçmadığını METİNDEN ölçer; CI'da DB yok, DAVRANIŞ kanıtı gölge DB'dedir.
 *
 * ⭐CHECK'İN NULL TUZAĞI (bu kapının varlık sebebi): CHECK kısıtı ifade NULL dönerse GEÇER. `selection_context -> 'yontem' = 'x'` anahtar
 * eksikken NULL'dır; kalıp bir `and` zincirinde sessizce geçer ve kısıt hiçbir şeyi reddetmez. Bu yüzden (1) bütün gövde
 * `selection_context is null or coalesce((...), false)` ile sarılıdır (NULL ASLA geçmez: `coalesce(...)` boolean döner), (2) eşitlikler
 * `is not distinct from` ile yazılıdır. Sarmalayıcı düşerse `sarmalayici` etiketi kırmızıdır.
 *
 * ⭐KAYIT GEVŞEK, UYGULAMA SIKI: CHECK'in reddettiği her şey Edge doğrulayıcısı ve zod şemasının da reddettiği şeydir (örnek dosyasında
 * `zod:true` ⟹ `db:true`); tersi gerekmez. CHECK Edge'den SIKI olsaydı, Edge'in geçirdiği tanısal bir kayıt kalem yazımını düşürür ve
 * ticari talebi kaybettirirdi (red-team 2.1). Bu yüzden fazla anahtar, hat parça kümesi ve parça sayısı yalnız zod'dadır.
 *
 * ⭐GRANT YOK (bilinçli): `authenticated` bu kolona INSERT/UPDATE grant'ı ALMAZ. Kolon yalnız Edge'den (service_role, tablo düzeyinde ALL)
 * yazılır; oturumlu yazım STS-15'te. Bu migration'a `grant` eklenirse `grant-var` kırmızıdır. (Okuma: `authenticated` tablo düzeyinde
 * SELECT sahibidir, müşteri KENDİ kaleminin kaydını okuyabilir; kolon düzeyinde SELECT daraltması Recep kararına bağlı ayrı iştir.)
 *
 * ⭐YÖNTEM: `denetle(sql)` migration metnini (yorumlar DİZGELERİ tanıyarak sıyrılır, CRLF güvenli) etiketlerle denetler; boş dizi = temiz.
 * Her dedektör fikstürle de sınanır ("sabotaj"): yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi. Fikstür `boz()` ile uygulanır ve
 * değişikliğin GERÇEKTEN uygulandığını doğrular (CRLF'de çok satırlı kalıp sessizce eşleşmeyebilir).
 *
 * ⭐ÖRNEK BAĞI: apps/site/lib/teklif/secim-baglami.ornekler.json üç doğrulayıcının ORTAK örnek kümesidir. Burada: (a) örneklerin anahtarları
 * CHECK'in baktığı anahtarlarla birebir, (b) `db:false` örneklerin `kural` etiketi CHECK içindeki `-- [etiket]` işaretiyle aynı ad, ve
 * her işaretin (boyut DAHİL: 4097 baytlık örnek) bir reddeden örneği var (kapsama iki yönlü), (c) yöntem ve hüküm değerleri CHECK listeleriyle ortaklaşır.
 * ÖLÇÜLDÜ (bu test ölçmez; 14 Aralık 2026 elle): migration dosyası geçici bir YEREL Postgres 17.4 kümesinde uygulandı (iki kez: idempotent; kısıt
 * validated) ve 63 örneğin hepsi kısıt tanımına karşı koşuldu, `db` beklentisiyle 63/63 eşleşti; kademe için U+0001-U+02FF her kod noktası ayrı ayrı
 * (767/767) ve boyut sınırı (4096 geçer, 4097 reddedilir; zod'un en kötü kaydı 2746 bayt) gerçek kısıtta ölçüldü. ÖLÇÜLMEYEN: Supabase gölgesi (Docker kapalıydı).
 */
const KOK = path.resolve(__dirname, '..', '..', '..')
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')
const ORNEK_YOLU = path.join(KOK, 'apps', 'site', 'lib', 'teklif', 'secim-baglami.ornekler.json')

/** STS-3 öncesi en yeni migration (ALT-299 user_addresses indeksi, origin/master 0a4d9eef7; ölçüldü 14 Aralık 2026). Damga bunun ÜSTÜNDE olmak zorunda; sonradan gelenler bu eşiği değiştirmez. */
const ONCEKI_EN_YENI_DAMGA = '20261214092050'
const DOSYA_DESENI = /^(\d{14})_secim_baglami\.sql$/

const KISIT = 'venthub_quote_items_selection_context_check'
const TABLO = 'public.venthub_quote_items'

/** CHECK içindeki `-- [etiket]` işaretleri (dallar). `boyut` dalının reddeden örneği 4097 baytlıktır (jsonb::text); kabul eden sınır örneği tam 4096 baytlıktır. */
const DALLAR = [
  'nesne',
  'boyut',
  'surum',
  'yontem',
  'debi',
  'basinc',
  'kademe',
  'calisma-noktasi',
  'hat',
  'hukum',
  'kaydedildi',
  'egri-tutarlilik',
  'debi-tutarlilik',
  'maks-debi-tutarlilik',
  'girilmedi-tutarlilik',
] as const
/** Reddeden örneği olmayan dal YOK (boyut dahil). Birine örnek yazılamıyorsa buraya adıyla ve gerekçeyle eklenir. */
const ORNEKSIZ_DALLAR: readonly string[] = []

const UST_ANAHTARLAR = ['surum', 'yontem', 'debiM3h', 'basincPa', 'kademe', 'calismaNoktasi', 'hat', 'hukum', 'kaydedildi']
const IC_ANAHTARLAR: Record<string, string[]> = { calismaNoktasi: ['q', 'p'], hat: ['elemanlar', 'emniyetYuzde'] }

// SQL yorumlarını sıyırır: `--` satır sonuna, blok yorumu kapanışına kadar; tek tırnaklı dizgelerin içine ('a--b') dokunmaz. CRLF güvenli.
function yorumsuz(sql: string): string {
  let cikti = ''
  let i = 0
  while (i < sql.length) {
    const c = sql.charAt(i)
    const s = sql.charAt(i + 1)
    if (c === '-' && s === '-') {
      while (i < sql.length && sql.charAt(i) !== '\n' && sql.charAt(i) !== '\r') i += 1
    } else if (c === '/' && s === '*') {
      const son = sql.indexOf('*/', i + 2)
      i = son === -1 ? sql.length : son + 2
      cikti += ' '
    } else if (c === "'") {
      let j = i + 1
      while (j < sql.length) {
        if (sql.charAt(j) === "'") {
          if (sql.charAt(j + 1) === "'") {
            j += 2
            continue
          }
          j += 1
          break
        }
        j += 1
      }
      cikti += sql.slice(i, j)
      i = j
    } else {
      cikti += c
      i += 1
    }
  }
  return cikti
}

/** Yorumsuz, tek boşluk, parantez içi boşluksuz; BÜYÜK/küçük harf KORUNUR (jsonb anahtarları ve zaman kalıbı harf duyarlıdır). */
const korunmus = (sql: string): string =>
  yorumsuz(sql)
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim()

// ── beklenen parçaların kurucuları (dedektörler ham metni değil, bu kurucuların ürettiği TAM ifadeyi arar) ─────────────────
const bos = (anahtar: string): string => `coalesce(jsonb_typeof(selection_context -> '${anahtar}'), 'null') = 'null'`
const dolu = (anahtar: string): string => `coalesce(jsonb_typeof(selection_context -> '${anahtar}'), 'null') <> 'null'`
const bosVeyaSayi = (anahtar: string, kosul: string): string =>
  `(${bos(anahtar)} or (jsonb_typeof(selection_context -> '${anahtar}') = 'number' and (selection_context -> '${anahtar}') ${kosul}))`
const bosVeyaKume = (anahtar: string, liste: readonly string[]): string =>
  `(${bos(anahtar)} or (jsonb_typeof(selection_context -> '${anahtar}') = 'string' and (selection_context ->> '${anahtar}') in (${liste.map((d) => `'${d}'`).join(', ')})))`
const YONTEMLER = ['egri', 'debi', 'maks_debi', 'girilmedi'] as const
const HUKUMLER = ['buyuk', 'yeter', 'sinirda', 'yetmez', 'yok'] as const
/** Kademe adında yasak karakter sınıfı (SQL dizge hâli: `''` bir tek tırnaktır): HTML-özel altısı + U+0001-U+001F + U+007F-U+009F. Açık aralık: [:cntrl:] yerel ayara bağlıdır. */
const KADEME_SINIFI = '[<>&"\'\'`\\x01-\\x1f\\x7f-\\x9f]'
const KALIP = '^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d{1,6})?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)$'

/** Dal etiketi → CHECK içinde BİREBİR bulunması gereken ifade (korunmus metinde). */
const BEKLENEN: Record<(typeof DALLAR)[number], string> = {
  nesne: "jsonb_typeof(selection_context) = 'object'",
  // Sondaki ` and` BİLEREK: `<= 4096` yalnız `<= 40960`ın önekidir ve öneğe bakan kalıp 10 kat gevşetilmiş sınırı sessizce kabul ederdi.
  // Ölçü jsonb'nin METİN hâlidir (pg_column_size değil: saklama biçimini ölçer, sıkıştırmaya ve TOAST'a bağlıdır, tutarlı sayı vermez).
  boyut: 'octet_length(selection_context::text) <= 4096 and',
  surum: "(selection_context -> 'surum') is not distinct from '1'::jsonb",
  yontem: `jsonb_typeof(selection_context -> 'yontem') = 'string' and (selection_context ->> 'yontem') in (${YONTEMLER.map((d) => `'${d}'`).join(', ')})`,
  debi: bosVeyaSayi('debiM3h', "> '0'::jsonb"),
  basinc: bosVeyaSayi('basincPa', ">= '0'::jsonb"),
  kademe: `(${bos('kademe')} or (jsonb_typeof(selection_context -> 'kademe') = 'string' and char_length(selection_context ->> 'kademe') between 1 and 40 and (selection_context ->> 'kademe') !~ '${KADEME_SINIFI}'))`,
  'calisma-noktasi': `(${bos('calismaNoktasi')} or (jsonb_typeof(selection_context -> 'calismaNoktasi') = 'object' and jsonb_typeof(selection_context -> 'calismaNoktasi' -> 'q') = 'number' and jsonb_typeof(selection_context -> 'calismaNoktasi' -> 'p') = 'number'))`,
  hat: `(${bos('hat')} or (jsonb_typeof(selection_context -> 'hat') = 'object' and jsonb_typeof(selection_context -> 'hat' -> 'elemanlar') = 'array' and jsonb_typeof(selection_context -> 'hat' -> 'emniyetYuzde') = 'number'))`,
  hukum: bosVeyaKume('hukum', HUKUMLER),
  kaydedildi: `jsonb_typeof(selection_context -> 'kaydedildi') = 'string' and (selection_context ->> 'kaydedildi') ~ '${KALIP}'`,
  'egri-tutarlilik': `when 'egri' then (${dolu('debiM3h')} and ${dolu('basincPa')} and (${dolu('calismaNoktasi')} or (selection_context ->> 'hukum') is not distinct from 'yok'))`,
  'debi-tutarlilik': `when 'debi' then (${dolu('debiM3h')} and ${bos('basincPa')})`,
  'maks-debi-tutarlilik': `when 'maks_debi' then (${dolu('debiM3h')} and ${bos('basincPa')})`,
  'girilmedi-tutarlilik': `when 'girilmedi' then (${bos('debiM3h')} and ${bos('basincPa')} and ${bos('calismaNoktasi')} and ${bos('hat')} and ${bos('hukum')})`,
}

/** Üst düzey ifadelerde `$f$ ... $f$` gövdelerini çıkarır (kısıt ekleme DO bloğunun İÇİNDE olmalı, doğrulama DIŞINDA). */
const govdesiz = (metin: string): string => metin.replace(/\$f\$.*?\$f\$/g, ' $f$ $f$ ')

/** Migration metninin ihlalleri (etiket listesi). Boş dizi = temiz. Girdi ham ya da sadeleşmiş olabilir. */
function denetle(ham: string): string[] {
  const k = korunmus(ham)
  const m = k.toLowerCase()
  const ih: string[] = []

  // ── kolon ───────────────────────────────────────────────────────────────────────────────────────
  if (!m.includes(`alter table ${TABLO} add column if not exists selection_context jsonb;`)) ih.push('kolon-yok-ya-da-tip')
  if (/\bselection_context (?:jsonb|json) (?:not null|default|generated|check|references|unique)/.test(m)) ih.push('kolon-kisitli')
  if (/\badd column (?:if not exists )?selection_context json\b/.test(m)) ih.push('kolon-json-degil-jsonb')
  if (!m.includes('comment on column public.venthub_quote_items.selection_context is ')) ih.push('kolon-aciklamasi-yok')

  // ── kısıt: ad, NOT VALID, DO bloğu, idempotent, VALIDATE DO bloğunun dışında ama işlemin İÇİNDE (COMMIT'ten önce) ──────
  const kisitEkle = new RegExp(`add constraint ${KISIT} check \\(`)
  if (!kisitEkle.test(m)) ih.push('kisit-yok')
  if (!/\) not valid;/.test(m)) ih.push('kisit-not-valid-degil')
  if (kisitEkle.test(govdesiz(m))) ih.push('kisit-do-blogu-disinda')
  const guard = `if not exists (select 1 from pg_catalog.pg_constraint where conname = '${KISIT}' and conrelid = '${TABLO}'::regclass) then`
  if (!m.includes(guard)) ih.push('kisit-idempotent-degil')
  const dogrula = `alter table ${TABLO} validate constraint ${KISIT};`
  const dogrulaSirasi = m.indexOf(dogrula)
  if (dogrulaSirasi === -1) ih.push('validate-yok')
  else {
    if (!govdesiz(m).includes(dogrula)) ih.push('validate-do-blogunda')
    // ⭐squawk `prefer-robust-stmts: Missing transaction` işlem DIŞI ifadeye uyarı verir (CI, 14 Aralık 2026): VALIDATE begin; ile commit; ARASINDA koşar.
    const baslangicSirasi = m.indexOf('begin;')
    const commitSirasi = m.indexOf('commit;')
    if (baslangicSirasi === -1 || commitSirasi === -1 || dogrulaSirasi < baslangicSirasi || dogrulaSirasi > commitSirasi) ih.push('validate-islem-disinda')
    if (dogrulaSirasi < m.indexOf(`add constraint ${KISIT}`)) ih.push('validate-kisitten-once')
  }

  // ── NULL tuzağı: tüm gövde `selection_context is null or coalesce((...), false)` ───────────────
  if (!k.includes(`check (selection_context is null or coalesce((`)) ih.push('sarmalayici')
  else if (!/\), false\)\) not valid;/.test(k)) ih.push('sarmalayici')

  // ── dallar (ifade BİREBİR; işaret ayrıca ham metinde denetlenir) ─────────────────────────────────
  for (const dal of DALLAR) if (!k.includes(BEKLENEN[dal])) ih.push(`dal:${dal}`)
  if (!k.includes("case (selection_context ->> 'yontem') when")) ih.push('tutarlilik-case-yok')
  if (!/\belse false end\b/.test(m)) ih.push('tutarlilik-else-false')
  const isaretler = [...ham.matchAll(/--\s*\[([a-z-]+)\]/g)].map((e) => e[1] ?? '')
  for (const dal of DALLAR) if (!isaretler.includes(dal)) ih.push(`isaret-yok:${dal}`)
  for (const isaret of isaretler) if (!(DALLAR as readonly string[]).includes(isaret)) ih.push(`isaret-bilinmiyor:${isaret}`)
  if (new Set(isaretler).size !== isaretler.length) ih.push('isaret-tekrar')

  // ── jsonb anahtarları: yalnız şemadaki adlar, harf duyarlı ─────────────────────────────────────
  const ustler = new Set<string>()
  const icler = new Map<string, Set<string>>()
  for (const e of k.matchAll(/selection_context ->>? '([^']+)'(?: ->>? '([^']+)')?/g)) {
    ustler.add(e[1] ?? '')
    if (e[2] !== undefined) icler.set(e[1] ?? '', (icler.get(e[1] ?? '') ?? new Set()).add(e[2]))
  }
  for (const a of ustler) if (!UST_ANAHTARLAR.includes(a)) ih.push(`anahtar-yabanci:${a}`)
  for (const a of UST_ANAHTARLAR) if (!ustler.has(a)) ih.push(`anahtar-eksik:${a}`)
  for (const [ust, alt] of icler) {
    for (const a of alt) if (!(IC_ANAHTARLAR[ust] ?? []).includes(a)) ih.push(`ic-anahtar-yabanci:${ust}.${a}`)
  }
  for (const [ust, liste] of Object.entries(IC_ANAHTARLAR)) for (const a of liste) if (!icler.get(ust)?.has(a)) ih.push(`ic-anahtar-eksik:${ust}.${a}`)

  // ── yetki ve yüzey (GRANT YOK) ──────────────────────────────────────────────────────────────────
  if (/\bgrant\b/.test(m)) ih.push('grant-var')
  if (/\brevoke\b/.test(m)) ih.push('revoke-var')
  if (/\b(?:create|alter|drop) policy\b/.test(m)) ih.push('politika-degisti')
  if (/\b(?:enable|disable|force|no force) row level security\b/.test(m)) ih.push('rls-degisti')
  if (/\bsecurity (?:definer|invoker)\b/.test(m)) ih.push('fonksiyon-kipi')
  if (/\bcreate (?:or replace )?(?:function|trigger|table|view|index|policy|type|extension)\b/.test(m)) ih.push('yeni-nesne')
  const hedefler = [...m.matchAll(/\balter table (?:only )?([a-z0-9_.]+)/g)].map((e) => e[1] ?? '')
  if (hedefler.some((h) => h !== TABLO)) ih.push('baska-tabloya-dokunuyor')
  if (hedefler.length !== 3) ih.push(`alter-sayisi:${hedefler.length}`)
  if (/\bconcurrently\b/.test(m)) ih.push('concurrently')

  // ── veri dönüşümü ve yıkıcı ifade yok ───────────────────────────────────────────────────────────
  if (/\b(?:insert into|truncate|delete from)\b|\bupdate [a-z_.]+ set\b/.test(m)) ih.push('veri-donusumu')
  if (/\bdrop (?:table|column|constraint|index|function|trigger|policy)\b/.test(m)) ih.push('yikici-ifade')
  if (/\balter table [a-z0-9_.]+ (?:drop|rename|alter column)\b/.test(m)) ih.push('mevcut-kolon-degisiyor')

  // ── idempotent, atomik, zaman aşımı ─────────────────────────────────────────────────────────────
  if (/\bcreate trigger\b|\bcreate function\b/.test(m)) ih.push('idempotent-degil')
  if ((m.match(/\bbegin;/g) ?? []).length !== 1 || (m.match(/\bcommit;/g) ?? []).length !== 1) ih.push('islem-siniri')
  const beginSirasi = m.indexOf('begin;')
  const kilit = m.indexOf("set lock_timeout = '5s';")
  const sure = m.indexOf("set statement_timeout = '60s';")
  if (kilit === -1 || (beginSirasi !== -1 && kilit > beginSirasi)) ih.push('lock-timeout')
  if (sure === -1 || (beginSirasi !== -1 && sure > beginSirasi)) ih.push('statement-timeout')
  return ih
}

/** Geri alma notu: ham metinde (yorumda) kaldırma satırları ve Edge sırası uyarısı. */
function geriAlmaEksikleri(ham: string): string[] {
  const yorumSatirlari = ham
    .split(/\r?\n/)
    .filter((s) => s.trimStart().startsWith('--'))
    .join('\n')
    .toLowerCase()
  const eksik: string[] = []
  // "GERİ ALMA": büyük İ küçültülünce `i` + birleşik nokta olur; `\p{M}?` onu karşılar.
  if (!/geri\p{M}? alma/u.test(yorumSatirlari)) eksik.push('baslik')
  if (!yorumSatirlari.includes(`alter table ${TABLO} drop constraint if exists ${KISIT}`)) eksik.push('kisit')
  if (!yorumSatirlari.includes(`alter table ${TABLO} drop column if exists selection_context`)) eksik.push('kolon')
  // Edge kolonu yazmaya başladıktan sonra geri alma: ÖNCE Edge geri çekilir, yoksa kalem "column not found" ile düşer.
  if (!/edge/.test(yorumSatirlari)) eksik.push('edge-sirasi')
  return eksik
}

/** Sabotaj yardımcısı: kalıp GERÇEKTEN eşleşip metni değiştirmezse fırlatır (sessiz "geçti" olmasın). */
function boz(metin: string, kalip: RegExp | string, yerine: string): string {
  const sonuc = metin.replace(kalip, yerine)
  if (sonuc === metin) throw new Error(`sabotaj uygulanmadı: ${String(kalip)}`)
  return sonuc
}

// ── ortak örnekler ──────────────────────────────────────────────────────────────────────────────────
const ornekDosyasi = z.object({
  ornekler: z.array(
    z.object({
      ad: z.string().min(1),
      neden: z.string().min(20),
      zod: z.boolean(),
      db: z.boolean(),
      kural: z.string().min(1),
      deger: z.unknown(),
    }),
  ),
})
const ORNEKLER = ornekDosyasi.parse(JSON.parse(fs.readFileSync(ORNEK_YOLU, 'utf8'))).ornekler

const anahtarlari = (deger: unknown): string[] =>
  deger !== null && typeof deger === 'object' && !Array.isArray(deger) ? Object.keys(deger) : []
const alan = (deger: unknown, anahtar: string): unknown =>
  deger !== null && typeof deger === 'object' && !Array.isArray(deger) ? Reflect.get(deger, anahtar) : undefined

const dosyalar = fs.readdirSync(MIG_DIZIN).filter((a) => a.endsWith('.sql')).sort()
const ADAY = dosyalar.filter((a) => DOSYA_DESENI.test(a))
const DOSYA = ADAY[0]
const HAM = DOSYA === undefined ? '' : fs.readFileSync(path.join(MIG_DIZIN, DOSYA), 'utf8')
const SQL = korunmus(HAM)

describe('INV-SECIM-BAGLAMI-1 · migration dosyası ve damga', () => {
  it('BOŞLUK MUHAFIZI — tek migration dosyası bulundu, boş değil, zincir ve örnek dosyası gerçekten okunuyor', () => {
    expect(dosyalar.length, 'migration okunamadi').toBeGreaterThan(50)
    expect(ADAY, 'secim_baglami migration dosyasi bulunamadi ya da birden fazla').toHaveLength(1)
    expect(SQL.length, 'migration bos').toBeGreaterThan(1500)
    expect(ORNEKLER.length, 'ornek dosyasi bos').toBeGreaterThanOrEqual(30)
  })

  it("⭐damga 14 hane, geçerli takvim zamanı, STS-3 öncesi en yeni migration'dan BÜYÜK, yuvarlak saat değil, zincirde tek", () => {
    const damga = DOSYA_DESENI.exec(DOSYA ?? '')?.[1] ?? ''
    expect(damga).toMatch(/^\d{14}$/)
    const ay = Number(damga.slice(4, 6))
    const gun = Number(damga.slice(6, 8))
    const saat = Number(damga.slice(8, 10))
    const dk = Number(damga.slice(10, 12))
    const sn = Number(damga.slice(12, 14))
    expect(ay).toBeGreaterThanOrEqual(1)
    expect(ay).toBeLessThanOrEqual(12)
    expect(gun).toBeGreaterThanOrEqual(1)
    expect(gun).toBeLessThanOrEqual(31)
    expect(saat).toBeLessThan(24)
    expect(dk).toBeLessThan(60)
    expect(sn).toBeLessThan(60)
    expect(damga > ONCEKI_EN_YENI_DAMGA, `damga ${damga} STS-3 oncesi en yeni ${ONCEKI_EN_YENI_DAMGA} den buyuk olmali`).toBe(true)
    // Yuvarlak saat (HH0000) iki kez çakıştı (08-16); gerçek saat kullanılır.
    expect(dk === 0 && sn === 0, `yuvarlak damga ${damga}`).toBe(false)
    const ayniDamga = dosyalar.filter((a) => a.slice(0, 14) === damga)
    expect(ayniDamga, 'ayni damgali baska migration').toEqual([DOSYA])
  })

  /**
   * Niyet: kolonun ŞEMASI (ekleme, değiştirme, kısıt, dizin, yetki, açıklama) başka migration'da değişmesin. Düz DEĞER yazımı (UPDATE ... SET selection_context, plpgsql gövdesi,
   * yorum) şemaya dokunmaz ve serbesttir (STS-175: ürün değişen kalemde bağlamı sıfırlar). İfade düzeyinde aranır: yorumsuz metin `;` ile bölünür, ifade selection_context
   * içeriyorsa VE şema deyimi (alter table, create table/index, grant, revoke, comment on) ise bulunur.
   */
  // Niyet: ŞEMA ve ERİŞİM (tablo, dizin, kısıt, politika, tetik, yetki, açıklama). Dolar-tırnaklı gövde İÇİ de taranır (DO/execute ile gizlenen şema deyimi kaçmasın): düz UPDATE şema deyimi sayılmaz.
  const SEMA_DEYIMI = /\b(?:alter\s+table|create\s+(?:unique\s+)?index|create\s+table|(?:create|alter|drop)\s+policy|create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger|grant|revoke|comment\s+on\s+(?:column|constraint))\b/i
  const kolonaDokunanIfadeler = (sql: string): string[] =>
    yorumsuz(sql).split(';').filter((i) => /selection_context/i.test(i) && SEMA_DEYIMI.test(i))

  it('kolon başka bir migration tarafından da eklenmiyor/değiştirilmiyor (selection_context şeması yalnız bu dosyada)', () => {
    const gecenler = dosyalar.filter((a) => kolonaDokunanIfadeler(fs.readFileSync(path.join(MIG_DIZIN, a), 'utf8')).length > 0)
    expect(gecenler).toEqual([DOSYA])
  })

  it('dedektörün AYIRT EDİCİLİĞİ: şema değişikliği KIRMIZI, düz değer yazımı ve plpgsql gövdesi YEŞİL (muaf listesi yok)', () => {
    const bozuk = [
      'alter table public.venthub_quote_items add column selection_context jsonb;',
      'alter table public.venthub_quote_items alter column selection_context type text;',
      'alter table public.venthub_quote_items add constraint x check (selection_context is null);',
      'grant update (selection_context) on table public.venthub_quote_items to authenticated;',
      'create index i on public.venthub_quote_items ((selection_context ->> $$a$$));',
      "comment on column public.venthub_quote_items.selection_context is 'x';",
      "comment on constraint venthub_quote_items_selection_context_check on public.venthub_quote_items is 'x';",
      'create policy p on public.venthub_quote_items for update using (selection_context is null);',
      'create trigger t before update of selection_context on public.venthub_quote_items for each row execute function public.f();',
      // dolar-tırnak içine gizlenmiş şema deyimi (DO + execute): ifade bölünse de deyim ve kolon aynı parçada kalır
      'do $a$ begin perform 1; execute $q$alter table public.venthub_quote_items alter column selection_context type text$q$; end $a$;',
    ]
    for (const b of bozuk) expect(kolonaDokunanIfadeler(b).length, b).toBeGreaterThan(0)
    // STS-175 kalıbı: ürün değişen satırda değeri sıfırlayan UPDATE ve plpgsql gövdesi
    const iyi = [
      "update public.venthub_quote_items i set selection_context = case when i.product_id = (e ->> 'product_id')::uuid then i.selection_context else null end where i.id = 1;",
      'create or replace function public.f() returns void language plpgsql as $f$ begin update public.venthub_quote_items set selection_context = null; end $f$;',
      '-- alter table public.venthub_quote_items add column selection_context jsonb;',
    ]
    for (const i of iyi) expect(kolonaDokunanIfadeler(i), i).toEqual([])
  })
})

describe('INV-SECIM-BAGLAMI-1 · gerçek migration temiz', () => {
  it('⭐tüm dedektörler boş döner (kolon, NOT VALID + DO bloğu + VALIDATE, NULL sarmalayıcı, 15 dal, anahtarlar, GRANT YOK, yıkıcı ifade yok)', () => {
    expect(denetle(HAM)).toEqual([])
  })

  it('⭐geri alma notu: kısıt ve kolon için kaldırma satırı + Edge sırası uyarısı yorumda yazılı', () => {
    expect(geriAlmaEksikleri(HAM)).toEqual([])
  })

  it('denetle() ham ve sadeleşmiş metinde aynı sonucu verir (CRLF ve yorum güvenli)', () => {
    expect(denetle(HAM.replace(/\r?\n/g, '\r\n'))).toEqual([])
    // Sadeleşmiş metinde yorum yoktur: dal işaretleri ham metin kontrolüdür, onlar dışında sonuç aynı ve temiz olmalı.
    expect(denetle(SQL).filter((e) => !e.startsWith('isaret-'))).toEqual([])
  })

  it("⭐zaman damgası kalıbı migration'da BÜYÜK harfle (T, Z) yazılı: küçük harfli kalıp hiçbir gerçek damgayı eşleştirmez ve her kaydı reddeder", () => {
    expect(yorumsuz(HAM)).toContain("(selection_context ->> 'kaydedildi') ~ '^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])T(?:[01]\\d|2[0-3])")
    expect(yorumsuz(HAM)).toContain('(?:Z|[+-]')
  })

  it('yorum sıyırıcı dizgeleri tanır: dizge içindeki `--` yorum sayılmaz; yorumdaki kod görünmez', () => {
    expect(korunmus("select 'a--b' -- yorum\n from x")).toBe("select 'a--b' from x")
    expect(korunmus('/* grant all */ select 1')).toBe('select 1')
    expect(korunmus("select 'it''s -- not' as x -- gercek yorum")).toBe("select 'it''s -- not' as x")
  })
})

describe('INV-SECIM-BAGLAMI-1 · ortak örnekler ↔ CHECK dalları', () => {
  const isaretler = [...HAM.matchAll(/--\s*\[([a-z-]+)\]/g)].map((e) => e[1] ?? '')

  it('⭐CHECK içindeki işaret kümesi = bekçinin beklediği dal kümesi', () => {
    expect([...isaretler].sort()).toEqual([...DALLAR].sort())
  })

  it('⭐her `db:false` örneğin `kural` etiketi CHECK içinde bir dal olarak VAR (reddeden dal adsız kalamaz)', () => {
    for (const o of ORNEKLER.filter((x) => !x.db)) expect(isaretler, `${o.ad} → ${o.kural}`).toContain(o.kural)
  })

  it('⭐her dalı reddeden en az bir örnek VAR (boyut dahil): dal kaldırılırsa/etkisizse sınanmamış kalmaz', () => {
    for (const dal of DALLAR) {
      if (ORNEKSIZ_DALLAR.includes(dal)) continue
      expect(
        ORNEKLER.some((o) => !o.db && o.kural === dal),
        `${dal} dalını reddeden örnek yok`,
      ).toBe(true)
    }
  })

  it('⭐örneklerin anahtarları = CHECK\'in baktığı anahtarlar (üst düzey ve iç; yazım ve HARF birebir)', () => {
    const kabul = ORNEKLER.filter((o) => o.zod)
    const ustler = new Set(kabul.flatMap((o) => anahtarlari(o.deger)))
    expect([...ustler].sort()).toEqual([...UST_ANAHTARLAR].sort())
    for (const [ust, liste] of Object.entries(IC_ANAHTARLAR)) {
      const icler = new Set(kabul.flatMap((o) => anahtarlari(alan(o.deger, ust))))
      expect([...icler].sort(), ust).toEqual([...liste].sort())
    }
    // CHECK'in baktığı anahtarlar aynı kümedir (denetle() 'anahtar-eksik/yabanci' ile ölçer; burada örnek tarafı).
    expect(denetle(HAM).filter((e) => e.startsWith('anahtar-') || e.startsWith('ic-anahtar-'))).toEqual([])
  })

  it('⭐yöntem ve hüküm: CHECK listesindeki her değer kabul edilen bir örnekte geçer; reddeden örnekteki değer listede YOK', () => {
    const kabul = ORNEKLER.filter((o) => o.db && o.zod)
    expect(new Set(kabul.map((o) => alan(o.deger, 'yontem')))).toEqual(new Set(YONTEMLER))
    const hukumler = new Set(kabul.map((o) => alan(o.deger, 'hukum')).filter((h) => h !== null))
    for (const h of hukumler) expect(HUKUMLER as readonly unknown[]).toContain(h)
    for (const o of ORNEKLER.filter((x) => !x.db && x.kural === 'yontem' && alan(x.deger, 'yontem') !== undefined)) {
      expect(YONTEMLER as readonly unknown[], o.ad).not.toContain(alan(o.deger, 'yontem'))
    }
    for (const o of ORNEKLER.filter((x) => !x.db && x.kural === 'hukum')) {
      expect(HUKUMLER as readonly unknown[], o.ad).not.toContain(alan(o.deger, 'hukum'))
    }
    // CHECK'teki listeler bekçinin listeleriyle aynı (dal:yontem ve dal:hukum BİREBİR ifade arar).
    expect(SQL).toContain(`(selection_context ->> 'yontem') in (${YONTEMLER.map((d) => `'${d}'`).join(', ')})`)
    expect(SQL).toContain(`(selection_context ->> 'hukum') in (${HUKUMLER.map((d) => `'${d}'`).join(', ')})`)
  })

  it('⭐DEĞİŞMEZ: zod kabul eden hiçbir örnek DB tarafından reddedilmez (db:true) — CHECK zod\'dan gevşek', () => {
    expect(ORNEKLER.filter((o) => o.zod && !o.db).map((o) => o.ad)).toEqual([])
  })

  it('örnek dosyası kendi içinde tutarlı: kök dizi/boş değer dışında her `db:true` ∧ `zod:false` örnek bilerek gevşeklik gösterir (neden yazılı)', () => {
    for (const o of ORNEKLER.filter((x) => x.db && !x.zod)) expect(o.neden.length, o.ad).toBeGreaterThan(30)
  })
})

describe('INV-SECIM-BAGLAMI-1 · sabotaj: her dedektör bilerek bozulunca KIRMIZI (negatif çapa)', () => {
  const sabotajlar: Array<[string, (s: string) => string, string]> = [
    // kolon
    ['kolon NOT NULL yapıldı', (s) => boz(s, 'add column if not exists selection_context jsonb;', 'add column if not exists selection_context jsonb not null;'), 'kolon-yok-ya-da-tip'],
    ['kolon json (jsonb değil)', (s) => boz(s, 'selection_context jsonb;', 'selection_context json;'), 'kolon-yok-ya-da-tip'],
    ['kolona varsayılan eklendi', (s) => boz(s, /add column if not exists selection_context jsonb;/, "add column if not exists selection_context jsonb default '{}';"), 'kolon-yok-ya-da-tip'],
    ['kolon açıklaması söküldü', (s) => boz(s, /comment on column public\.venthub_quote_items\.selection_context is/, 'select'), 'kolon-aciklamasi-yok'],
    // kısıt
    ['kısıt NOT VALID\'siz eklendi (squawk kırmızısı)', (s) => boz(s, ') not valid;', ');'), 'kisit-not-valid-degil'],
    ['kısıt DO bloğunun DIŞINA çıkarıldı', (s) => boz(s, /do \$f\$\s*begin\s*if not exists/i, 'select 1; alter table public.venthub_quote_items add constraint venthub_quote_items_selection_context_check check (true) not valid; do $f$ begin if not exists'), 'kisit-do-blogu-disinda'],
    ['kısıt ekleme koruması (idempotent) söküldü', (s) => boz(s, /and conrelid = 'public\.venthub_quote_items'::regclass/, ''), 'kisit-idempotent-degil'],
    ['kısıt adı değişti', (s) => boz(s, /add constraint venthub_quote_items_selection_context_check check/, 'add constraint secim_ck check'), 'kisit-yok'],
    ['VALIDATE söküldü', (s) => boz(s, /alter table public\.venthub_quote_items validate constraint venthub_quote_items_selection_context_check;/, ''), 'validate-yok'],
    ['⭐VALIDATE COMMIT\'ten SONRAYA taşındı (işlem dışı: squawk prefer-robust-stmts CI kırmızısı)', (s) => boz(s, /(alter table public\.venthub_quote_items validate constraint venthub_quote_items_selection_context_check;) commit;/, 'commit; $1'), 'validate-islem-disinda'],
    ['VALIDATE BEGIN\'den ÖNCEYE taşındı (işlem dışı ve kısıttan önce)', (s) => boz(boz(s, /alter table public\.venthub_quote_items validate constraint venthub_quote_items_selection_context_check;/, ''), /begin;/, 'alter table public.venthub_quote_items validate constraint venthub_quote_items_selection_context_check; begin;'), 'validate-islem-disinda'],
    ['VALIDATE kısıt eklenmeden ÖNCEYE alındı (henüz yok olan kısıtı doğrular)', (s) => boz(boz(s, /alter table public\.venthub_quote_items validate constraint venthub_quote_items_selection_context_check;/, ''), /comment on column/, 'alter table public.venthub_quote_items validate constraint venthub_quote_items_selection_context_check; comment on column'), 'validate-kisitten-once'],
    ['VALIDATE DO bloğunun içine alındı', (s) => boz(s, /alter table public\.venthub_quote_items validate constraint venthub_quote_items_selection_context_check;/, 'do $f$ begin alter table public.venthub_quote_items validate constraint venthub_quote_items_selection_context_check; end $f$;'), 'validate-do-blogunda'],
    // NULL tuzağı
    ['coalesce sarmalayıcı söküldü (NULL ifade kısıttan GEÇER)', (s) => boz(s, 'or coalesce(', 'or ('), 'sarmalayici'],
    ['sarmalayıcı `false` yerine `true`', (s) => boz(s, /\),\s*false\s*\)\s*\)\s*not valid;/, '), true)) not valid;'), 'sarmalayici'],
    ['"is null" kolu söküldü (NULL kayıt reddedilir: eski teklifler düşer)', (s) => boz(s, 'check (selection_context is null or coalesce(', 'check (coalesce('), 'sarmalayici'],
    // dallar (her biri ayrı bozulur)
    ['sürüm 1 → 2', (s) => boz(s, "is not distinct from '1'::jsonb", "is not distinct from '2'::jsonb"), 'dal:surum'],
    ['sürüm eşitliği is not distinct from yerine = (NULL tuzağı)', (s) => boz(s, "(selection_context -> 'surum') is not distinct from '1'::jsonb", "(selection_context -> 'surum') = '1'::jsonb"), 'dal:surum'],
    ['yöntem kümesi genişletildi (tahmin eklendi)', (s) => boz(s, "'girilmedi')", "'girilmedi', 'tahmin')"), 'dal:yontem'],
    ['yöntem kümesinden maks_debi düştü', (s) => boz(s, "'debi', 'maks_debi', 'girilmedi'", "'debi', 'girilmedi'"), 'dal:yontem'],
    ['debi > 0 yerine >= 0', (s) => boz(s, "(selection_context -> 'debiM3h') > '0'::jsonb", "(selection_context -> 'debiM3h') >= '0'::jsonb"), 'dal:debi'],
    ['basınç >= 0 yerine > 0', (s) => boz(s, "(selection_context -> 'basincPa') >= '0'::jsonb", "(selection_context -> 'basincPa') > '0'::jsonb"), 'dal:basinc'],
    ['kademe sınırı 40 → 400', (s) => boz(s, 'between 1 and 40', 'between 1 and 400'), 'dal:kademe'],
    ['kademe alt sınırı 1 → 0 (boş dize geçer)', (s) => boz(s, 'between 1 and 40', 'between 0 and 40'), 'dal:kademe'],
    ['⭐kademe KARAKTER şartı söküldü (< > & " \' ` ve kontrol karakteri geçer)', (s) => boz(s, / and \(selection_context ->> 'kademe'\) !~ '(?:[^']|'')*'/, ''), 'dal:kademe'],
    ['kademe karakter sınıfından ters tırnak düştü', (s) => boz(s, "[<>&\"''`\\x01", "[<>&\"''\\x01"), 'dal:kademe'],
    ['kademe karakter sınıfından küçüktür düştü (HTML etiketi geçer)', (s) => boz(s, '[<>&"', '[>&"'), 'dal:kademe'],
    ['kademe kontrol aralığı daraldı (C1 U+0080-U+009F düştü)', (s) => boz(s, '\\x7f-\\x9f]', '\\x7f]'), 'dal:kademe'],
    ['kademe kontrol aralığı daraldı (U+0001-U+001F düştü)', (s) => boz(s, '\\x01-\\x1f', '\\x7f-\\x7f'), 'dal:kademe'],
    ['kademe sınıfı yerel ayara bağlı [:cntrl:] yapıldı (ctype tanımı; ortam başına karar değişebilir)', (s) => boz(s, '\\x01-\\x1f\\x7f-\\x9f', '[:cntrl:]'), 'dal:kademe'],
    ['kademe karakter şartı = yerine !~ ters çevrildi (yasaklılar GEÇER)', (s) => boz(s, "'kademe') !~ '", "'kademe') ~ '"), 'dal:kademe'],
    ['çalışma noktasından p kontrolü söküldü', (s) => boz(s, / and jsonb_typeof\(selection_context -> 'calismaNoktasi' -> 'p'\) = 'number'/, ''), 'dal:calisma-noktasi'],
    ['hat elemanlar dizi kontrolü söküldü', (s) => boz(s, / and jsonb_typeof\(selection_context -> 'hat' -> 'elemanlar'\) = 'array'/, ''), 'dal:hat'],
    ['hüküm kümesine yeni değer', (s) => boz(s, "'yetmez', 'yok')", "'yetmez', 'yok', 'mukemmel')"), 'dal:hukum'],
    ['zaman damgası kalıbı gevşetildi', (s) => boz(s, /~ '\^\\d\{4\}-/, "~ '\\d{4}-"), 'dal:kaydedildi'],
    ['zaman damgası kalıbı küçük harfli (t, z)', (s) => boz(s, /\)T\(\?:\[01\]/, ')t(?:[01]'), 'dal:kaydedildi'],
    ['boyut sınırı 4096 → 40960', (s) => boz(s, '<= 4096', '<= 40960'), 'dal:boyut'],
    ['⭐boyut ölçüsü octet_length yerine pg_column_size (sıkıştırmaya bağlı sayı)', (s) => boz(s, 'octet_length(selection_context::text)', 'pg_column_size(selection_context)'), 'dal:boyut'],
    ['boyut ölçüsü metin yerine karakter sayısı (char_length: çok baytlı karakter eksik sayılır)', (s) => boz(s, 'octet_length(selection_context::text)', 'char_length(selection_context::text)'), 'dal:boyut'],
    ['boyut kolu söküldü', (s) => boz(s, / and octet_length\(selection_context::text\) <= 4096/, ''), 'dal:boyut'],
    ['kök nesne kontrolü söküldü', (s) => boz(s, "jsonb_typeof(selection_context) = 'object'", 'true'), 'dal:nesne'],
    ['⭐TUTARLILIK DALI KALDIRILDI: egri kolu söküldü', (s) => boz(s, /when 'egri' then \(.*?'yok'\)\)\s*/, ''), 'dal:egri-tutarlilik'],
    ['egri kolunda hüküm şartı söküldü (kesişimsiz kayıt hükümsüz geçer)', (s) => boz(s, " or (selection_context ->> 'hukum') is not distinct from 'yok'", ''), 'dal:egri-tutarlilik'],
    ['egri kolunda basınç şartı söküldü', (s) => boz(s, /and coalesce\(jsonb_typeof\(selection_context -> 'basincPa'\), 'null'\) <> 'null' and/, 'and'), 'dal:egri-tutarlilik'],
    ['debi kolunda basınç boş şartı söküldü', (s) => boz(s, /(when 'debi' then \(coalesce\(jsonb_typeof\(selection_context -> 'debiM3h'\), 'null'\) <> 'null' and )coalesce\(jsonb_typeof\(selection_context -> 'basincPa'\), 'null'\) = 'null'\)/, '$1true)'), 'dal:debi-tutarlilik'],
    ['⭐debi kolunda DEBİ DOLU şartı söküldü (debisiz debi kaydı geçer)', (s) => boz(s, /when 'debi' then \(coalesce\(jsonb_typeof\(selection_context -> 'debiM3h'\), 'null'\) <> 'null' and /, "when 'debi' then ("), 'dal:debi-tutarlilik'],
    ['debi kolu söküldü', (s) => boz(s, /when 'debi' then \(coalesce\(jsonb_typeof\(selection_context -> 'debiM3h'\), 'null'\) <> 'null' and coalesce\(jsonb_typeof\(selection_context -> 'basincPa'\), 'null'\) = 'null'\)\s*/, ''), 'dal:debi-tutarlilik'],
    ['maks_debi kolunda basınç boş şartı söküldü', (s) => boz(s, /(when 'maks_debi' then \(coalesce\(jsonb_typeof\(selection_context -> 'debiM3h'\), 'null'\) <> 'null' and )coalesce\(jsonb_typeof\(selection_context -> 'basincPa'\), 'null'\) = 'null'\)/, '$1true)'), 'dal:maks-debi-tutarlilik'],
    ['⭐maks_debi kolunda DEBİ DOLU şartı söküldü (debisiz maks_debi kaydı geçer)', (s) => boz(s, /when 'maks_debi' then \(coalesce\(jsonb_typeof\(selection_context -> 'debiM3h'\), 'null'\) <> 'null' and /, "when 'maks_debi' then ("), 'dal:maks-debi-tutarlilik'],
    ['maks_debi kolu söküldü', (s) => boz(s, /when 'maks_debi' then \(coalesce\(jsonb_typeof\(selection_context -> 'debiM3h'\), 'null'\) <> 'null' and coalesce\(jsonb_typeof\(selection_context -> 'basincPa'\), 'null'\) = 'null'\)\s*/, ''), 'dal:maks-debi-tutarlilik'],
    ['girilmedi kolunda hat şartı söküldü', (s) => boz(s, / and coalesce\(jsonb_typeof\(selection_context -> 'hat'\), 'null'\) = 'null' and coalesce\(jsonb_typeof\(selection_context -> 'hukum'\), 'null'\) = 'null'\)/, " and coalesce(jsonb_typeof(selection_context -> 'hukum'), 'null') = 'null')"), 'dal:girilmedi-tutarlilik'],
    ['CASE else false yerine else true', (s) => boz(s, /else false\s+end/, 'else true end'), 'tutarlilik-else-false'],
    // anahtar yazımı (harf duyarlı)
    ['jsonb anahtarı yanlış harfle (debiM3h → debim3h): kontrol sessizce etkisiz kalır', (s) => boz(s, /'debiM3h'/g, "'debim3h'"), 'anahtar-yabanci:debim3h'],
    ['şemada olmayan anahtar (fiyat)', (s) => boz(s, "'kademe'), 'null') = 'null'", "'kademe'), 'null') = 'null' and (selection_context -> 'fiyat') is null"), 'anahtar-yabanci:fiyat'],
    ['iç anahtar yanlış: calismaNoktasi.q → Q', (s) => boz(s, "'calismaNoktasi' -> 'q'", "'calismaNoktasi' -> 'Q'"), 'ic-anahtar-yabanci:calismaNoktasi.Q'],
    // yetki ve yüzey
    ['⭐MIGRATION\'A GRANT EKLENDİ: authenticated INSERT', (s) => `${s} grant insert (selection_context) on table public.venthub_quote_items to authenticated;`, 'grant-var'],
    ['anon\'a GRANT', (s) => `${s} grant select on table public.venthub_quote_items to anon;`, 'grant-var'],
    ['REVOKE eklendi', (s) => `${s} revoke select (selection_context) on public.venthub_quote_items from authenticated;`, 'revoke-var'],
    ['politika eklendi', (s) => `${s} create policy x on public.venthub_quote_items for insert to authenticated with check (true);`, 'politika-degisti'],
    ['RLS kapatıldı', (s) => `${s} alter table public.venthub_quote_items disable row level security;`, 'rls-degisti'],
    ['SECURITY DEFINER fonksiyon eklendi', (s) => `${s} create or replace function public.x() returns void language sql security definer as $$ select 1 $$;`, 'fonksiyon-kipi'],
    ['yeni tablo eklendi', (s) => `${s} create table public.secim_kayit (id int);`, 'yeni-nesne'],
    ['başka tabloya dokunuyor', (s) => `${s} alter table public.venthub_quotes add column x int;`, 'baska-tabloya-dokunuyor'],
    ['mevcut kolon silindi', (s) => `${s} alter table public.venthub_quote_items drop column note;`, 'mevcut-kolon-degisiyor'],
    ['canlı veriye dokunan dönüşüm', (s) => `${s} update public.venthub_quote_items set note = null;`, 'veri-donusumu'],
    ['yıkıcı ifade (drop constraint) yürütülüyor', (s) => `${s} alter table public.venthub_quote_items drop constraint venthub_quote_items_qty_check;`, 'yikici-ifade'],
    ['CONCURRENTLY eklendi (işlem içinde çalışmaz)', (s) => `${s} create index concurrently x on public.venthub_quote_items (id);`, 'concurrently'],
    // işlem
    ['COMMIT düştü', (s) => boz(s, /\bcommit;/, ''), 'islem-siniri'],
    ['lock_timeout düştü', (s) => boz(s, "set lock_timeout = '5s';", ''), 'lock-timeout'],
    ['statement_timeout BEGIN\'den sonraya taşındı', (s) => boz(boz(s, "set statement_timeout = '60s';", ''), /begin;/, "begin; set statement_timeout = '60s';"), 'statement-timeout'],
  ]

  it.each(sabotajlar)('%s → KIRMIZI', (_ad, boz1, etiket) => {
    const bozuk = boz1(SQL)
    expect(bozuk).not.toBe(SQL)
    expect(denetle(bozuk), 'bozuk metinde beklenen etiket yok').toContain(etiket)
  })

  it('⭐sabotajların hiçbiri temiz metni bozmadan geçmez: gerçek metin hâlâ temiz (fikstür kaynağı değişmedi)', () => {
    expect(denetle(HAM)).toEqual([])
  })

  it('sabotaj evreni boş değil ve her dal etiketi en az bir sabotajla sınanıyor', () => {
    expect(sabotajlar.length).toBeGreaterThanOrEqual(45)
    const sinanan = new Set(sabotajlar.map((s) => s[2]))
    for (const dal of DALLAR) expect(sinanan.has(`dal:${dal}`), `${dal} için sabotaj yok`).toBe(true)
  })

  it('dal işareti (-- [etiket]) ham metinden silinirse "isaret-yok" etiketi çıkar; fazladan işaret "isaret-bilinmiyor" olur', () => {
    expect(denetle(boz(HAM, /--\s*\[egri-tutarlilik\]/, '-- egri'))).toContain('isaret-yok:egri-tutarlilik')
    expect(denetle(`${HAM}\n-- [uydurma-dal]\n`)).toContain('isaret-bilinmiyor:uydurma-dal')
    expect(denetle(`${HAM}\n-- [nesne]\n`)).toContain('isaret-tekrar')
  })

  it('geri alma dedektörü gerçekten yakalar: kaldırma satırı silinirse eksik listelenir', () => {
    const bozuk = boz(HAM.replace(/\r\n/g, '\n'), /^--.*drop column if exists selection_context.*$/im, '--')
    expect(geriAlmaEksikleri(bozuk)).toContain('kolon')
  })
})
