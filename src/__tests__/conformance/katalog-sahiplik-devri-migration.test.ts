/**
 * INV-KATALOG-DEVIR-1 (KTL-402 PR-B, TASLAK): panel serisi altına paket modeli kuralı ve katalog_sahiplik_devret.
 *
 * YALNIZ metin eşlemesidir; davranış kanıtı PG17 gölge sınamasıdır (PR-B hazır olmadan önce yazılır, KTL-392 kalıbı: eski/yeni motor, ileri-geri-ileri).
 * Bu test: yeni katalog_isle gövdesi KTL-392 gövdesinin yalnız tek ekleme bloğuyla türediğini, geri almanın KTL-392 gövdesine döndüğünü,
 * devir fonksiyonunun kapılarını (yalnız service_role, yalnız marka/seri, açık yön ve gerekçe, denetim satırı) sabitler.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20270102140000_katalog_sahiplik_devri_panel_seri_modeli'
const ONCE = '20270101160000_katalog_isle_marka_aile_atlama'
const oku = (...yol: string[]) => readFileSync(join(KOK, ...yol), 'utf8').replace(/\r\n/g, '\n')
const MIG = oku('supabase', 'migrations', `${AD}.sql`)
const GERI = oku('scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`)
const ONCE_SQL = oku('supabase', 'migrations', `${ONCE}.sql`)

function isleBlogu(metin: string): string {
  const bas = metin.indexOf('CREATE OR REPLACE FUNCTION "public"."katalog_isle"(')
  expect(bas, 'katalog_isle tanımı bulunamadı').toBeGreaterThanOrEqual(0)
  const kalan = metin.slice(bas)
  const son = kalan.search(/\n\$_\$;/)
  expect(son, 'katalog_isle kapanışı bulunamadı').toBeGreaterThan(0)
  return kalan.slice(0, son + 5)
}

const devirBlogu = (): string => {
  const bas = MIG.indexOf('create or replace function public.katalog_sahiplik_devret(')
  expect(bas, 'katalog_sahiplik_devret tanımı bulunamadı').toBeGreaterThanOrEqual(0)
  return MIG.slice(bas, MIG.indexOf('\ncommit;', bas))
}

describe('INV-KATALOG-DEVIR-1 · katalog_isle (panel serisi altına paket modeli)', () => {
  const yeni = isleBlogu(MIG)
  const eski = isleBlogu(ONCE_SQL)

  it('gövde KTL-392 gövdesinden yalnız tek ekleme bloğuyla türer (satır silinmez, başka satır değişmez)', () => {
    const yeniSatirlar = yeni.split('\n')
    const eskiSatirlar = eski.split('\n')
    const eskiKume = new Set(eskiSatirlar)
    const eklenen = yeniSatirlar.filter((s) => !eskiKume.has(s))
    const yeniKume = new Set(yeniSatirlar)
    const silinen = eskiSatirlar.filter((s) => !yeniKume.has(s))
    expect(silinen, 'KTL-392 gövdesinden satır silinmemeli').toEqual([])
    expect(eklenen.length, 'ekleme bloğu küçük kalmalı').toBeGreaterThan(0)
    expect(eklenen.length).toBeLessThanOrEqual(12)
    expect(eklenen.join('\n')).toContain('panel kaynaklı serinin altına paket modeli eklenemez')
    expect(eklenen.join('\n')).toContain("a.kaynak = 'panel'")
  })

  it('ekleme yalnız paket sınıfı + yeni model + aile kaynağı panel koşulunda çalışır', () => {
    const i = yeni.indexOf('KTL-402: panel kaynaklı serinin altına paket modeli EKLENEMEZ')
    expect(i).toBeGreaterThan(0)
    const blok = yeni.slice(i, yeni.indexOf('end if;', i) + 7)
    expect(blok).toContain("p_sinif = 'p'")
    expect(blok).toContain("p_tablo = 'katalog_model'")
    expect(blok).toContain('v_eski is null')
    expect(blok).toContain("pg_input_is_valid(v_satir ->> 'aile_id', 'uuid')")
    expect(blok).toContain('a.tenant_id = p_tenant_id')
  })

  it('imza ve dönüş aynı; iç fonksiyon olarak istemciye açılmaz (KTL-392 ACL değişmez)', () => {
    expect(yeni.split('\n')[0]).toBe(eski.split('\n')[0])
    expect(MIG).not.toMatch(/grant execute on function public\.katalog_isle/i)
  })

  it('geri alma katalog_isle gövdesini KTL-392 gövdesine birebir döndürür ve devir fonksiyonunu düşürür', () => {
    expect(isleBlogu(GERI)).toBe(eski)
    expect(GERI).toContain('drop function if exists public.katalog_sahiplik_devret(uuid, text, text, text, text, text)')
  })
})

describe('INV-KATALOG-DEVIR-1 · katalog_sahiplik_devret', () => {
  const d = devirBlogu()

  it('SECURITY DEFINER, boş search_path, yalnız service_role (katalog_yetki_coz kapısı)', () => {
    expect(d).toMatch(/security definer\s+set search_path = ''/)
    expect(d).toContain("perform public.katalog_yetki_coz(p_tenant_id, 'katalog_betigi')")
    expect(MIG).toContain('revoke all on function public.katalog_sahiplik_devret(uuid, text, text, text, text, text) from public, anon, authenticated;')
    expect(MIG).toContain('grant execute on function public.katalog_sahiplik_devret(uuid, text, text, text, text, text) to service_role;')
    expect(MIG).not.toMatch(/grant execute on function public\.katalog_sahiplik_devret[^;]*to [^;]*(anon|authenticated|public)/i)
  })

  it('yalnız marka ve seri; açık yön; gerekçe 10-500 karakter; kod biçimi denetlenir', () => {
    expect(d).toContain("array['katalog_marka', 'katalog_aile']")
    expect(d).toContain("array['pakete', 'panele']")
    expect(d).toContain('length(btrim(p_gerekce)) < 10')
    expect(d).toContain('length(p_gerekce) > 500')
    expect(d).toContain("'^[a-z0-9]+(-[a-z0-9]+)*$'")
  })

  it('yön kuralları: pakete yalnız panel satırdan ve panel olmayan kaynağa; panele yalnız panel olmayan satırdan', () => {
    expect(d).toContain("p_yon = 'pakete' and v_eski is distinct from 'panel'")
    expect(d).toContain("p_yon = 'panele' and v_eski = 'panel'")
    expect(d).toContain("p_yon = 'pakete' and v_yeni = 'panel'")
  })

  it('tek satır, satır kilidi, yalnız kaynak kolonu güncellenir, etiket işlem-yerel açılıp kapanır', () => {
    expect(d).toContain('for update')
    expect(d).toMatch(/update public\.%I set kaynak = \$3 where tenant_id = \$1 and id = \$2/)
    expect(d).toContain("perform set_config('katalog.cagiran', 'panel', true)")
    expect(d).toContain("perform set_config('katalog.cagiran', '', true)")
    // etiket açıldıktan sonra kapanmadan başka DML yok: update ile kapanış arasında ifade bulunmaz
    const a = d.indexOf("set_config('katalog.cagiran', 'panel', true)")
    const k = d.indexOf("set_config('katalog.cagiran', '', true)")
    expect(d.slice(a, k)).not.toMatch(/\b(insert|delete)\b/i)
  })

  it('gerekçeli açık denetim satırı yazar (sahiplik_devri, önce/sonra kaynak, kiracı)', () => {
    expect(d).toContain('insert into public.admin_audit_log')
    expect(d).toContain("'sahiplik_devri'")
    expect(d).toContain("jsonb_build_object('kaynak', v_eski)")
    expect(d).toContain("jsonb_build_object('kaynak', v_yeni)")
  })

  it('kiracı kilidi satır kilidinden önce alınır; yeni kaynak kapalı listeden gelir; panele devirde değer yok', () => {
    const kilit = d.indexOf('pg_advisory_xact_lock')
    expect(kilit, 'kiracı kilidi yok').toBeGreaterThan(0)
    expect(kilit).toBeLessThan(d.indexOf('for update'))
    for (const k of ['design-katalog', 'design-marka-bilgi', 'unopim']) expect(d).toContain(`'${k}'`)
    expect(d).toContain('22023')
    expect(d).toContain('çağıran:')
  })

  it('tetik: paket etiketiyle panel serisi altına INSERT / seri değiştiren UPDATE 42501, geri alma tetiği düşürür', () => {
    expect(MIG).toContain('zz_katalog_model_aa_panel_seri_tg')
    expect(MIG).toMatch(/before insert or update of aile_id on public\.katalog_model/i)
    expect(MIG).toContain('katalog_model_panel_seri_kapisi')
    expect(MIG).toMatch(/revoke all on function public\.katalog_model_panel_seri_kapisi/i)
    expect(MIG).toContain('42501')
    expect(GERI).toContain('zz_katalog_model_aa_panel_seri_tg')
    expect(GERI).toContain('katalog_model_panel_seri_kapisi')
  })

  it('migration başlığı karar, kapsam dışı, geri alma, tip dosyası ve kural 13 uyarısını taşır', () => {
    expect(MIG).toContain('varsayılan panel kazanır')
    expect(MIG).toContain('KAPSAM DIŞI')
    expect(MIG).toContain(`scripts/db/geri-alma/${AD}.geri-al.sql`)
    expect(MIG).toContain('src/types/database.types.ts')
    expect(MIG).toContain('Kural 13')
    expect(MIG).toMatch(/^begin;$/m)
    expect(MIG).toMatch(/^commit;$/m)
  })
})
