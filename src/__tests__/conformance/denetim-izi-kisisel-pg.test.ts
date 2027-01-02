// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-DENETIM-KISISEL-PG-1 · ALT-496: `20261231150000_denetim_izi_yetkili_eposta_gizli.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * Zincir: önsöz + 2026-12-30 şema tabanı (cari_yetkili düz denetim tetiği, cari tetiği yalnız vergi_no maskeli: migration'ın BEKLEDİĞİ önceki hâl) + migration.
 * ⚠Taban SABİT bir tarihe bağlıdır: ALT-496 sonrası tazelenen tabanda tetik zaten yeni tanımdadır ve ön-guard ikinci uygulamayı reddeder.
 * Ölçülenler:
 *   - tetik tanımı: cari_yetkili gizli kip (altı açık kolon), cari iki maske; denetim fonksiyonlarının gövdesi DEĞİŞMEDİ;
 *   - cari_yetkili: INSERT, UPDATE, DELETE denetim satırı ad, ünvan, telefon, e-posta DEĞERİNİ içermez (ham metin ve JSON'da aranır); dolu ve değişti bayrakları
 *     yazılır; kimlik ve bağ damgası açık kalır; anlamsız UPDATE satır yazmaz;
 *   - cari: fatura_eposta maskeli (ham değer yok), vergi_no maskeli, ünvan eskisi gibi açık;
 *   - ön-guard: ikinci uygulama reddedilir ve hiçbir şey değişmez; beklenmeyen tetik tanımı reddedilir;
 *   - geri alma: onaysız reddedilir; onayla eski tanıma döner ve değer yeniden AÇIK yazılır (ölçü duyarlılığı kanıtı); migration yeniden uygulanır;
 *   - ALT-311 eski geri alma betiği, cari_yetkili gizli kipteyken durur.
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı); adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR (`VENTHUB_TEST_PG_ZORUNLU=1`).
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() NULL: actor BILINMIYOR); tablo sahibi süper kullanıcı; satır başına tetik süresi ölçülmez.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-30_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261231150000_denetim_izi_yetkili_eposta_gizli.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261231150000_denetim_izi_yetkili_eposta_gizli.geri-al.sql'),
  geri311: path.join(KOK, 'scripts/db/geri-alma/20261215150000_alt311_finans_denetim_gizle.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const ATLANAN = [
  /^CREATE EXTENSION IF NOT EXISTS "(?:pg_cron|pg_net|pgroonga|hypopg|index_advisor|supabase_vault)"[^\n;]*;$/gm,
  /^CREATE INDEX [^\n]* USING "pgroonga"[^\n]*;$/gm,
  /^ALTER PUBLICATION "supabase_realtime"[^\n]*;$/gm,
]
const MAINTAIN_SURUMU = 170000
const MAINTAIN_BELIRTECI = /^((?:GRANT|REVOKE) [^\n]*?)(?:,MAINTAIN|\bMAINTAIN,)([^\n]*)$/gm

function tabanSql(surum: number = MAINTAIN_SURUMU): string {
  let sql = lf(YOL.taban)
  for (const d of ATLANAN) sql = sql.replace(d, '')
  if (surum < MAINTAIN_SURUMU) sql = sql.replace(MAINTAIN_BELIRTECI, (_t, once: string, sonra: string) => `${once}${sonra}`)
  return sql
}

const AUTH_TAKLIDI = `
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
$f$;
create or replace function auth.role() returns text language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', '')
$f$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid(), auth.role() to anon, authenticated;
`

const T = 'e4960000-0000-4000-8000-0000000000a1'
const CARI = '74960000-0000-4000-8000-0000000000a1'
const Y1 = '84960000-0000-4000-8000-0000000000a1'
const Y2 = '84960000-0000-4000-8000-0000000000a2'
// Ham değerler: denetim satırlarının HİÇBİRİNDE geçmemeli (cari.unvan hariç: o açık kipte kalır).
const AD = 'Zeynep Kayaoglu'
const TEL = '0532 111 22 33'
const TEL2 = '0533 444 55 66'
const POSTA = 'zeynep.kayaoglu@ornek-firma.invalid'
const POSTA2 = 'yeni.adres@ornek-firma.invalid'
const FATURA = 'muhasebe@ornek-firma.invalid'
const FATURA2 = 'fatura@ornek-firma.invalid'
const HAM = [AD, TEL, TEL2, POSTA, POSTA2, FATURA, FATURA2, 'Kayaoglu', 'ornek-firma']

