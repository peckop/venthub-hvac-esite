// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-HESAP-SINIR-1 — hesabım kullanıcı başına ÜST SINIR ve yazma HIZ SINIRI migration'ının statik bekçisi (STS-28).
 *
 * ⭐NİÇİN VAR: oturumlu bir kullanıcı sunucu eylemlerini döngüyle çağırıp `user_addresses` ve `user_invoice_profiles`'a sınırsız
 * satır yazabiliyordu (#2970 güvenlik incelemesi bulgu 2). RLS satırın KİMİN olduğunu sınırlar, SAYISINI değil. Migration iki şey
 * ekler: (a) iki tabloda BEFORE INSERT sayım tetiği (adres 50, fatura profili 20), (b) paylaşımlı `rate_limits` deposu üstünde
 * kullanıcı başına yazma sayacı RPC'si (`hesap_hiz_siniri_kontrol`, 20 / 60 sn). Bu kapı kararların geri kaçmadığını metinden ölçer.
 * CI'da DB yok: DAVRANIŞ kanıtı gölge DB'dedir (migration dosyasının sonundaki doğrulama satırları); bu dosya yalnız metni korur.
 * ⭐KİRACI KAPSAMI (kural 12; #2973 güvenlik incelemesi bulgu 3): iki tetikte hem SAYIM (`user_id` + `tenant_id`) hem danışma kilidi
 * anahtarı (`'hesap_sinir:' || coalesce(tenant_id) || ':' || user_id`) kiracı kapsamlıdır; `sayim-kiraci` ve `kilit-kiraci` etiketleri tutar.
 *
 * ⭐YÖNTEM: `denetle(sql)` migration metnini (yorumlar DİZGELERİ tanıyarak sıyrılır, CRLF güvenli) etiketlerle denetler; boş dizi =
 * temiz. Her dedektör fikstürle de sınanır (aşağıda "sabotaj"): yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi. Fikstür
 * `boz()` ile uygulanır ve değişikliğin GERÇEKTEN uygulandığını doğrular (CRLF'de çok satırlı kalıp sessizce eşleşmeyebilir).
 *
 * ⭐CAPRAZ BAĞ: tetiğin SQLSTATE'i ortak.ts'teki eşlemeyle, RPC adı hiz-siniri.ts'teki sabitle aynı olmak ZORUNDA; biri değişirse
 * servis sınırı "veri hatası" diye gösterir ya da çağrı "RPC yok" ile her yazmayı reddeder (fail-closed ama kullanıcı kilitlenir).
 */
const KOK = path.resolve(__dirname, '..', '..', '..')
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')
const TABAN = path.join(KOK, 'supabase', 'baselines', '2026-12-09_public_schema.sql')
const ORTAK_TS = path.join(KOK, 'apps', 'site', 'lib', 'hesap', 'ortak.ts')
const HIZ_TS = path.join(KOK, 'apps', 'site', 'lib', 'hesap', 'hiz-siniri.ts')

/** STS-28 öncesi en yeni migration (origin/master b0c608fc7). Damga bunun ÜSTÜNDE olmak zorunda; sonradan gelenler bu eşiği değiştirmez. */
const ONCEKI_EN_YENI_DAMGA = '20261212040000'
const DOSYA_DESENI = /^(\d{14})_hesap_sinir_ve_hiz\.sql$/

const RPC = 'hesap_hiz_siniri_kontrol'
const TETIKLER = [
  { tablo: 'user_addresses', fonk: 'user_addresses_sinir_kontrol', tetik: 'trg_user_addresses_sinir', sinir: 50 },
  { tablo: 'user_invoice_profiles', fonk: 'user_invoice_profiles_sinir_kontrol', tetik: 'trg_user_invoice_profiles_sinir', sinir: 20 },
] as const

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

/** Yorumsuz, küçük harf, tek boşluk. İdempotent: sadeleşmiş metin tekrar sadeleştirilince değişmez. */
const sadelestir = (sql: string): string => yorumsuz(sql).toLowerCase().replace(/\s+/g, ' ').trim()

interface Fonksiyon {
  baslik: string
  govde: string
}

function fonksiyon(metin: string, ad: string): Fonksiyon | undefined {
  const e = new RegExp(`create or replace function public\\.${ad}\\(\\)([^$]*?)as \\$\\$(.*?)\\$\\$`).exec(metin)
  return e ? { baslik: e[1] ?? '', govde: e[2] ?? '' } : undefined
}

/** `$$ ... $$` gövdelerini çıkarır (geriye yalnız üst düzey ifadeler kalır). */
const govdesiz = (metin: string): string => metin.replace(/\$\$.*?\$\$/g, ' $$ $$ ')

/** Migration metninin ihlalleri (etiket listesi). Boş dizi = temiz. Girdi ham ya da sadeleşmiş olabilir. */
function denetle(ham: string): string[] {
  const m = sadelestir(ham)
  const ih: string[] = []

  // ── iki tetik ───────────────────────────────────────────────────────────────────────────────────
  const kilitAnahtarlari: string[] = []
  for (const t of TETIKLER) {
    const tetikIfadesi = new RegExp(
      `create or replace trigger ${t.tetik} before insert on public\\.${t.tablo} for each row execute function public\\.${t.fonk}\\(\\)`,
    )
    if (!tetikIfadesi.test(m)) ih.push(`tetik-yok:${t.tablo}`)

    const f = fonksiyon(m, t.fonk)
    if (!f) {
      ih.push(`fonksiyon-yok:${t.fonk}`)
      continue
    }
    if (!/\breturns trigger\b/.test(f.baslik)) ih.push(`donus-tipi:${t.fonk}`)
    if (!/\bsecurity invoker\b/.test(f.baslik) || /\bsecurity definer\b/.test(f.baslik)) ih.push(`kip:${t.fonk}`)
    if (!/\bset search_path = ''/.test(f.baslik)) ih.push(`search-path:${t.fonk}`)

    const kilit = /perform pg_catalog\.pg_advisory_xact_lock\((.*?)\);/.exec(f.govde)
    if (!kilit) ih.push(`kilit-yok:${t.fonk}`)
    else {
      kilitAnahtarlari.push(kilit[1] ?? '')
      if (!/new\.user_id/.test(kilit[1] ?? '') || !/pg_catalog\.hashtextextended\(/.test(kilit[1] ?? '')) ih.push(`kilit-anahtari:${t.fonk}`)
      // ⭐KİRACI (kural 12; güvenlik gözden geçiricisi bulgu 3): anahtar kiracı + kullanıcıdır. `coalesce` şart: BEFORE tetikte NOT NULL
      // henüz denetlenmediği için açık NULL kiracı gelebilir; null anahtar `pg_advisory_xact_lock(null)` ile HİÇ kilit almaz (sessiz).
      if (!/'hesap_sinir:' \|\| coalesce\(new\.tenant_id::text, ''\) \|\| ':' \|\| new\.user_id::text/.test(kilit[1] ?? '')) ih.push(`kilit-kiraci:${t.fonk}`)
    }
    const kilitSirasi = f.govde.indexOf('pg_advisory_xact_lock(')
    const sayimSirasi = f.govde.indexOf('count(*)')
    if (sayimSirasi === -1 || !new RegExp(`from public\\.${t.tablo} where user_id = new\\.user_id`).test(f.govde)) ih.push(`sayim-yok:${t.fonk}`)
    // ⭐KİRACI KAPSAMI: sayım `user_id`nin YANINDA `tenant_id` ile de daralır (aynı kullanıcı kimliği başka kiracının tavanını tüketmesin).
    // `=` yeterli: iki tabloda tenant_id NOT NULL (aşağıdaki çapraz bağ testi tabandan ölçer); NOT NULL düşerse `is not distinct from` gerekir.
    if (!new RegExp(`from public\\.${t.tablo} where user_id = new\\.user_id and tenant_id = new\\.tenant_id;`).test(f.govde)) ih.push(`sayim-kiraci:${t.fonk}`)
    if (kilitSirasi !== -1 && sayimSirasi !== -1 && kilitSirasi > sayimSirasi) ih.push(`kilit-sirasi:${t.fonk}`)

    if (!new RegExp(`\\bc_sinir constant integer := ${t.sinir};`).test(f.govde)) ih.push(`sinir-sabiti:${t.fonk}`)
    if (!/\bv_adet >= c_sinir\b/.test(f.govde)) ih.push(`sinir-karsilastirma:${t.fonk}`)
    // Ayırt edilebilir SQLSTATE: PT422. P0001 (genel raise) ve başka kod yok; mesaj kullanıcı verisi taşımaz (yalnız sabit ve c_sinir).
    if (!/raise exception '[^']*'(?:\s*,\s*c_sinir)?\s+using errcode = 'pt422'/.test(f.govde)) ih.push(`sqlstate:${t.fonk}`)
    if (/\bp0001\b/.test(f.govde) || /\bnew\.(?!user_id\b|tenant_id\b)/.test(f.govde)) ih.push(`govde-yabanci:${t.fonk}`)
    if (!/\breturn new;/.test(f.govde)) ih.push(`new-donmuyor:${t.fonk}`)

    if (!new RegExp(`revoke all on function public\\.${t.fonk}\\(\\) from public, anon, authenticated;`).test(m)) ih.push(`revoke:${t.fonk}`)
    if (new RegExp(`\\bgrant\\b[^;]*\\bon function public\\.${t.fonk}\\b`).test(m)) ih.push(`grant-var:${t.fonk}`)
  }
  if (new Set(kilitAnahtarlari).size > 1) ih.push('kilit-anahtari-farkli')

  // ── hız sınırı RPC'si ───────────────────────────────────────────────────────────────────────────
  const r = fonksiyon(m, RPC)
  if (!r) ih.push(`fonksiyon-yok:${RPC}`)
  else {
    if (!/\breturns boolean\b/.test(r.baslik) || !/\blanguage plpgsql\b/.test(r.baslik)) ih.push('rpc-donus')
    if (!/\bsecurity definer\b/.test(r.baslik) || /\bsecurity invoker\b/.test(r.baslik)) ih.push('rpc-kip')
    if (!/\bset search_path = ''/.test(r.baslik)) ih.push('rpc-search-path')
    // FAIL-CLOSED: kimlik yoksa ret; sayaç hata verirse ret; hiçbir yolda sabit "izin" yok; yalnız bump sonucu açıkça true ise izin.
    if (!/v_uid uuid := auth\.uid\(\);/.test(r.govde)) ih.push('rpc-kimlik-kaynagi')
    if (!/if v_uid is null then return false; end if;/.test(r.govde)) ih.push('rpc-kimliksiz-izin')
    const istisna = /exception when others then (.*?) end;/.exec(r.govde)?.[1]
    if (istisna === undefined) ih.push('rpc-istisna-blogu-yok')
    else if (!/\breturn false;/.test(istisna) || /\breturn true\b/.test(istisna)) ih.push('rpc-fail-open')
    if (/\breturn true\b/.test(r.govde)) ih.push('rpc-sabit-izin')
    if (!/return coalesce\(v_izin, false\); end$/.test(r.govde.trim())) ih.push('rpc-son-donus')
    if (!/\bc_limit constant integer := 20;/.test(r.govde) || !/\bc_pencere_sn constant integer := 60;/.test(r.govde)) ih.push('rpc-degerler')
    if (!/from public\.bump_rate_limit\('hesap-yazma:' \|\| pg_catalog\.md5\(v_uid::text\), c_limit, c_pencere_sn\) r/.test(r.govde)) ih.push('rpc-sayac-cagrisi')
    if (!/select r\.allowed into v_izin\b/.test(r.govde)) ih.push('rpc-sonuc-okuma')
    if (/\binsert into\b|\bupdate\b|\bdelete\b/.test(r.govde)) ih.push('rpc-dogrudan-yazim')
  }
  if (!new RegExp(`create or replace function public\\.${RPC}\\(\\)`).test(m)) ih.push('rpc-parametresiz-degil')
  if (!new RegExp(`revoke all on function public\\.${RPC}\\(\\) from public, anon;`).test(m)) ih.push('rpc-revoke')
  if (!new RegExp(`grant execute on function public\\.${RPC}\\(\\) to authenticated;`).test(m)) ih.push('rpc-grant-authenticated')

  // ── yetki ve yüzey (tüm dosya) ──────────────────────────────────────────────────────────────────
  if (/\bgrant\b[^;]*\bto\b[^;]*\b(?:anon|public)\b/.test(m)) ih.push('anon-ya-da-public-grant')
  if (/\bgrant\b[^;]*\bon (?:table|all tables|schema)\b/.test(m)) ih.push('tablo-grant')
  if (/\balter table public\.rate_limits\b/.test(m)) ih.push('rate-limits-degisti')
  if (/\bconcurrently\b/.test(m)) ih.push('concurrently')

  // ── yeni tablo varsa RLS açık olmalı, anon'a grant verilmemeli (bu migration yeni tablo EKLEMEZ; var olan rate_limits yeniden kullanılır) ─
  for (const e of m.matchAll(/create table (?:if not exists )?(public\.[a-z0-9_]+)/g)) {
    const tablo = e[1] ?? ''
    ih.push(`yeni-tablo:${tablo}`)
    if (!new RegExp(`alter table ${tablo.replace('.', '\\.')} enable row level security`).test(m)) ih.push(`yeni-tablo-rls-yok:${tablo}`)
  }

  // ── canlı veriye dokunan dönüşüm yok (üst düzey ifadelerde ve gövdelerde) ───────────────────────
  if (/\b(?:insert into|truncate|delete from)\b|\bupdate [a-z_.]+ set\b/.test(govdesiz(m))) ih.push('veri-donusumu')
  if (/\b(?:insert into|truncate|delete from)\b|\bupdate [a-z_.]+ set\b/.test(TETIKLER.map((t) => fonksiyon(m, t.fonk)?.govde ?? '').join(' '))) ih.push('veri-donusumu-govde')

  // ── idempotent ve atomik ────────────────────────────────────────────────────────────────────────
  if (/\bcreate function\b|\bcreate trigger\b/.test(m)) ih.push('idempotent-degil')
  if ((m.match(/\bbegin;/g) ?? []).length !== 1 || (m.match(/\bcommit;/g) ?? []).length !== 1) ih.push('islem-siniri')
  return ih
}

/** Geri alma notu: ham metinde (yorumda) her nesne için kaldırma satırı. */
function geriAlmaEksikleri(ham: string): string[] {
  const yorumSatirlari = ham
    .split(/\r?\n/)
    .filter((s) => s.trimStart().startsWith('--'))
    .join('\n')
    .toLowerCase()
  const eksik: string[] = []
  // "GERİ ALMA": büyük İ küçültülünce `i` + birleşik nokta olur; `\p{M}?` onu karşılar.
  if (!/geri\p{M}? alma/u.test(yorumSatirlari)) eksik.push('baslik')
  for (const t of TETIKLER) {
    if (!yorumSatirlari.includes(`drop trigger if exists ${t.tetik} on public.${t.tablo}`)) eksik.push(t.tetik)
    if (!yorumSatirlari.includes(`drop function if exists public.${t.fonk}()`)) eksik.push(t.fonk)
  }
  if (!yorumSatirlari.includes(`drop function if exists public.${RPC}()`)) eksik.push(RPC)
  return eksik
}

/** Sabotaj yardımcısı: kalıp GERÇEKTEN eşleşip metni değiştirmezse fırlatır (sessiz "geçti" olmasın). */
function boz(metin: string, kalip: RegExp | string, yerine: string): string {
  const sonuc = metin.replace(kalip, yerine)
  if (sonuc === metin) throw new Error(`sabotaj uygulanmadı: ${String(kalip)}`)
  return sonuc
}

/** Yalnız bir fonksiyonun bölümünde (create or replace function public.<ad>( ... sonraki create or replace / dosya sonu) bozar. */
function bozFonk(metin: string, ad: string, kalip: RegExp | string, yerine: string): string {
  const bas = metin.indexOf(`create or replace function public.${ad}(`)
  if (bas === -1) throw new Error(`fonksiyon yok: ${ad}`)
  const sonrakiAday = metin.indexOf('create or replace', bas + 10)
  const son = sonrakiAday === -1 ? metin.length : sonrakiAday
  const bolum = metin.slice(bas, son)
  return metin.slice(0, bas) + boz(bolum, kalip, yerine) + metin.slice(son)
}

/** Taban metninde `tablo`nun CREATE TABLE gövdesi `tenant_id uuid ... NOT NULL` taşıyor mu (`[^;]*?` tabloyu aşıp başkasının kolonunu yakalamaz). */
function tenantNotNull(taban: string, tablo: string): boolean {
  return new RegExp(`CREATE TABLE IF NOT EXISTS "public"\\."${tablo}" \\([^;]*?"tenant_id" "uuid" DEFAULT '[0-9a-f-]{36}'::"uuid" NOT NULL`).test(taban)
}

const dosyalar = fs.readdirSync(MIG_DIZIN).filter((a) => a.endsWith('.sql')).sort()
const ADAY = dosyalar.filter((a) => DOSYA_DESENI.test(a))
const DOSYA = ADAY[0]
const HAM = DOSYA === undefined ? '' : fs.readFileSync(path.join(MIG_DIZIN, DOSYA), 'utf8')
const SQL = sadelestir(HAM)

describe('INV-HESAP-SINIR-1 · migration dosyası ve damga', () => {
  it('BOŞLUK MUHAFIZI — tek migration dosyası bulundu, boş değil, zincir gerçekten okunuyor', () => {
    expect(dosyalar.length, 'migration okunamadi').toBeGreaterThan(50)
    expect(ADAY, 'hesap_sinir_ve_hiz migration dosyasi bulunamadi ya da birden fazla').toHaveLength(1)
    expect(SQL.length, 'migration bos').toBeGreaterThan(1000)
  })

  it('⭐damga 14 hane, geçerli takvim zamanı, STS-28 öncesi en yeni migration\'dan BÜYÜK, yuvarlak saat değil, zincirde tek', () => {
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
    expect(damga > ONCEKI_EN_YENI_DAMGA, `damga ${damga} STS-28 oncesi en yeni ${ONCEKI_EN_YENI_DAMGA} den buyuk olmali`).toBe(true)
    // Yuvarlak saat (HH0000) iki kez çakıştı (08-16); gerçek saat kullanılır.
    expect(dk === 0 && sn === 0, `yuvarlak damga ${damga}`).toBe(false)
    const ayniDamga = dosyalar.filter((a) => a.slice(0, 14) === damga)
    expect(ayniDamga, 'ayni damgali baska migration').toEqual([DOSYA])
  })
})

describe('INV-HESAP-SINIR-1 · gerçek migration temiz', () => {
  it('⭐tüm dedektörler boş döner (iki tetik, kipler, kilit, sabitler, SQLSTATE, fail-closed RPC, yetkiler, veri dönüşümü yok)', () => {
    expect(denetle(HAM)).toEqual([])
  })

  it('⭐geri alma notu: her tetik ve fonksiyon için kaldırma satırı yorumda yazılı', () => {
    expect(geriAlmaEksikleri(HAM)).toEqual([])
  })

  it('⭐SQLSTATE migration\'da BÜYÜK harfle yazılı: plpgsql küçük harfli beş karakteri kod değil koşul adı sanır ve migration düşer', () => {
    expect((yorumsuz(HAM).match(/errcode = 'PT422'/g) ?? []).length).toBe(2)
    expect(yorumsuz(HAM)).not.toMatch(/errcode = 'pt422'/)
  })

  it('denetle() ham ve sadeleşmiş metinde aynı sonucu verir (CRLF ve yorum güvenli)', () => {
    expect(denetle(HAM.replace(/\r?\n/g, '\r\n'))).toEqual([])
    expect(denetle(SQL)).toEqual([])
  })

  it('yorum sıyırıcı dizgeleri tanır: dizge içindeki `--` yorum sayılmaz; yorumdaki kod görünmez', () => {
    expect(sadelestir("select 'a--b' -- yorum\n from x")).toBe("select 'a--b' from x")
    expect(sadelestir('/* revoke all */ select 1')).toBe('select 1')
    expect(sadelestir("select 'it''s -- not' as x -- gercek yorum")).toBe("select 'it''s -- not' as x")
  })
})

describe('INV-HESAP-SINIR-1 · SQLSTATE ve RPC adı servis katmanıyla birebir aynı (çapraz bağ)', () => {
  it('⭐ortak.ts SINIR_ASILDI_SQLSTATE = iki tetiğin errcode değeri (PT422)', () => {
    const kod = /export const SINIR_ASILDI_SQLSTATE = '([A-Z0-9]{5})'/.exec(fs.readFileSync(ORTAK_TS, 'utf8'))?.[1]
    expect(kod, 'ortak.ts SINIR_ASILDI_SQLSTATE bulunamadi').toBeDefined()
    for (const t of TETIKLER) {
      const govde = fonksiyon(SQL, t.fonk)?.govde ?? ''
      expect(govde, `${t.fonk} errcode`).toContain(`using errcode = '${(kod ?? '').toLowerCase()}'`)
    }
    // PT öneki: PostgREST HTTP durumunu koddan okur (PT422 → 422); P0001 genel raise kodudur ve ayırt etmez.
    expect(kod).toBe('PT422')
  })

  it('⭐hiz-siniri.ts HIZ_SINIRI_RPC = migration\'daki fonksiyon adı; çağrı argümansız (fonksiyon parametresiz)', () => {
    const ad = /export const HIZ_SINIRI_RPC = '([a-z_]+)'/.exec(fs.readFileSync(HIZ_TS, 'utf8'))?.[1]
    expect(ad).toBe(RPC)
    expect(SQL).toContain(`create or replace function public.${RPC}()`)
  })

  it('⭐neden SECURITY DEFINER: bump_rate_limit ve rate_limits oturumlu istemciye KAPALI (20261212040000), RLS açık; sayaç dönüşü allowed taşır', () => {
    const on = sadelestir(fs.readFileSync(path.join(MIG_DIZIN, '20261212040000_erp0_iletisim_formu_siniri.sql'), 'utf8'))
    expect(on).toContain('revoke all on table public.rate_limits from anon, authenticated;')
    expect(on).toContain('revoke execute on function public.bump_rate_limit(text, integer, integer) from public, anon, authenticated;')
    const taban = fs.readFileSync(TABAN, 'utf8')
    expect(taban).toMatch(/ALTER TABLE "public"\."rate_limits" ENABLE ROW LEVEL SECURITY/)
    expect(taban).toMatch(/CREATE OR REPLACE FUNCTION "public"\."bump_rate_limit"\("p_key" "text", "p_limit" integer, "p_window_seconds" integer\) RETURNS TABLE\("allowed" boolean/)
    expect(taban).toMatch(/CREATE TABLE IF NOT EXISTS "public"\."user_addresses" \([^;]*?"user_id" "uuid" NOT NULL/)
    expect(taban).toMatch(/CREATE TABLE IF NOT EXISTS "public"\."user_invoice_profiles" \([^;]*?"user_id" "uuid" NOT NULL/)
  })

  it('⭐tenant_id iki tabloda NOT NULL (sayımdaki `tenant_id = new.tenant_id` null güvenli sayılır); NOT NULL düşerse bu kırmızı olur ve `is not distinct from` gerekir', () => {
    const taban = fs.readFileSync(TABAN, 'utf8')
    for (const t of TETIKLER) {
      expect(tenantNotNull(taban, t.tablo), `${t.tablo} tenant_id NOT NULL degil`).toBe(true)
      // negatif çapa: NOT NULL düşmüş taban metni dedektörde KIRMIZI verir
      expect(tenantNotNull(boz(taban, new RegExp(`("public"\\."${t.tablo}" \\([^;]*?"tenant_id" "uuid" DEFAULT '[0-9a-f-]{36}'::"uuid") NOT NULL`), '$1'), t.tablo)).toBe(false)
    }
  })

  it('⭐zincirde başka bir migration RPC\'yi anon/public\'e AÇMAZ ve rate_limits RLS\'ini kapatmaz (geri kaçma)', () => {
    for (const a of dosyalar) {
      const s = sadelestir(fs.readFileSync(path.join(MIG_DIZIN, a), 'utf8'))
      expect(new RegExp(`\\bgrant\\b[^;]*\\bon function (?:public\\.)?${RPC}\\b[^;]*\\bto\\b[^;]*\\b(?:anon|public)\\b`).test(s), `${a}: RPC anon/public grant`).toBe(false)
      expect(/\balter table (?:public\.)?rate_limits (?:disable|no force) row level security\b/.test(s), `${a}: rate_limits RLS kapandi`).toBe(false)
    }
  })
})

describe('INV-HESAP-SINIR-1 · sabotaj: her dedektör bilerek bozulunca KIRMIZI (negatif çapa)', () => {
  const sabotajlar: Array<[string, (s: string) => string, string]> = [
    ['adres tetiği SECURITY DEFINER yapıldı', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', 'security invoker', 'security definer'), 'kip:user_addresses_sinir_kontrol'],
    ['fatura tetiği SECURITY DEFINER yapıldı', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', 'security invoker', 'security definer'), 'kip:user_invoice_profiles_sinir_kontrol'],
    ["adres tetiğinde search_path boş değil", (s) => bozFonk(s, 'user_addresses_sinir_kontrol', "set search_path = ''", "set search_path = 'public'"), 'search-path:user_addresses_sinir_kontrol'],
    ['danışma kilidi söküldü (eşzamanlı eklemede aşım)', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', /perform pg_catalog\.pg_advisory_xact_lock\(.*?\);/, ''), 'kilit-yok:user_addresses_sinir_kontrol'],
    ['kilit anahtarı kullanıcıdan bağımsız sabit yapıldı', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', /pg_advisory_xact_lock\(.*?\);/, "pg_advisory_xact_lock(1);"), 'kilit-anahtari:user_invoice_profiles_sinir_kontrol'],
    ['iki tablo farklı kilit anahtarı kullanıyor (kilit sırası ölümcül kilitlenmesi)', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', "'hesap_sinir:'", "'fatura_sinir:'"), 'kilit-anahtari-farkli'],
    ['adres sınırı 50 → 500', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', 'c_sinir constant integer := 50;', 'c_sinir constant integer := 500;'), 'sinir-sabiti:user_addresses_sinir_kontrol'],
    ['fatura sınırı 20 → 200', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', 'c_sinir constant integer := 20;', 'c_sinir constant integer := 200;'), 'sinir-sabiti:user_invoice_profiles_sinir_kontrol'],
    ['karşılaştırma >= yerine > (sınır +1 aşılır)', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', 'v_adet >= c_sinir', 'v_adet > c_sinir'), 'sinir-karsilastirma:user_addresses_sinir_kontrol'],
    ['SQLSTATE PT422 yerine genel P0001', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', "errcode = 'pt422'", "errcode = 'p0001'"), 'sqlstate:user_addresses_sinir_kontrol'],
    ['sayım başka kullanıcıyı da sayar', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', 'where user_id = new.user_id', 'where user_id is not null'), 'sayim-yok:user_invoice_profiles_sinir_kontrol'],
    ['adres sayımından kiracı koşulu söküldü (başka kiracının satırları da sayılır)', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', ' and tenant_id = new.tenant_id', ''), 'sayim-kiraci:user_addresses_sinir_kontrol'],
    ['fatura sayımından kiracı koşulu söküldü', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', ' and tenant_id = new.tenant_id', ''), 'sayim-kiraci:user_invoice_profiles_sinir_kontrol'],
    ['sayımdaki kiracı koşulu başka alana bağlandı', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', 'tenant_id = new.tenant_id', 'tenant_id = new.user_id'), 'sayim-kiraci:user_addresses_sinir_kontrol'],
    ['adres kilit anahtarından kiracı çıkarıldı', (s) => bozFonk(s, 'user_addresses_sinir_kontrol', "coalesce(new.tenant_id::text, '') || ':' || ", ''), 'kilit-kiraci:user_addresses_sinir_kontrol'],
    ['fatura kilit anahtarından kiracı çıkarıldı', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', "coalesce(new.tenant_id::text, '') || ':' || ", ''), 'kilit-kiraci:user_invoice_profiles_sinir_kontrol'],
    ['kilit anahtarında coalesce yok (kiracı NULL gelirse anahtar NULL olur, kilit hiç alınmaz)', (s) => bozFonk(s, 'user_invoice_profiles_sinir_kontrol', "coalesce(new.tenant_id::text, '')", 'new.tenant_id::text'), 'kilit-kiraci:user_invoice_profiles_sinir_kontrol'],
    ['adres tetiği kaldırıldı', (s) => boz(s, /create or replace trigger trg_user_addresses_sinir before insert on public\.user_addresses for each row execute function public\.user_addresses_sinir_kontrol\(\);/, ''), 'tetik-yok:user_addresses'],
    ['fatura tetiği BEFORE yerine AFTER', (s) => boz(s, 'trg_user_invoice_profiles_sinir before insert', 'trg_user_invoice_profiles_sinir after insert'), 'tetik-yok:user_invoice_profiles'],
    ['tetik fonksiyonunda REVOKE düştü', (s) => boz(s, 'revoke all on function public.user_addresses_sinir_kontrol() from public, anon, authenticated;', ''), 'revoke:user_addresses_sinir_kontrol'],
    ['RPC istisna bloğu izin veriyor (fail-open)', (s) => bozFonk(s, RPC, /(exception when others then[^;]*;(?:[^;]*sqlstate;)?)\s*return false;/, '$1 return true;'), 'rpc-fail-open'],
    ['RPC kimliksiz çağrıya izin veriyor', (s) => bozFonk(s, RPC, 'if v_uid is null then return false; end if;', 'if v_uid is null then return true; end if;'), 'rpc-kimliksiz-izin'],
    ['RPC istisna bloğu söküldü (hata istemciye yayılır, kontrol dışı)', (s) => bozFonk(s, RPC, /exception when others then.*?return false; end;/, 'end;'), 'rpc-istisna-blogu-yok'],
    ['RPC SECURITY INVOKER (rate_limits yazılamaz, her çağrı hata)', (s) => bozFonk(s, RPC, 'security definer', 'security invoker'), 'rpc-kip'],
    ['RPC kimliği parametreden alıyor (taklit)', (s) => bozFonk(s, RPC, 'v_uid uuid := auth.uid();', 'v_uid uuid := null;'), 'rpc-kimlik-kaynagi'],
    ['RPC sayaç anahtarında ham kimlik (kişisel veri)', (s) => bozFonk(s, RPC, 'pg_catalog.md5(v_uid::text)', 'v_uid::text'), 'rpc-sayac-cagrisi'],
    ['RPC limiti 20 → 2000', (s) => bozFonk(s, RPC, 'c_limit constant integer := 20;', 'c_limit constant integer := 2000;'), 'rpc-degerler'],
    ['anon RPC çağırabiliyor', (s) => `${s} grant execute on function public.${RPC}() to anon;`, 'anon-ya-da-public-grant'],
    ['RPC REVOKE düştü', (s) => boz(s, new RegExp(`revoke all on function public\\.${RPC}\\(\\) from public, anon;`), ''), 'rpc-revoke'],
    ['RPC authenticated\'a açık değil', (s) => boz(s, new RegExp(`grant execute on function public\\.${RPC}\\(\\) to authenticated;`), ''), 'rpc-grant-authenticated'],
    ['rate_limits tablosuna grant eklendi', (s) => `${s} grant insert on table public.rate_limits to authenticated;`, 'tablo-grant'],
    ['yeni tablo RLS\'siz eklendi', (s) => `${s} create table public.hesap_sayac (k text);`, 'yeni-tablo-rls-yok:public.hesap_sayac'],
    ['canlı veriye dokunan dönüşüm eklendi', (s) => `${s} update public.user_addresses set label = null;`, 'veri-donusumu'],
    ['idempotent olmayan create trigger', (s) => boz(s, 'create or replace trigger trg_user_addresses_sinir', 'create trigger trg_user_addresses_sinir'), 'idempotent-degil'],
    ['CONCURRENTLY eklendi (işlem içinde çalışmaz)', (s) => `${s} create index concurrently x on public.user_addresses (user_id);`, 'concurrently'],
    ['COMMIT düştü (işlem sınırı)', (s) => boz(s, /\bcommit;/, ''), 'islem-siniri'],
  ]

  it.each(sabotajlar)('%s → KIRMIZI', (_ad, boz1, etiket) => {
    const bozuk = boz1(SQL)
    expect(bozuk).not.toBe(SQL)
    expect(denetle(bozuk), 'bozuk metinde beklenen etiket yok').toContain(etiket)
  })

  it('⭐sabotajların hiçbiri temiz metni bozmadan geçmez: gerçek metin hâlâ temiz (fikstür kaynağı değişmedi)', () => {
    expect(denetle(SQL)).toEqual([])
  })

  it('geri alma dedektörü gerçekten yakalar: kaldırma satırı silinirse eksik listelenir', () => {
    const bozuk = boz(HAM.replace(/\r\n/g, '\n'), /^--.*drop trigger if exists trg_user_addresses_sinir on public\.user_addresses.*$/im, '--')
    expect(geriAlmaEksikleri(bozuk)).toContain('trg_user_addresses_sinir')
  })
})
