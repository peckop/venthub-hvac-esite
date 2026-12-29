/**
 * INV-KATALOG-SERI-EKLE-1 (URN-409): katalog_seri_ekle + panel model listesi sırası.
 *
 * Bu test YALNIZ metin eşlemesidir (migration, geri alma ve sınama dosyasının birbirine uyduğunu ve güvenlik değişmezlerinin yerinde olduğunu sabitler).
 * Davranış kanıtı: yerel PG17 sınaması (scripts/db/urn409-yerel-sinama.sql; saplamalı kümede ekle, ikinci kez açmama, kod çakışması, hatalar, etiket sıfırlama,
 * Türkçe sıra). Gerçek tetikler (denetim izi, doğrulama) canlı kaynak okumasıyla ve CI ile kapsanır.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20261229120500_katalog_seri_ekle_liste_sira'
const oku = (...p: string[]): string => readFileSync(join(KOK, ...p), 'utf8').replace(/\r\n/g, '\n')
const MIG = oku('supabase', 'migrations', `${AD}.sql`)
const GERI = oku('scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`)
const ESKI = oku('supabase', 'migrations', '20261225120000_panel_liste_rpc_genisleme.sql')
/** Yorum satırları atılmış gövde: başlık notları yasak adları anabilir, kod anmamalı. */
const KOD = MIG.split('\n').filter((s) => !s.trim().startsWith('--')).join('\n')

function islev(kaynak: string, ad: string, son: string): string {
  const bas = kaynak.indexOf(`create or replace function public.${ad}(`)
  expect(bas, `${ad} tanımı yok`).toBeGreaterThanOrEqual(0)
  const bit = kaynak.indexOf(son, bas)
  expect(bit).toBeGreaterThan(bas)
  return kaynak.slice(bas, bit)
}

