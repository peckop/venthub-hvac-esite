// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT417-FIRMA-AYAR-1 · ALT-417 migration'ının (firma_ayar: firma, magaza, bayi alanları) METİN değişmezleri (veritabanı gerektirmez).
 * Davranış (kısıt kabul/ret, yetki matrisi, kiracı sızması, geri alma ve yeniden ileri) yerel PostgreSQL 17 gölge sınamasında ölçüldü; bu dosya
 * "alan listesi geri daraldı", "yazma yetkisi modüle kaydı", "bayi okuması açıldı", "anahtar sözlüğü sessizce değişti" gibi sabotajları CI'da yakalar.
 * Emsal: erp1a-yetki-ayar.test.ts (INV-ERP1A-1).
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261224170000'
const AD = `${DAMGA}_firma_ayar_firma_magaza_bayi`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const KOD = kodMetni(MIG)
const GERI_KOD = kodMetni(GERI)

/** Anahtar sözlüğü: migration'daki $j$ ... $j$ JSON'u. */
const SOZLUK = JSON.parse(/\$j\$([\s\S]*?)\$j\$/.exec(MIG)?.[1] ?? '{}') as Record<string, Record<string, string>>

/** Bir politikanın gövdesi (create policy adı ... ; sonuna kadar). */
function politika(sql: string, ad: string): string {
  const bas = sql.indexOf(`create policy ${ad} `)
  expect(bas).toBeGreaterThanOrEqual(0)
  const son = sql.indexOf('\ndrop policy', bas + 1)
  const bitis = son === -1 ? sql.indexOf('\ncommit;', bas) : son
  return sql.slice(bas, bitis === -1 ? undefined : bitis).replace(/\s+/g, ' ')
}

