// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-STS86-P1-MIGRATION-1 · STS-86 P1: misafir sepet + katalog kalemi migration'ının METNİ.
 *
 * Bu dosya migration ve geri alma betiğinin YAZILI sözleşmesini okur (davranış `sts86-misafir-sepet-pg.test.ts` içinde gerçek Postgres'te ölçülür).
 * Plan: docs/plans/misafir-sepet-dogrulama-sts86-2026-12-24.md (v7) §2 "P1 PR'ına girenler" (Y1-Y5, M5) ve §4. OPS eki: ONAY (yasal_onay_kaydi, on_bilgi_kopyasi).
 *
 * Her şartın adıyla kimlenebilen testi vardır: Y1, Y2, Y3, Y4, Y5, M5, ONAY. Test adındaki "(metin)" bu dosyanın metin kolu olduğunu söyler;
 * aynı etiketin DAVRANIŞ kolu PG dosyasındadır ve PG yokken ATLANIR (atlanmış kol YEŞİL DEĞİLDİR).
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261224230000'
const MIG_AD = `${DAMGA}_sts86_misafir_sepet_katalog_kalem.sql`
const GERI_AD = `${DAMGA}_sts86_misafir_sepet_katalog_kalem.geri-al.sql`
const MIG_YOL = path.join(KOK, 'supabase/migrations', MIG_AD)
const GERI_YOL = path.join(KOK, 'scripts/db/geri-alma', GERI_AD)
const TABAN_YOL = path.join(KOK, 'supabase/baselines/2026-12-24_public_schema.sql')

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

/** Satır yorumlarını sıyırır (CRLF sonrası; dizge içindeki -- bu migration'da yoktur, test aşağıda bunu da sınar). */
function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '')
}

const HAM = lf(MIG_YOL)
const SQL = yorumsuz(HAM)
const SQL_KUCUK = SQL.toLowerCase().replace(/\s+/g, ' ')
const GERI_HAM = lf(GERI_YOL)
const GERI = yorumsuz(GERI_HAM)
const GERI_KUCUK = GERI.toLowerCase().replace(/\s+/g, ' ')
const TABAN = lf(TABAN_YOL)

/** Bir `create or replace function public.<ad>(...)` ifadesinin tamamını ($f$ ... $f$) döndürür. */
function islevGovdesi(sql: string, ad: string): string {
  const bas = sql.indexOf(`create or replace function public.${ad}(`)
  if (bas < 0) throw new Error(`işlev bulunamadı: ${ad}`)
  const a = sql.indexOf('$f$', bas)
  const b = sql.indexOf('$f$', a + 3)
  if (a < 0 || b < 0) throw new Error(`işlev gövdesi kapanmıyor: ${ad}`)
  return sql.slice(bas, b + 3)
}

/** Tablo oluşturma ifadesinin gövdesi (kolon ve kısıt listesi). */
function tabloGovdesi(sql: string, tablo: string): string {
  const bas = sql.indexOf(`create table if not exists public.${tablo} (`)
  if (bas < 0) throw new Error(`tablo bulunamadı: ${tablo}`)
  const bit = sql.indexOf('\n);', bas)
  return sql.slice(bas, bit + 3)
}

const YENI_ISLEVLER = [
  'misafir_kurus',
  'misafir_kargo_kurus_ayir',
  'vitrin_fiyat_kiraci',
  'vitrin_fiyat',
  'misafir_siparis_olustur',
  'misafir_sepet_temizle',
  'misafir_siparis_anonimlestir',
] as const