describe('INV-KATALOG-SERI-EKLE-1 · katalog_seri_ekle', () => {
  const SERI = islev(KOD, 'katalog_seri_ekle', '\n$$;')

  it('SECURITY DEFINER, search_path boş, ilk ifade katalog_yetki_coz(…, \'panel\')', () => {
    expect(SERI).toMatch(/security definer/)
    expect(SERI).toMatch(/set search_path = ''/)
    const ilk = SERI.slice(SERI.indexOf('begin') + 5).trim().split('\n').find((s) => s.trim() && !s.trim().startsWith('--')) ?? ''
    expect(ilk).toMatch(/perform public\.katalog_yetki_coz\(p_tenant_id, 'panel'\)/)
    expect(KOD).not.toMatch(/jwt_tenant_id/)
  })

  it('kaynak ve durum istemciden gelmez: sabit panel / taslak; slug_en yalnız ad_en\'den üretilir; açıklama, görsel yazılmaz', () => {
    expect(SERI).toMatch(/'taslak', 'panel'\)/)
    const ekleme = SERI.slice(SERI.indexOf('insert into public.katalog_aile'), SERI.indexOf('returning'))
    expect(ekleme).toMatch(/\(tenant_id, marka_id, kategori_id, ust_aile_id, kod, seri_kodu, ad_tr, ad_en, slug_tr, slug_en, sira, durum, kaynak\)/)
    expect(SERI).not.toMatch(/p_slug_en/)
    for (const yasak of ['aciklama', 'kapak_gorsel_yol', 'seri_kaydi', 'olcu_cizimi']) {
      expect(ekleme, `${yasak} yazılmamalı`).not.toContain(yasak)
    }
  })

  it('aynı ad karşılaştırması noktalama/rakam ayırıcıyı korur (katalog_arama_norm eşitlikte KULLANILMAZ); arşivli seri 23505', () => {
    expect(SERI).not.toMatch(/katalog_arama_norm\(a\.ad_tr\)/)
    expect(SERI).toMatch(/lower\(translate\(btrim\(regexp_replace\(a\.ad_tr, '\\s\+', ' ', 'g'\)\)/)
    expect(SERI).toMatch(/v_mevcut\.durum = 'arsiv'/)
    expect(SERI).toMatch(/'kategori_id', v_mevcut\.kategori_id/)
  })

  it('kod üretimi aksanı ayrıştırır (normalize nfkd), slug_en çakışması 23505', () => {
    expect(SERI).toMatch(/normalize\(v_nrm, nfkd\)/)
    expect(SERI).toMatch(/a\.slug_en = v_slug_en/)
  })

  it('panel kaynaklı seriyi paket yazamaz: BEFORE UPDATE tetiği, yalnız paket etiketlerinde 42501', () => {
    const tg = islev(KOD, 'katalog_aile_panel_sahiplik', '\n$$;')
    expect(tg).toMatch(/old\.kaynak = 'panel'/)
    expect(tg).toMatch(/in \('katalog_betigi', 'unopim_paketi'\)/)
    expect(tg).toMatch(/errcode = '42501'/)
    expect(KOD).toMatch(/create trigger katalog_aile_panel_sahiplik_tg before update on public\.katalog_aile/)
    expect(KOD).toContain('revoke all on function public.katalog_aile_panel_sahiplik() from public, anon, authenticated, service_role;')
  })

  it('katalog.cagiran etiketi yazımdan önce panel, sonra sıfırlanır; kiracı kilidi var', () => {
    const etiket = SERI.indexOf("set_config('katalog.cagiran', 'panel', true)")
    const yaz = SERI.indexOf('insert into public.katalog_aile')
    const sifir = SERI.indexOf("set_config('katalog.cagiran', '', true)")
    expect(etiket).toBeGreaterThan(0)
    expect(yaz).toBeGreaterThan(etiket)
    expect(sifir).toBeGreaterThan(yaz)
    expect(SERI).toMatch(/pg_advisory_xact_lock\(hashtextextended\('katalog:' \|\| p_tenant_id::text, 0\)\)/)
  })

  it('aynı marka + normalleşmiş ad ikinci kez açılmaz (islem var); kod/adres çakışması 23505', () => {
    expect(SERI).toMatch(/= v_nrm/)
    expect(SERI).toMatch(/'islem', 'var'/)
    expect(SERI).toMatch(/errcode = '23505'/)
  })

  it('marka, kategori ve üst aile aynı kiracıda aranır (P0002); hata kodları sözleşmeli', () => {
    expect(SERI).toMatch(/k\.tenant_id = p_tenant_id and k\.id = p_marka_id/)
    expect(SERI).toMatch(/c\.tenant_id = p_tenant_id and c\.id = p_kategori_id/)
    expect(SERI).toMatch(/u\.tenant_id = p_tenant_id and u\.marka_id = p_marka_id and u\.id = p_ust_aile_id/)
    for (const kod of ['22004', '22023', '23505', 'P0002']) expect(SERI).toContain(`errcode = '${kod}'`)
  })

  it('ACL: public, anon, service_role kapalı; yalnız authenticated açık', () => {
    const imza = 'public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text)'
    expect(KOD).toContain(`revoke all on function ${imza} from public, anon, service_role;`)
    expect(KOD).toContain(`grant execute on function ${imza} to authenticated;`)
  })
})

describe('INV-KATALOG-SERI-EKLE-1 · panel model listesi sırası (prototip)', () => {
  const YENI = islev(KOD, 'katalog_panel_model_liste', '\n$fn$;')
  const yorumsuz = (s: string) => s.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
  const ESKI_GOVDE = islev(yorumsuz(ESKI), 'katalog_panel_model_liste', '\n$fn$;')

  it('imza, kapı ve ACL değişmez; yalnız sıra bloğu ve format bağımsız değişkenleri farklıdır', () => {
    const imza = (g: string) => g.slice(0, g.indexOf(') returns jsonb'))
    expect(imza(YENI)).toBe(imza(ESKI_GOVDE))
    expect(YENI).toMatch(/\bbegin\s+perform public\.katalog_yetki_coz\(p_tenant, 'panel'\);/)
    const imzaMetni = 'uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer, uuid, uuid, uuid, text'
    expect(KOD).toContain(`revoke all on function public.katalog_panel_model_liste(${imzaMetni}) from public, anon;`)
    expect(KOD).toContain(`grant execute on function public.katalog_panel_model_liste(${imzaMetni}) to authenticated, service_role;`)
    // sıra dışı satırlar aynı: sıra bloğunu ve format çağrısını çıkar, kalan eşit olmalı
    const sade = (g: string) =>
      g
        .replace(/ {2}v_ikinci := case coalesce\(p_sirala, 'ad'\)[\s\S]*?\n {2}end;\n/, '')
        .replace(/ {2}v_sutun := case coalesce\(p_sirala, 'ad'\)[\s\S]*?\n {2}end;\n/, '')
        .replace(/ {2}v_ikinci text;\n/, '')
        .replace('order by %s %s nulls last, %s, m.id', 'order by %s %s nulls last, m.id')
        .replace('$q$, v_sutun, v_yon, v_ikinci)', '$q$, v_sutun, v_yon)')
        // teslim_gun: satıra YALNIZ alan eklenir (mevcut alanlar ve tipleri aynı)
        .replace('m.kaynak, m.updated_at, m.teslim_gun,', 'm.kaynak, m.updated_at,')
        .replace("'dusuk_stok_esigi', sp.dusuk_stok_esigi,\n          'teslim_gun', sp.teslim_gun\n", "'dusuk_stok_esigi', sp.dusuk_stok_esigi\n")
    expect(sade(YENI)).toBe(sade(ESKI_GOVDE))
  })

  it('sıra: Türkçe ICU, boş ad SKU\'ya düşer, ad_en ve seri değerleri var; ham ad (marka öneki yok)', () => {
    expect(YENI).toContain('collate "tr-TR-x-icu"')
    expect(YENI).toMatch(/when 'ad' then \$s\$coalesce\(nullif\(btrim\(m\.ad_tr\), ''\), m\.sku\) collate/)
    expect(YENI).toMatch(/when 'ad_en' then \$s\$coalesce\(nullif\(btrim\(m\.ad_en\), ''\), nullif\(btrim\(m\.ad_tr\), ''\), m\.sku\) collate "en-GB-x-icu"/)
    expect(YENI).toMatch(/when 'seri' then \$s\$m\.aile_ad_tr collate/)
    expect(YENI).not.toMatch(/marka_ad[^\n]*collate/)
    // kullanıcı girdisi sıra metnine girmez: yalnız kapalı case dalları; bilinmeyen değer hata
    expect(YENI).toMatch(/else null\n {2}end;/)
    expect(YENI).toContain("raise exception 'katalog_panel_model_liste: sıralama geçersiz'")
  })
})

describe('INV-KATALOG-SERI-EKLE-1 · teslim_gun (ürün başına teslim günü)', () => {
  it('kolon nullable integer, 0-365 CHECK (NOT VALID + ayrı VALIDATE), okuma yalnız authenticated', () => {
    expect(KOD).toMatch(/alter table public\.katalog_model add column if not exists teslim_gun integer;/)
    expect(KOD).toMatch(/check \(teslim_gun is null or \(teslim_gun >= 0 and teslim_gun <= 365\)\) not valid;/)
    expect(KOD).toContain('alter table public.katalog_model validate constraint katalog_model_teslim_gun_ck;')
    expect(KOD).toContain('grant select (teslim_gun) on table public.katalog_model to authenticated;')
    expect(KOD).not.toMatch(/grant [^;]*teslim_gun[^;]*to [^;]*anon/)
  })

  it('yalnız panel (Y) kümesine eklenir; P kümesine girmez; kural işlevi dizeyi tam 1 kez değiştirir', () => {
    expect(KOD).toContain("'''teklif_modu,kdv_orani,teslim_gun,durum'''")
    expect(KOD).toMatch(/v_say <> 1/)
    expect(KOD).toMatch(/v_model -> 'y' \? 'teslim_gun'\) or v_model -> 'p' \? 'teslim_gun'/)
    expect(KOD).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })

  it('ürün ekle/güncelle işlevlerine DOKUNULMAZ (kuraldan okurlar); liste satırına alan eklenir', () => {
    expect(KOD).not.toMatch(/create or replace function public\.katalog_urun_(ekle|guncelle)/)
    expect(KOD).toContain("'teslim_gun', sp.teslim_gun")
  })
})

describe('INV-KATALOG-SERI-EKLE-1 · geri alma', () => {
  it('katalog_seri_ekle düşer; liste gövdesi 20261225120000\'daki hâline döner; tek işlem', () => {
    expect(GERI).toContain('drop function if exists public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text);')
    expect(GERI).toContain('drop trigger if exists katalog_aile_panel_sahiplik_tg on public.katalog_aile;')
    expect(GERI).toContain('drop function if exists public.katalog_aile_panel_sahiplik();')
    expect(GERI).toContain(islev(ESKI, 'katalog_panel_model_liste', '\n$fn$;'))
    expect(GERI).toContain('alter table public.katalog_model drop column if exists teslim_gun;')
    expect(GERI).toContain("'''teklif_modu,kdv_orani,teslim_gun,durum'''")
    expect(GERI).toMatch(/^begin;$/m)
    expect(GERI).toMatch(/^commit;$/m)
    expect(GERI).not.toContain('collate "tr-TR-x-icu"')
  })
})