type PgHata = { kod: string; mesaj: string }
type Satir = { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; row_pk: string }

describe('INV-DENETIM-KISISEL-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — denetim izi kisisel alan davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; migration damgası 14 hane, başlık MIGRATION İÇERİR değil ama geri alma betiğini yazar; ham kişisel değer dosyalarda yok', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const ad = path.basename(YOL.mig)
    expect(ad).toMatch(/^\d{14}_/)
    expect(ad.slice(0, 14) > '20261231122000').toBe(true)
    const m = lf(YOL.mig)
    expect(m).toContain('scripts/db/geri-alma/20261231150000_denetim_izi_yetkili_eposta_gizli.geri-al.sql')
    expect(m).not.toMatch(/exception\s+when/i)
  })
})

describe.skipIf(!URL_)("INV-DENETIM-KISISEL-PG-1 · denetim izi kişisel alanlar gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const DB = `vh_golge_denetim_kisisel_${Date.now().toString(36)}_${process.pid}`

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }
  async function hata(f: () => Promise<unknown>): Promise<PgHata | null> {
    try {
      await f()
      return null
    } catch (e) {
      const x = e as { code?: string; message?: string }
      return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? String(e) }
    }
  }
  const iz = async (tablo: string, pk: string): Promise<Satir[]> =>
    (await c.query<Satir>('select action, before, after, row_pk from public.admin_audit_log where table_name = $1 and row_pk = $2 order by at, id', [tablo, pk])).rows
  const temizle = async (): Promise<void> => {
    await c.query("delete from public.admin_audit_log where table_name in ('cari', 'cari_yetkili')")
  }
  const metin = (s: Satir[]): string => JSON.stringify(s)
  const tetikArgs = async (tablo: string): Promise<{ fn: string; args: string[] }> => {
    const r = await c.query<{ fn: string; args: string }>(
      `select p.proname as fn, encode(t.tgargs, 'escape') as args from pg_trigger t join pg_proc p on p.oid = t.tgfoid
        where t.tgrelid = 'public.${tablo}'::regclass and t.tgname = 'denetim_izi_${tablo}' and not t.tgisinternal`,
    )
    const args = (r.rows[0]?.args ?? '').split('\\000').filter((x) => x !== '')
    return { fn: r.rows[0]?.fn ?? '', args }
  }
  const govdeMd5 = async (f: string): Promise<string> => (await c.query<{ m: string }>("select md5(replace(prosrc, E'\\r', '')) as m from pg_proc where oid = $1::regprocedure", [f])).rows[0]?.m ?? ''

  let yazMd5 = ''
  let maskeMd5 = ''

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (k.rows[0].a || k.rows[0].b || k.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')
    await yonetim.query(`create database "${DB}"`)
    const kur = new Client({ connectionString: urlDb(DB) })
    await kur.connect()
    try {
      await kur.query(lf(YOL.onsoz))
      const surum = Number((await kur.query<{ v: string }>("select current_setting('server_version_num') as v")).rows[0].v)
      if (!Number.isFinite(surum)) throw new Error('sunucu surumu okunamadi (fail-closed)')
      await kur.query(tabanSql(surum))
      await kur.query(AUTH_TAKLIDI)
    } finally {
      await kur.end()
    }
    c = new Client({ connectionString: urlDb(DB) })
    await c.connect()
    await c.query(`
      set session_replication_role = replica;
      insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T}', 'denetim-kisisel') on conflict do nothing;
      insert into public.cari (id, tenant_id, kod, unvan, para, fatura_eposta) values ('${CARI}', '${T}', 'C-9001', 'Ornek Havalandirma AS', 'TRY', '${FATURA}');
      set session_replication_role = origin;
    `)
    yazMd5 = await govdeMd5('public.denetim_izi_yaz()')
    maskeMd5 = await govdeMd5('public.denetim_izi_maskeli_yaz()')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
  }, 240_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${DB}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('geçici veritabanı adı "golge" içerir', () => {
    expect(DB).toContain('golge')
  })

  it('tetik tanımı: cari_yetkili gizli kip (altı açık kolon), cari iki maske; denetim fonksiyonlarının gövdesi DEĞİŞMEDİ', async () => {
    expect(await tetikArgs('cari_yetkili')).toEqual({
      fn: 'denetim_izi_maskeli_yaz',
      args: ['acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:birincil', 'acik:created_at', 'acik:updated_at'],
    })
    expect(await tetikArgs('cari')).toEqual({ fn: 'denetim_izi_maskeli_yaz', args: ['maske:vergi_no=son4', 'maske:fatura_eposta=son4'] })
    expect(await govdeMd5('public.denetim_izi_yaz()')).toBe(yazMd5)
    expect(await govdeMd5('public.denetim_izi_maskeli_yaz()')).toBe(maskeMd5)
  })

  it('cari_yetkili INSERT: ad, ünvan, telefon, e-posta değeri denetim satırında YOK; dolu bayrakları ve kimlik damgası var', async () => {
    await temizle()
    await c.query(`insert into public.cari_yetkili (id, tenant_id, cari_id, ad, unvan, tel, eposta, birincil) values ('${Y1}', '${T}', '${CARI}', '${AD}', 'Satinalma Muduru', '${TEL}', '${POSTA}', true)`)
    const s = await iz('cari_yetkili', Y1)
    expect(s).toHaveLength(1)
    expect(s[0]?.action).toBe('INSERT')
    for (const h of HAM) expect(metin(s), `ham deger denetim izinde: ${h.slice(0, 4)}…`).not.toContain(h)
    expect(metin(s)).not.toContain('Satinalma')
    expect(s[0]?.after).toMatchObject({ ad: { dolu: true }, unvan: { dolu: true }, tel: { dolu: true }, eposta: { dolu: true }, id: Y1, tenant_id: T, cari_id: CARI, birincil: true })
  })

  it('cari_yetkili UPDATE: telefon değişince yalnız tel_degisti ve dolu yazılır; e-posta NULL→dolu: önce dolu false; anlamsız UPDATE satır yazmaz', async () => {
    await temizle()
    await c.query(`update public.cari_yetkili set tel = '${TEL2}' where id = '${Y1}'`)
    const s1 = await iz('cari_yetkili', Y1)
    expect(s1).toHaveLength(1)
    expect(s1[0]?.action).toBe('UPDATE')
    expect(s1[0]?.after).toMatchObject({ tel: { dolu: true }, tel_degisti: true })
    expect(Object.keys(s1[0]?.after ?? {})).toEqual(expect.arrayContaining(['tel', 'tel_degisti']))
    for (const h of HAM) expect(metin(s1)).not.toContain(h)
    // e-posta boşken dolduruluyor
    await c.query(`insert into public.cari_yetkili (id, tenant_id, cari_id, ad, birincil) values ('${Y2}', '${T}', '${CARI}', 'Ikinci Kisi', false)`)
    await temizle()
    await c.query(`update public.cari_yetkili set eposta = '${POSTA2}' where id = '${Y2}'`)
    const s2 = await iz('cari_yetkili', Y2)
    expect(s2).toHaveLength(1)
    expect(s2[0]?.before).toMatchObject({ eposta: { dolu: false } })
    expect(s2[0]?.after).toMatchObject({ eposta: { dolu: true }, eposta_degisti: true })
    for (const h of HAM) expect(metin(s2)).not.toContain(h)
    // yalnız updated_at (anlamsız UPDATE): satır yazılmaz
    await temizle()
    await c.query(`update public.cari_yetkili set updated_at = now() + interval '1 second' where id = '${Y1}'`)
    expect(await iz('cari_yetkili', Y1)).toHaveLength(0)
  })

  it('cari_yetkili DELETE: önceki değerler denetim satırında yok, yalnız dolu bayrakları', async () => {
    await temizle()
    await c.query(`delete from public.cari_yetkili where id = '${Y2}'`)
    const s = await iz('cari_yetkili', Y2)
    expect(s).toHaveLength(1)
    expect(s[0]?.action).toBe('DELETE')
    expect(s[0]?.before).toMatchObject({ ad: { dolu: true }, eposta: { dolu: true }, tel: { dolu: false } })
    for (const h of HAM) expect(metin(s)).not.toContain(h)
  })

  it('cari: fatura_eposta maskeli (ham değer yok), vergi_no maskeli, ünvan eskisi gibi açık', async () => {
    await temizle()
    await c.query(`update public.cari set fatura_eposta = '${FATURA2}', vergi_no = '1234567890', unvan = 'Yeni Unvan AS' where id = '${CARI}'`)
    const s = await iz('cari', CARI)
    expect(s).toHaveLength(1)
    expect(metin(s)).not.toContain(FATURA)
    expect(metin(s)).not.toContain(FATURA2)
    expect(metin(s)).not.toContain('1234567890')
    expect(metin(s)).not.toContain('ornek-firma')
    const after = s[0]?.after as Record<string, unknown>
    expect(String(after.fatura_eposta)).toMatch(/^\*+[A-Z0-9.]{4}$/)
    expect(String(after.vergi_no)).toMatch(/^\*+7890$/)
    expect(after.unvan).toBe('Yeni Unvan AS')
  })

  it('ön-guard: ikinci uygulama reddedilir ve tetikler olduğu gibi kalır (atomik)', async () => {
    const once = [await tetikArgs('cari_yetkili'), await tetikArgs('cari')]
    const h = await hata(() => c.query(lf(YOL.mig)))
    expect(h?.kod).toBe('P0001')
    expect(h?.mesaj).toContain('alt496 guard')
    await c.query('rollback').catch(() => undefined)
    expect([await tetikArgs('cari_yetkili'), await tetikArgs('cari')]).toEqual(once)
  })

  it('geri alma: onaysız reddedilir; onayla eski tanıma döner ve değer yeniden AÇIK yazılır; migration yeniden uygulanır', async () => {
    const h = await hata(() => c.query(lf(YOL.geri)))
    expect(h?.kod).toBe('P0001')
    expect(h?.mesaj).toContain('onayi yok')
    await c.query('rollback').catch(() => undefined)
    expect((await tetikArgs('cari_yetkili')).fn).toBe('denetim_izi_maskeli_yaz')

    await c.query("select set_config('alt496.geri_alma_onayi', 'evet', false)")
    await c.query(lf(YOL.geri))
    expect(await tetikArgs('cari_yetkili')).toEqual({ fn: 'denetim_izi_yaz', args: [] })
    expect(await tetikArgs('cari')).toEqual({ fn: 'denetim_izi_maskeli_yaz', args: ['maske:vergi_no=son4'] })
    // ölçü duyarlılığı: geri alınmış tetikte ham e-posta GÖRÜNÜR (testin gerçekten ölçtüğünün kanıtı)
    await temizle()
    await c.query(`update public.cari_yetkili set eposta = '${POSTA2}' where id = '${Y1}'`)
    expect(metin(await iz('cari_yetkili', Y1))).toContain(POSTA2)
    await c.query("select set_config('alt496.geri_alma_onayi', '', false)")

    await c.query(lf(YOL.mig))
    expect((await tetikArgs('cari_yetkili')).fn).toBe('denetim_izi_maskeli_yaz')
    await c.query('reset statement_timeout; reset lock_timeout')
    await temizle()
    await c.query(`update public.cari_yetkili set eposta = '${POSTA}' where id = '${Y1}'`)
    expect(metin(await iz('cari_yetkili', Y1))).not.toContain(POSTA)
  })

  it('ALT-311 eski geri alma betiği, cari_yetkili gizli kipteyken durur (cari_yetkili yazımı 22023 ile kırılmasın)', async () => {
    await c.query("select set_config('alt311.geri_alma_onayi', 'evet', false)")
    const h = await hata(() => c.query(lf(YOL.geri311)))
    await c.query('rollback').catch(() => undefined)
    await c.query("select set_config('alt311.geri_alma_onayi', '', false)")
    expect(h?.kod).toBe('P0001')
    expect(h?.mesaj).toContain('ALT-496')
    expect((await tetikArgs('cari_yetkili')).fn).toBe('denetim_izi_maskeli_yaz')
  })
})