describe('INV-ALT417-FIRMA-AYAR-1 · migration dosyası', () => {
  it('14 haneli damga, geri alma dosyası aynı damgayla var, damga tek', () => {
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları begin öncesinde, tek begin/commit', () => {
    expect(KOD).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((KOD.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((KOD.match(/^\s*commit;/gm) ?? []).length).toBe(1)
  })

  it('alan kısıtı: yedi eski alan aynen + firma, magaza, bayi; NOT VALID, VALIDATE bloğun ve işlemin dışında (squawk INV-MIGRATION-3)', () => {
    expect(KOD).toContain("check (alan in ('cari', 'donem', 'teklif', 'stok', 'bildirim', 'gorunum', 'genel', 'firma', 'magaza', 'bayi')) not valid;")
    const blokSonu = KOD.indexOf('$k$;')
    expect(blokSonu).toBeGreaterThan(0)
    const dogrula = [...KOD.matchAll(/validate constraint (\w+);/g)]
    expect(dogrula.map((m) => m[1])).toEqual(['firma_ayar_alan_ck', 'firma_ayar_deger_bicim_ck'])
    const commit = KOD.indexOf('commit;')
    for (const m of dogrula) {
      expect(m.index).toBeGreaterThan(blokSonu)
      expect(m.index).toBeGreaterThan(commit)
    }
    expect((KOD.match(/\bnot valid;/g) ?? []).length).toBe(2)
  })

  it('biçim kısıtı: gorunum ve genel dalları aynen korunur, üç yeni alan yardımcıyı çağırır', () => {
    expect(KOD).toContain("(deger - array['tema', 'logo_yolu', 'birincil_renk', 'ikincil_renk']) = '{}'::jsonb")
    expect(KOD).toContain("(deger - array['varsayilan_dil', 'para_birimi']) = '{}'::jsonb")
    expect(KOD).toContain("(deger ->> 'para_birimi') in ('TRY', 'USD', 'EUR')")
    for (const a of ['firma', 'magaza', 'bayi']) {
      expect(KOD).toContain(`when '${a}' then public.firma_ayar_bicim_gecerli(alan, deger)`)
    }
  })

  it('yardımcı: IMMUTABLE, SECURITY INVOKER (DEFINER yok), search_path boş, anon ve public çalıştıramaz', () => {
    expect(KOD).toMatch(/create or replace function public\.firma_ayar_bicim_gecerli\(p_alan text, p_deger jsonb\)\s*returns boolean\s*language plpgsql\s*immutable\s*set search_path = ''/)
    expect(KOD).not.toMatch(/security definer/i)
    expect(KOD).toContain('revoke all on function public.firma_ayar_bicim_gecerli(text, jsonb) from public, anon;')
    expect(KOD).toContain('grant execute on function public.firma_ayar_bicim_gecerli(text, jsonb) to authenticated, service_role;')
  })

  it('anahtar sözlüğü: üç alanın anahtar kümesi sabit (okuyucu kartları bu adlarla yazılır)', () => {
    expect(Object.keys(SOZLUK).sort()).toEqual(['bayi', 'firma', 'magaza'])
    expect(Object.keys(SOZLUK.firma ?? {}).sort()).toEqual(
      ['adres', 'belge_banka_hesaplari', 'calisma_saatleri', 'e_belge_mukellefiyet', 'eposta', 'firma_adi', 'firma_turu', 'gb_etiketi', 'instagram', 'linkedin', 'mali_yil_basi', 'mersis_no', 'ozel_entegrator', 'pk_etiketi', 'telefon', 'ticaret_sicil_no', 'ticaret_unvani', 'tckn', 'vergi_dairesi', 'vkn', 'whatsapp'].sort(),
    )
    expect(Object.keys(SOZLUK.magaza ?? {}).sort()).toEqual(
      ['alici_adi', 'arama_aciklamasi', 'fiyat_gosterimi', 'havale_acik', 'iban', 'kargo_agirlik_siniri', 'kargo_kg_basi', 'kargo_modeli', 'kargo_taban', 'kargo_ucreti', 'kart_acik', 'kisa_tanitim', 'montaj', 'satis_kipi', 'site_basligi', 'stok_bilgisi', 'taksit_azami', 'teslim_suresi_yazisi', 'teslimat_kargo', 'teslimat_magaza', 'teslimat_nakliye', 'ucretsiz_kargo_siniri'].sort(),
    )
    expect(Object.keys(SOZLUK.bayi ?? {}).sort()).toEqual(['basvuru_acik', 'min_siparis_tutari', 'pesin_iskonto', 'risk_asimi', 'vade_gun'])
  })

  it('şartname doğrulamaları (MM-3): hane sayıları, etiket biçimi, 0-100 iskonto, 1-12 mali yıl, satış kipi üç değer', () => {
    expect(SOZLUK.firma?.vkn).toBe('R~^[0-9]{10}$')
    expect(SOZLUK.firma?.tckn).toBe('R~^[0-9]{11}$')
    expect(SOZLUK.firma?.mersis_no).toBe('R~^[0-9]{16}$')
    expect(SOZLUK.firma?.gb_etiketi).toMatch(/^R~\^urn:mail:/)
    expect(SOZLUK.firma?.gb_etiketi).toBe(SOZLUK.firma?.pk_etiketi)
    expect(SOZLUK.firma?.mali_yil_basi).toBe('I~1~12')
    expect(SOZLUK.bayi?.pesin_iskonto).toBe('N~0~100')
    expect(SOZLUK.magaza?.satis_kipi).toBe('E~teklif|satis|ikisi')
    // posta etiketi gönderici etiketinden farklı olmalı
    expect(KOD).toContain("lower(p_deger ->> 'gb_etiketi') = lower(p_deger ->> 'pk_etiketi')")
  })

  it('MM-9: satış kipi kaydına dokunulmaz (site_settings, satis_kipi_oku yazımı yok)', () => {
    expect(KOD).not.toMatch(/site_settings/i)
    expect(KOD).not.toMatch(/satis_kipi_oku/i)
  })

  it('yazma yetkisi: üç alanda da modülsüz firma_ayar eylemi (ekle, değiştir using ve with check)', () => {
    for (const ad of ['firma_ayar_ekle', 'firma_ayar_degistir']) {
      const p = politika(KOD, ad)
      for (const a of ['firma', 'magaza', 'bayi']) {
        const sayi = (p.match(new RegExp(`when '${a}' then \\(select public\\.erp_eylem_k\\('firma_ayar'\\)\\)`, 'g')) ?? []).length
        expect(sayi, `${ad}/${a}`).toBe(ad === 'firma_ayar_degistir' ? 2 : 1)
      }
      expect(p).toContain('else false')
    }
  })

  it('okuma yetkisi: firma ve magaza herhangi modülde gor, bayi yalnız cari gor; yeni alanlar herkese açık değil', () => {
    const p = politika(KOD, 'firma_ayar_okuma')
    expect(p).toContain("when 'firma' then (select public.erp_eylem_k('gor'))")
    expect(p).toContain("when 'magaza' then (select public.erp_eylem_k('gor'))")
    expect(p).toContain("when 'bayi' then (select public.erp_yetki_k('cari', 'gor'))")
    expect(p).not.toMatch(/when '(firma|magaza|bayi)' then true/)
    expect(p).toContain('tenant_id = (select public.erp_kiracim())')
    expect(p).toContain('else false')
  })

  it('mevcut yedi alanın okuma/yazma kolları değişmedi', () => {
    for (const ad of ['firma_ayar_okuma', 'firma_ayar_ekle', 'firma_ayar_degistir']) {
      const yeni = politika(KOD, ad)
      const eski = politika(GERI_KOD, ad)
      for (const kol of ['cari', 'teklif', 'stok', 'donem', 'bildirim', 'gorunum', 'genel']) {
        const re = new RegExp(`when '${kol}' then [^w]*?(?= when | else )`, 'g')
        const tum = (p: string): string[] => [...p.matchAll(re)].map((m) => m[0])
        expect(tum(yeni).length, `${ad}/${kol} kol sayısı`).toBeGreaterThanOrEqual(1)
        expect(tum(yeni), `${ad}/${kol}`).toEqual(tum(eski))
      }
    }
  })

  it('silme politikası ve yeni grant YOK (tablo kalıbı aynı)', () => {
    expect(KOD).not.toMatch(/for delete/i)
    expect(KOD).not.toMatch(/\bgrant\s+(insert|update|select|all)\b[^;]*\bfirma_ayar\b/i)
    expect(KOD).not.toMatch(/to anon\b(?![^;]*firma_ayar_bicim)/i)
  })
})

describe('INV-ALT417-FIRMA-AYAR-1 · geri alma', () => {
  it('guard: yeni alanlarda satır varsa durur; kısıtlar yedi alana ve gorunum/genel dallarına döner; yardımcı düşer', () => {
    expect(GERI_KOD).toContain("alan in ('firma', 'magaza', 'bayi')")
    expect(GERI_KOD).toContain('raise exception')
    expect(GERI_KOD).toContain("check (alan in ('cari', 'donem', 'teklif', 'stok', 'bildirim', 'gorunum', 'genel')) not valid;")
    expect(GERI_KOD).not.toMatch(/'(firma|magaza|bayi)' then/)
    expect(GERI_KOD).toContain('drop function if exists public.firma_ayar_bicim_gecerli(text, jsonb);')
    expect(GERI_KOD).toContain('$guard$')
    expect(GERI_KOD).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect([...GERI_KOD.matchAll(/validate constraint (\w+);/g)].map((m) => m[1])).toEqual(['firma_ayar_alan_ck', 'firma_ayar_deger_bicim_ck'])
  })
})