describe('INV-STS86-P1-MIGRATION-1 · dosya, işlem ve genel kurallar (metin)', () => {
  it('dosya adı 14 hane damga + sts86 adı; aynı damgalı geri alma betiği var', () => {
    expect(MIG_AD).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/)
    expect(fs.existsSync(MIG_YOL)).toBe(true)
    expect(fs.existsSync(GERI_YOL)).toBe(true)
    // yuvarlak 120000 çakışması (08-16) geri gelmesin: damga gerçek bir saat ve yuvarlak ... 0000 olsa da başka migration ile aynı olamaz
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(DAMGA))
    expect(ayni).toEqual([MIG_AD])
  })

  it('timeout ayarları begin den ÖNCE, tek begin ve tek commit', () => {
    const i = SQL_KUCUK.indexOf("set lock_timeout = '5s'")
    const j = SQL_KUCUK.indexOf("set statement_timeout = '60s'")
    const b = SQL_KUCUK.indexOf('begin;')
    expect(i).toBeGreaterThanOrEqual(0)
    expect(j).toBeGreaterThan(i)
    expect(b).toBeGreaterThan(j)
    expect(SQL_KUCUK.match(/\bbegin;/g)).toHaveLength(1)
    expect(SQL_KUCUK.match(/\bcommit;/g)).toHaveLength(1)
    expect(SQL_KUCUK.trim().endsWith('commit;')).toBe(true)
  })

  it('migration yorum dışında dizge içi -- ya da /* içermez (yorum sıyırma güvenli)', () => {
    for (const m of SQL.matchAll(/'((?:[^']|'')*)'/g)) {
      expect(m[1], `dizge: ${m[1].slice(0, 60)}`).not.toMatch(/--|\/\*/)
    }
  })

  it('CHECK ve FK kısıtları NOT VALID eklenir; VALIDATE ayrı ifadelerle do bloğunun DIŞINDA', () => {
    const doBlok = /do \$c\$[\s\S]*?\$c\$;/i.exec(SQL)
    expect(doBlok, 'kısıt do bloğu').not.toBeNull()
    const blok = doBlok![0].toLowerCase()
    const kisitlar = [
      'venthub_orders_sahip_ck',
      'venthub_orders_kargo_tutari_ck',
      'venthub_orders_yasal_onay_kaydi_ck',
      'venthub_orders_misafir_sepet_fk',
      'venthub_order_items_kaynak_ck',
      'venthub_order_items_katalog_model_fk',
    ]
    for (const k of kisitlar) {
      expect(blok, `${k} add constraint`).toContain(`add constraint ${k}`)
      const kisit = new RegExp(`add constraint ${k}[\\s\\S]*?;`).exec(blok)![0]
      expect(kisit, `${k} not valid`).toMatch(/not valid;$/)
      expect(blok, `${k} blok içinde validate edilmez`).not.toMatch(new RegExp(`validate constraint ${k}`))
      expect(SQL_KUCUK.replace(blok, ''), `${k} validate (blok dışı)`).toMatch(new RegExp(`alter table public\\.venthub_order(s|_items) validate constraint ${k};`))
    }
  })

  it('her yeni işlev: açık revoke ... from public, anon, authenticated; DEFINER işlevlerde sabit search_path', () => {
    for (const ad of YENI_ISLEVLER) {
      expect(SQL_KUCUK, `${ad} revoke`).toMatch(new RegExp(`revoke all on function public\\.${ad}\\([^)]*\\) from public, anon, authenticated`))
      const govde = islevGovdesi(SQL, ad).toLowerCase()
      expect(govde, `${ad} search_path`).toMatch(/set search_path\s*=\s*''/)
    }
    // yeni DEFINER işlevler
    for (const ad of ['vitrin_fiyat_kiraci', 'vitrin_fiyat', 'misafir_siparis_olustur', 'misafir_sepet_temizle', 'misafir_siparis_anonimlestir'] as const) {
      expect(islevGovdesi(SQL, ad).toLowerCase(), `${ad} security definer`).toContain('security definer')
    }
  })

  it('grant yüzeyi: yalnız vitrin_fiyat anon a açık (kasıtlı, gerekçeli); oturumlu RPC ler authenticated e AÇILMAZ', () => {
    expect(SQL_KUCUK).toMatch(/grant execute on function public\.vitrin_fiyat\(uuid\[\]\) to anon, authenticated, service_role;/)
    expect(HAM).toMatch(/KASITLI: vitrin okuması/)
    for (const ad of ['misafir_siparis_olustur', 'misafir_sepet_temizle', 'misafir_kurus', 'misafir_kargo_kurus_ayir', 'misafir_siparis_anonimlestir']) {
      const g = new RegExp(`grant execute on function public\\.${ad}\\([^)]*\\) to ([a-z_, ]+);`).exec(SQL_KUCUK)
      expect(g, `${ad} grant`).not.toBeNull()
      expect(g![1].trim(), `${ad} yalnız service_role`).toBe('service_role')
    }
    expect(SQL_KUCUK).toMatch(/revoke all on function public\.vitrin_fiyat_kiraci\(uuid, uuid\[\]\) from public, anon, authenticated, service_role;/)
    expect(SQL_KUCUK).not.toMatch(/grant execute on function public\.vitrin_fiyat_kiraci/)
  })

  it('eski legal_consents kolonuna dokunulmaz', () => {
    // açıklama metni (comment on ...) adı anabilir; DDL ve yazma yolu anmaz
    expect(SQL_KUCUK).not.toMatch(/(add|drop|alter) column[^;]*legal_consents/)
    // yazma yolu (sipariş oluşturma) anmaz; YALNIZ iki anonimleştirme işlevi legal_consents'i NULL'lar (O4: istemcinin serbest JSON'u)
    expect(SQL_KUCUK.match(/legal_consents\s*=\s*[^,\s]+/g) ?? []).toEqual(['legal_consents = null', 'legal_consents = null'])
    for (const ad of ['anonymize_user_personal_data', 'misafir_siparis_anonimlestir'] as const) {
      expect(islevGovdesi(SQL, ad).toLowerCase()).toMatch(/legal_consents\s*=\s*null/)
    }
    expect(islevGovdesi(SQL, 'misafir_siparis_olustur').toLowerCase()).not.toContain('legal_consents')
    expect(GERI_KUCUK).not.toContain('legal_consents')
  })

  it('yeni kolon adları tabanda YOK (çakışma yok) ve yeni kısıt adları tabanda YOK', () => {
    const kolonlar = ['misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at', 'form_kilidi_at', 'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi']
    const orders = /CREATE TABLE IF NOT EXISTS "public"\."venthub_orders" \([\s\S]*?\n\);/.exec(TABAN)![0]
    // Taban migration'dan ÖNCE alınmışsa kolonlar yok; migration canlıya inip taban yenilendikten sonra (24 Aralık
    // üçüncü tazeleme) kolonlar tabanda VARDIR ve beklenen durum tersine döner. İkisi de ölçülür.
    const tabanMigrationSonrasi = TABAN.includes('misafir_sepet')
    for (const k of kolonlar) {
      if (tabanMigrationSonrasi) expect(orders, `taban venthub_orders.${k} (migration sonrası taban)`).toContain(`"${k}"`)
      else expect(orders, `taban venthub_orders.${k}`).not.toContain(`"${k}"`)
      expect(SQL_KUCUK, `migration venthub_orders.${k}`).toContain(`add column if not exists ${k} `)
    }
    if (tabanMigrationSonrasi) {
      expect(TABAN).toContain('"vitrin_fiyat"')
    } else {
      expect(TABAN).not.toContain('misafir_sepet')
      expect(TABAN).not.toContain('"vitrin_fiyat"')
    }
  })

  it('pg_cron: guard li zamanlama, ad ve günlük; kurulu uzantıda oluşmazsa DÜŞER', () => {
    expect(SQL_KUCUK).toContain("cron.schedule('misafir-sepet-temizle', '41 3 * * *', 'select public.misafir_sepet_temizle()')")
    expect(SQL_KUCUK).toContain("raise exception 'durdu: [sts-86] cron.job kaydi olusmadi")
    expect(SQL_KUCUK).not.toContain('create extension')
  })
})

describe('INV-STS86-P1-MIGRATION-1 · misafir_sepet tablosu (metin)', () => {
  const T = tabloGovdesi(SQL, 'misafir_sepet').toLowerCase()

  it('plan §4 kolon listesi tam: aynı adlar, tek yerde', () => {
    const beklenen = [
      'id', 'tenant_id', 'belirtec_ozeti', 'sir_surumu', 'istek_anahtari', 'govde_ozeti', 'durum', 'son_kullanma', 'kalemler',
      'ara_toplam_net_kurus', 'kdv_kurus', 'kargo_kurus', 'kargo_kdv_kurus', 'genel_toplam_kurus', 'para_birimi', 'teslim_yontemi',
      'istemci_ozeti', 'siparis_id', 'kullanildi_at', 'created_at', 'updated_at',
    ]
    const bulunan = [...T.matchAll(/^\s{2}([a-z_]+)\s+(?:uuid|text|integer|timestamptz|jsonb|bigint)\b/gm)].map((m) => m[1])
    expect(bulunan).toEqual(beklenen)
    expect(T).toMatch(/kargo_kdv_kurus\s+bigint not null default 0/)
    expect(T).not.toContain('kargo_kdv_orani')
  })

  it('kısıtlar: UNIQUE (tenant_id, istek_anahtari), UNIQUE (tenant_id, belirtec_ozeti), toplam CHECK, kullanildi CHECK, kalem 1-50, hex64 özetler', () => {
    expect(T).toContain('unique (tenant_id, istek_anahtari)')
    expect(T).toContain('unique (tenant_id, belirtec_ozeti)')
    expect(T).toContain('check (genel_toplam_kurus = ara_toplam_net_kurus + kdv_kurus + kargo_kurus)')
    expect(T).toContain("check (durum <> 'kullanildi' or (kullanildi_at is not null and siparis_id is not null))")
    expect(T).toContain('jsonb_array_length(kalemler) between 1 and 50')
    expect(T).toContain("durum in ('hazir', 'kullanildi', 'iptal')")
    expect(T).toMatch(/belirtec_ozeti ~ '\^\[0-9a-f\]\{64\}\$'/)
    expect(T).toMatch(/govde_ozeti ~ '\^\[0-9a-f\]\{64\}\$'/)
    expect(T).toContain('ara_toplam_net_kurus >= 0 and kdv_kurus >= 0 and kargo_kurus >= 0 and kargo_kdv_kurus >= 0 and genel_toplam_kurus >= 0')
  })

  it('RLS açık, politika YOK, anon/authenticated tüm hak revoke, yalnız service_role', () => {
    expect(SQL_KUCUK).toContain('alter table public.misafir_sepet enable row level security;')
    expect(SQL_KUCUK).not.toMatch(/create policy [a-z_]+ on public\.misafir_sepet/)
    expect(SQL_KUCUK).toContain('revoke all on table public.misafir_sepet from public, anon, authenticated;')
    expect(SQL_KUCUK).toContain('grant select, insert, update, delete on table public.misafir_sepet to service_role;')
    expect(SQL_KUCUK).not.toMatch(/grant [a-z, ]+ on table public\.misafir_sepet to [a-z, ]*(anon|authenticated)/)
  })
})

describe('INV-STS86-P1-MIGRATION-1 · plan şartları Y1-Y5, M5, ONAY (metin)', () => {
  it('Y1: stok düşümü product_id NULL kalemi failed_products a yazar; imza ve ACL korunur; restore e dokunulmaz (metin)', () => {
    const govde = islevGovdesi(SQL, 'process_order_stock_reduction').toLowerCase().replace(/\s+/g, ' ')
    expect(govde).toContain('oi.product_id is null')
    expect(govde).toContain("v_failed_products := v_katalog_kalemleri")
    expect(govde).toContain("'success', (array_length(v_failed_products, 1) is null)")
    // eski sipariş: idempotent dal katalog kalemi yokken eski zarfla birebir aynı
    expect(govde).toContain("'success', true, 'message', 'stock already reduced for this order', 'processed_count', 0, 'order_id', p_order_id")
    expect(SQL_KUCUK).toContain('revoke all on function public.process_order_stock_reduction(text) from public, anon, authenticated;')
    expect(SQL_KUCUK).toContain('grant execute on function public.process_order_stock_reduction(text) to service_role;')
    expect(SQL_KUCUK).not.toContain('process_order_stock_restore')
    expect(HAM).toMatch(/process_order_stock_restore DEĞİŞMEZ/)
  })

  it('Y2: vitrin_fiyat sözleşmesi: p_model_idleri uuid[], en çok 100, yalnız TRY + standart + aktif/geçerli, satis_kipi_oku, kiracı (metin)', () => {
    const cekirdek = islevGovdesi(SQL, 'vitrin_fiyat_kiraci').toLowerCase().replace(/\s+/g, ' ')
    expect(SQL_KUCUK).toContain('create or replace function public.vitrin_fiyat(p_model_idleri uuid[])')
    expect(SQL_KUCUK).toContain('returns table (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)')
    expect(cekirdek).toContain('cardinality(p_model_idleri) > 100')
    expect(cekirdek).toContain('public.satis_kipi_oku()')
    expect(cekirdek).toContain("f.para_birimi = 'try'")
    expect(cekirdek).toContain("l.kod = 'standart'")
    expect(cekirdek).toContain('l.aktif')
    expect(cekirdek).toContain('m.teklif_modu = false')
    expect(cekirdek).toContain("m.durum = 'yayinda'")
    expect(cekirdek).toContain('m.tenant_id = p_tenant_id')
    expect(cekirdek).toContain('distinct on (m.id)')
    const sarmal = islevGovdesi(SQL, 'vitrin_fiyat').toLowerCase().replace(/\s+/g, ' ')
    expect(sarmal).toContain('public.jwt_tenant_id()')
    expect(HAM).toMatch(/GÖMÜLÜ VARSAYILAN kiracıya düşer/)
    expect(HAM).toMatch(/oturumlu dal da STANDART liste/)
    // yardımcı çekirdeğe hiçbir istemci rolü ve service_role EXECUTE alamaz
    expect(SQL_KUCUK).toContain('revoke all on function public.vitrin_fiyat_kiraci(uuid, uuid[]) from public, anon, authenticated, service_role;')
  })

  it('Y3: misafir_siparis_olustur kalemin NOT NULL kolonlarını ve snapshot alanlarını doldurur; baz şemadan türetilmiş liste (metin)', () => {
    const kalemTablo = /CREATE TABLE IF NOT EXISTS "public"\."venthub_order_items" \([\s\S]*?\n\);/.exec(TABAN)![0]
    const zorunlu = [...kalemTablo.matchAll(/^\s+"([a-z_]+)" [^\n]*?NOT NULL,?$/gm)]
      .filter((m) => !/DEFAULT/.test(m[0]) && m[1] !== 'product_id')
      .map((m) => m[1])
    expect(zorunlu.length).toBeGreaterThanOrEqual(9)
    const ekle = /insert into public\.venthub_order_items \(([\s\S]*?)\)\s*select/i.exec(SQL)
    expect(ekle, 'kalem insert').not.toBeNull()
    const yazilan = ekle![1].split(',').map((s) => s.trim())
    for (const k of zorunlu) expect(yazilan, `kalem kolonu ${k}`).toContain(k)
    for (const k of ['price_at_time', 'price_list_id_snapshot', 'unit_price_snapshot', 'product_name_snapshot', 'product_sku_snapshot', 'tax_rate_snapshot', 'product_snapshot', 'display_currency', 'display_rate', 'rate_effective_date', 'katalog_model_id', 'product_id']) {
      expect(yazilan, `snapshot kolonu ${k}`).toContain(k)
    }
    // unit_price BRÜT: kalemin birim brüt kuruşundan türer
    expect(SQL_KUCUK).toContain('k.birim_brut_kurus / 100.0, k.adet, (k.birim_brut_kurus * k.adet) / 100.0')
    // product_snapshot jsonb ZATEN VAR: kolon eklenmez
    expect(SQL_KUCUK).not.toMatch(/add column (if not exists )?product_snapshot/)
  })

  it('Y4: önce NULL/eksik satır (URUN_SATILAMAZ), sonra IS DISTINCT FROM (FIYAT_DEGISTI), tek kuruş kuralı, en sonda stok (metin)', () => {
    const govde = islevGovdesi(SQL, 'misafir_siparis_olustur').toLowerCase().replace(/\s+/g, ' ')
    const iUrun = govde.indexOf("raise exception 'urun_satilamaz'")
    const iFiyat = govde.indexOf("raise exception 'fiyat_degisti'")
    const iStok = govde.indexOf("raise exception 'stok_yetersiz'")
    const iYaz = govde.indexOf('insert into public.venthub_orders')
    expect(iUrun).toBeGreaterThan(0)
    expect(iFiyat).toBeGreaterThan(iUrun)
    expect(iStok).toBeGreaterThan(iFiyat)
    expect(iYaz).toBeGreaterThan(iStok)
    expect(govde).toContain('public.misafir_kurus(t.net) is distinct from k.birim_net_kurus')
    expect(govde).toContain('public.misafir_kurus(t.brut) is distinct from k.birim_brut_kurus')
    expect(govde).toContain('t.kdv_orani is distinct from k.kdv_orani')
    expect(islevGovdesi(SQL, 'misafir_kurus').toLowerCase()).toContain('round(p_tutar * 100)::bigint')
  })

  it('Y4/B7: sepet FOR UPDATE ile kilitlenir; her ret RAISE; sepet_id UNIQUE ihlali SEPET_KULLANILDI olur; sahipsiz sipariş yazılmaz (metin)', () => {
    const govde = islevGovdesi(SQL, 'misafir_siparis_olustur').toLowerCase().replace(/\s+/g, ' ')
    // D5: kilit kiracı süzgeçli; D3: belirteç özeti eşleşmeli
    expect(govde).toContain('select * into v_sepet from public.misafir_sepet where id = p_sepet_id and tenant_id = p_tenant_id for update;')
    expect(govde).toContain('v_sepet.belirtec_ozeti is distinct from p_belirtec_ozeti')
    expect(govde).toMatch(/p_sepet_id uuid, p_tenant_id uuid, p_belirtec_ozeti text, p_user_id uuid/)
    expect(govde).toContain("v_kisit = 'venthub_orders_misafir_sepet_id_uq'")
    expect(govde).toContain("raise exception 'sepet_kullanildi'")
    // kapı sırası: kilit -> durum -> süre -> yazım -> sepeti tüket
    expect(govde.indexOf('for update')).toBeLessThan(govde.indexOf("v_sepet.durum = 'kullanildi'"))
    expect(govde.indexOf("v_sepet.son_kullanma <= now()")).toBeLessThan(govde.indexOf('insert into public.venthub_orders'))
    expect(govde.indexOf("set durum = 'kullanildi'")).toBeGreaterThan(govde.indexOf('insert into public.venthub_order_items'))
    expect(govde).not.toMatch(/return jsonb_build_object\('hata'/)
  })

  it('Y5: geri alma betiği tablo kilidi altında misafir sipariş, misafir_sepet_id dolu sipariş ve katalog_model_id dolu KALEM sayar; varsa DURUR (metin)', () => {
    expect(GERI_KUCUK).toContain('lock table public.venthub_orders in access exclusive mode')
    expect(GERI_KUCUK).toContain('lock table public.venthub_order_items in access exclusive mode')
    expect(GERI_KUCUK).toContain('select count(*) from public.venthub_orders where misafir')
    expect(GERI_KUCUK).toContain('where misafir_sepet_id is not null')
    expect(GERI_KUCUK).toContain('where katalog_model_id is not null')
    expect(GERI_KUCUK.match(/geri alma durdu/g)!.length).toBeGreaterThanOrEqual(5)
    // sayım ilk yıkıcı ifadeden ÖNCE
    expect(GERI_KUCUK.indexOf('katalog_model_id is not null')).toBeLessThan(GERI_KUCUK.indexOf('drop function'))
    expect(GERI_KUCUK.indexOf('katalog_model_id is not null')).toBeLessThan(GERI_KUCUK.indexOf('alter table public.venthub_orders alter column user_id set not null'))
    // eski stok düşümü gövdesi geri gelir
    expect(GERI_KUCUK).toContain('create or replace function public.process_order_stock_reduction(p_order_id text)')
    expect(GERI_KUCUK).not.toContain('catalog_item')
    expect(GERI_KUCUK).toContain('drop table if exists public.misafir_sepet;')
  })

  it('M5: katalog_model_id kiracılı bileşik FK (tenant_id, katalog_model_id) -> katalog_model(tenant_id, id) RESTRICT; tek kolonlu FK YOK; kalem kaynağı TAM biri (metin)', () => {
    expect(SQL_KUCUK).toContain('foreign key (tenant_id, katalog_model_id) references public.katalog_model (tenant_id, id) on delete restrict not valid')
    expect(SQL_KUCUK).not.toMatch(/katalog_model_id uuid references/)
    expect(SQL_KUCUK).not.toMatch(/foreign key \(katalog_model_id\)/)
    expect(SQL_KUCUK).toContain('check ((product_id is not null) <> (katalog_model_id is not null)) not valid')
    expect(SQL_KUCUK).toContain('alter table public.venthub_order_items alter column product_id drop not null;')
    expect(SQL_KUCUK).toContain('alter table public.venthub_orders alter column user_id drop not null;')
    // depodaki katalog FK deseni: (tenant_id, id) tekil anahtarı katalog_model da var
    expect(TABAN).toContain('ADD CONSTRAINT "katalog_model_tenant_id_uq" UNIQUE ("tenant_id", "id")')
    expect(TABAN).toContain('FOREIGN KEY ("tenant_id", "model_id") REFERENCES "public"."katalog_model"("tenant_id", "id")')
  })

  it('ONAY: yasal_onay_kaydi ve on_bilgi_kopyasi yazılır; boşsa RAISE yok NULL; istemci ts yazılmaz; sunucu saati DB den (metin)', () => {
    expect(SQL_KUCUK).toContain('add column if not exists on_bilgi_kopyasi text;')
    expect(SQL_KUCUK).toContain('add column if not exists yasal_onay_kaydi jsonb;')
    const govde = islevGovdesi(SQL, 'misafir_siparis_olustur').toLowerCase().replace(/\s+/g, ' ')
    expect(govde).toContain('p_yasal_onay_kaydi jsonb default null')
    expect(govde).toContain('p_on_bilgi_kopyasi text default null')
    // D1: istemci nesnesi taşınmaz (`- 'ts'` ile değil); izinli anahtarlardan yeni nesne, anahtar başına yalnız accepted + metinSurumu; sunucu saati DB'den
    expect(govde).toContain("v_yasal := jsonb_build_object('sunucu_zamani', now())")
    expect(govde).toContain("unnest(array['onbilgi', 'mesafeli'])")
    expect(govde).toContain("jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'accepted') = 'boolean'")
    expect(govde).not.toMatch(/v_yasal := p_yasal_onay_kaydi|p_yasal_onay_kaydi - 'ts'/)
    expect(govde).not.toMatch(/'ts'|'ip'|'ozet'/)
    expect(govde).toContain('if p_yasal_onay_kaydi is not null then')
    expect(govde).toMatch(/on_bilgi_kopyasi, yasal_onay_kaydi\s*\) values/)
    expect(govde).toContain('p_on_bilgi_kopyasi, v_yasal')
    expect(HAM).toMatch(/Eski legal_consents'e DOKUNULMAZ/)
  })

  it('ANONIM: yeni PII kolonu kapsam dışı kalırsa kırmızı: venthub_orders her kolonu ya anonimleştirmede ya da gerekçeli PII-DEĞİL listesinde; iki işlev de aynı kolonları temizler (metin)', () => {
    const tablo = /CREATE TABLE IF NOT EXISTS "public"\."venthub_orders" \(([\s\S]*?)\n\);/.exec(TABAN)![1]
    const tabanKolon = [...tablo.matchAll(/^\s{4}"([a-z_]+)" /gm)].map((m) => m[1])
    const eklenen = [...SQL.matchAll(/alter table public\.venthub_orders add column if not exists ([a-z_]+)/gi)].map((m) => m[1].toLowerCase())
    const tumu = [...new Set([...tabanKolon, ...eklenen])]
    expect(tumu.length).toBeGreaterThanOrEqual(45)
    // kişisel veri taşıyanlar: İKİ işlevin UPDATE'inde de temizlenir
    const PII = ['customer_name', 'customer_email', 'customer_phone', 'shipping_address', 'billing_address', 'invoice_info', 'invoice_profile', 'on_bilgi_kopyasi', 'yasal_onay_kaydi', 'checkout_form_url', 'onceki_odeme_tokenlari'] as const
    // kişisel veri DEĞİL (gerekçe): kimlik/durum/tutar/zaman/teknik alanlar. Yeni kolon buraya KONMADAN geçemez.
    // AÇIK (ölçülmedi): legal_consents ve payment_debug kişisel veri içerebilir mi; payment_token ödeme sağlayıcı belirteci.
    const PII_DEGIL = new Set([
      'id', 'order_number', 'user_id', 'status', 'total_amount', 'shipping_method', 'payment_method', 'payment_status', 'conversation_id', 'shipping_carrier',
      'shipping_tracking_number', 'shipped_at', 'delivered_at', 'created_at', 'updated_at', 'carrier', 'tracking_url', 'subtotal_snapshot', 'legal_consents',
      'invoice_type', 'payment_token', 'tracking_number', 'payment_debug', 'coupon_code', 'coupon_discount', 'locale', 'tenant_id', 'paid_at', 'paid_email_sent_at',
      'currency', 'misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'form_acildi_at', 'form_kilidi_at', 'form_kilidi_sahibi',
    ])
    const bilinmeyen = tumu.filter((k) => !(PII as readonly string[]).includes(k) && !PII_DEGIL.has(k))
    expect(bilinmeyen, `venthub_orders kolonu ne PII listesinde ne PII-DEĞİL listesinde: ${bilinmeyen.join(', ')} (kişisel veri ise anonimleştirmeye ekle)`).toEqual([])
    for (const k of PII) expect(tumu, `PII kolonu tabloda yok: ${k}`).toContain(k)
    // iki işlevin sipariş UPDATE gövdesi
    const guncelleme = (govde: string): string => {
      const m = /update public\.venthub_orders[^;]*?set([\s\S]*?)\bwhere\b/i.exec(govde)
      expect(m, 'sipariş UPDATE').not.toBeNull()
      return m![1]
    }
    for (const ad of ['anonymize_user_personal_data', 'misafir_siparis_anonimlestir'] as const) {
      const set = guncelleme(islevGovdesi(SQL, ad))
      for (const k of PII) expect(set, `${ad} ${k} temizlemiyor`).toMatch(new RegExp(`\\b${k}\\s*=`))
      expect(set, `${ad} anonimlestirildi_at`).toMatch(/anonimlestirildi_at\s*=\s*now\(\)/)
    }
    // anonymize_user_personal_data: imza ve ACL değişmedi
    expect(SQL_KUCUK).toContain('create or replace function public.anonymize_user_personal_data(p_user_id uuid, p_request_id uuid default null::uuid, p_dry_run boolean default true) returns jsonb')
    expect(SQL_KUCUK).toContain('revoke all on function public.anonymize_user_personal_data(uuid, uuid, boolean) from public, anon, authenticated;')
    expect(SQL_KUCUK).toContain('grant execute on function public.anonymize_user_personal_data(uuid, uuid, boolean) to service_role;')
    // misafir işlevi: kiracı süzgeci, kuru kip varsayılanı, yalnız service_role, saklama ayrımı yorumda
    const mg = islevGovdesi(SQL, 'misafir_siparis_anonimlestir').toLowerCase().replace(/\s+/g, ' ')
    expect(mg).toContain('p_dry_run boolean default true')
    expect(mg).toContain('o.tenant_id = p_tenant_id and o.misafir and o.user_id is null')
    expect(mg).toContain('p_saklama_yil < 3')
    expect(HAM).toMatch(/MSY m\.20, TTK m\.82/)
    expect(HAM).toMatch(/EN AZ 3 YIL/)
  })

  it('TUR 3 (metin): O1 NULL dry_run, O2 seri zinciri, O3 kolon yetkisi guard, O4 izin listesi, D2 D3 D5 D6 D8 D9 şart metinleri', () => {
    // O1
    const mg = islevGovdesi(SQL, 'misafir_siparis_anonimlestir').toLowerCase().replace(/\s+/g, ' ')
    expect(mg).toContain('if p_dry_run is null then')
    expect(mg).toContain('if p_dry_run is false then')
    expect(mg).not.toContain('p_dry_run is not true')
    expect(mg).toContain("'dry_run', p_dry_run is not false")
    expect(islevGovdesi(SQL, 'anonymize_user_personal_data').toLowerCase()).toMatch(/if p_dry_run is null then\s+raise exception[^;]*22023/)
    // O2: zincir RLS modeliyle aynı
    const vf = islevGovdesi(SQL, 'vitrin_fiyat_kiraci').toLowerCase().replace(/\s+/g, ' ')
    for (const parca of [
      "join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id and a.durum = 'yayinda'",
      "join public.katalog_kategori kt on kt.id = a.kategori_id and kt.tenant_id = a.tenant_id and kt.durum = 'yayinda'",
      "join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id and mk.durum = 'yayinda'",
      "ua.id = a.ust_aile_id and ua.durum = 'yayinda'",
    ]) expect(vf, parca).toContain(parca)
    // O3: yeni kolonlar için has_column_privilege doğrulaması ve toptan GRANT yok
    const guard = /do \$guard\$([\s\S]*?)\$guard\$;/.exec(SQL)
    expect(guard, 'guard bloğu').not.toBeNull()
    for (const k of ['misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at', 'form_kilidi_at', 'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi'])
      expect(guard![1], `guard kolonu ${k}`).toContain(`'${k}'`)
    expect(guard![1]).toContain("has_column_privilege('authenticated', 'public.venthub_orders', v_kolon, 'select')")
    expect(SQL_KUCUK).not.toMatch(/grant select[^;]*on (table )?public\.venthub_orders/)
    expect(GERI_HAM).toMatch(/ALT-419 İLE SIRA[\s\S]*ÖNCE bu betik/)
    // O4: izin listesi anahtarları ve eşlik eden tablolar
    const pd = islevGovdesi(SQL, 'payment_debug_izin_listesi')
    for (const k of ['paymentStatus', 'paymentId', 'itemTransactions', 'refunded_total', 'partial_refunds', 'refunds', 'paidPrice']) expect(pd, k).toContain(`'${k}'`)
    for (const yasak of ['cardFamily', 'binNumber', 'lastFourDigits', 'cardToken', 'cardUserKey', 'errorMessage', 'stock_rpc_result', 'ipAddress']) expect(pd, `izin listesinde olmamalı: ${yasak}`).not.toContain(`'${yasak}'`)
    for (const ad of ['anonymize_user_personal_data', 'misafir_siparis_anonimlestir'] as const) {
      const g = islevGovdesi(SQL, ad).toLowerCase().replace(/\s+/g, ' ')
      expect(g, `${ad} payment_token`).toMatch(/payment_token\s*=\s*null/)
      expect(g, `${ad} payment_debug`).toContain('payment_debug_izin_listesi(')
      expect(g, `${ad} email olayları`).toContain("email_to = 'anonim+' || oe.order_id::text || '@kvkk.local'")
      expect(g, `${ad} istemci_ozeti`).toContain('istemci_ozeti = null')
    }
    expect(SQL_KUCUK).toContain('revoke all on function public.payment_debug_izin_listesi(jsonb) from public, anon, authenticated, service_role;')
    expect(islevGovdesi(SQL, 'misafir_sepet_temizle')).toContain("durum in ('hazir', 'iptal')")
    // D2, D3, D5, D6, D8, D9
    const so = islevGovdesi(SQL, 'misafir_siparis_olustur').toLowerCase().replace(/\s+/g, ' ')
    expect(so).toContain('x.birim_net_kurus <= 0 or x.birim_brut_kurus <= 0')
    expect(so).toContain('where public.misafir_kurus(t.net) <= 0 or public.misafir_kurus(t.brut) <= 0')
    expect(so).toContain("gg.durum = 'yayinda'")
    expect(so).not.toContain("gg.durum <> 'arsiv'")
    expect(SQL_KUCUK).toContain('constraint misafir_sepet_tenant_id_id_uq unique (tenant_id, id)')
    expect(SQL_KUCUK).toContain('foreign key (tenant_id, misafir_sepet_id) references public.misafir_sepet (tenant_id, id) on delete restrict not valid')
    expect(SQL_KUCUK).toContain("constraint misafir_sepet_son_kullanma_ck check (son_kullanma <= created_at + interval '60 minutes')")
    expect(mg).toContain('p_yapan text default null, p_talep_id text default null')
    expect(mg).toContain('p_saklama_yil < 10 and (v_yapan is null or v_talep is null)')
    expect(mg).toContain("'yapan', v_yapan, 'talep_id', v_talep")
  })

  it('TUR 4 (metin): B1 kargo e-posta olayları, B3 skaler/öğe izin listesi, B4 PSP sonucu + serbest metin kararı, B6 geri alma sayımı, B8 sipariş bağlı sepet', () => {
    for (const ad of ['anonymize_user_personal_data', 'misafir_siparis_anonimlestir'] as const) {
      const g = islevGovdesi(SQL, ad).toLowerCase().replace(/\s+/g, ' ')
      expect(g, `${ad} shipping_email_events`).toContain("update public.shipping_email_events se set email_to = 'anonim+' || se.order_id::text || '@kvkk.local'")
      expect(g, `${ad} kargo olayı kiracı süzgeci`).toMatch(/se\.order_id = a\.id and se\.tenant_id = (p_tenant_id|v_cagiran_kiraci)/)
      expect(g, `${ad} psp_result`).toContain("psp_result = public.payment_debug_izin_listesi(jsonb_build_object('raw', ra.psp_result)) -> 'raw'")
      expect(g, `${ad} reason`).toContain("reason = case when ra.reason is null then null else 'anonimlestirildi' end")
      expect(g, `${ad} note`).toContain("update public.order_notes n set note = 'anonimlestirildi'")
      expect(g, `${ad} iade/not kiracı`).toMatch(/ra\.order_id = a\.id and ra\.tenant_id = (p_tenant_id|v_cagiran_kiraci)/)
    }
    // B4 kararı başlık yorumunda adıyla yazılı (temizlenenler ve gerekçeyle kalanlar)
    for (const parca of ['shipping_email_events.email_to', 'refund_attempts.psp_result', 'refund_attempts.reason', 'order_notes.note', 'BİLEREK KALIR', 'tracking_number', 'conversation_id']) expect(HAM, parca).toContain(parca)
    // B3
    const pd = islevGovdesi(SQL, 'payment_debug_izin_listesi').toLowerCase().replace(/\s+/g, ' ')
    expect(pd).toContain("k.key in ('amount', 'at', 'payment_transaction_id')")
    expect(pd).toContain("jsonb_typeof(e.value) not in ('object', 'array')")
    expect(pd).toContain("d.key in ('refunds', 'partial_refunds') and jsonb_typeof(d.value) = 'array'")
    // B6
    expect(GERI).toMatch(/cardinality\(onceki_odeme_tokenlari\) > 0 or checkout_form_url is not null or anonimlestirildi_at is not null/)
    // B8
    expect(islevGovdesi(SQL, 'misafir_sepet_temizle').replace(/\s+/g, ' ')).toContain('and not exists (select 1 from public.venthub_orders o where o.misafir_sepet_id = s.id)')
  })

  it('kargo: kargo_kdv_kurus DEFAULT 0 var, kargo_kdv_orani YOK; kuruş ayırma saf işlev ve ±2 araması (metin)', () => {
    expect(SQL_KUCUK).not.toMatch(/add column[^;]*kargo_kdv_orani/)
    expect(SQL_KUCUK).not.toMatch(/\bkargo_kdv_orani\s+(numeric|integer|text)/)
    const govde = islevGovdesi(SQL, 'misafir_kargo_kurus_ayir').toLowerCase().replace(/\s+/g, ' ')
    expect(govde).toContain('array[0, -1, 1, -2, 2]')
    expect(govde).toContain('p_brut_kurus - v_net')
    expect(islevGovdesi(SQL, 'misafir_kargo_kurus_ayir')).toMatch(/\bimmutable\b/)
  })
})
