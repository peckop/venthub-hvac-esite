import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { seriMarkaZorunluYaz } from './magaza-yazma'

interface Satir {
  deger: Record<string, unknown>
  updated_at: string
}
interface Sahte {
  satirlar: Map<string, Satir>
  yazmalar: Array<{ tur: 'ekle' | 'guncelle'; alan: string; deger: Record<string, unknown> }>
  /** Gönderilen insert/update gövdelerinin anahtarları (kolon izni: insert tenant_id, alan, deger; update deger). */
  govdeler: string[][]
  hata?: { code: string }
  /** Güncelleme koşulu tutmasın (politika reddi gibi): 0 satır döner, satır ve damga aynı kalır. */
  guncellemeBos?: boolean
}

/** `firma_ayar` için asgari zincir sahtesi (firma-yazma.test.ts ile aynı biçim; yalnız bu servisin çağrıları). */
function istemci(durum: Sahte): SupabaseClient<Database> {
  let sayac = 0
  const damga = (): string => `2026-12-30T10:00:0${++sayac}+00:00`
  return {
    from: () => ({
      select: () => {
        const sorgu: Record<string, string> = {}
        const zincir = {
          eq: (k: string, v: string) => {
            sorgu[k] = v
            return zincir
          },
          maybeSingle: () => {
            if (durum.hata !== undefined) return Promise.resolve({ data: null, error: durum.hata })
            const satir = durum.satirlar.get(sorgu.alan ?? '')
            return Promise.resolve({ data: satir === undefined ? null : { deger: satir.deger, updated_at: satir.updated_at }, error: null })
          },
        }
        return zincir
      },
      insert: (v: { alan: string; deger: Record<string, unknown> }) => (durum.govdeler.push(Object.keys(v).sort()), {
        select: () => ({
          single: () => {
            if (durum.hata !== undefined) return Promise.resolve({ data: null, error: durum.hata })
            if (durum.satirlar.has(v.alan)) return Promise.resolve({ data: null, error: { code: '23505' } })
            const satir = { deger: v.deger, updated_at: damga() }
            durum.satirlar.set(v.alan, satir)
            durum.yazmalar.push({ tur: 'ekle', alan: v.alan, deger: v.deger })
            return Promise.resolve({ data: { updated_at: satir.updated_at }, error: null })
          },
        }),
      }),
      update: (v: { deger: Record<string, unknown> }) => {
        durum.govdeler.push(Object.keys(v).sort())
        const sorgu: Record<string, string> = {}
        const zincir = {
          eq: (k: string, w: string) => {
            sorgu[k] = w
            return zincir
          },
          select: () => {
            if (durum.hata !== undefined) return Promise.resolve({ data: null, error: durum.hata })
            const satir = durum.satirlar.get(sorgu.alan ?? '')
            if (durum.guncellemeBos === true || satir === undefined || satir.updated_at !== sorgu.updated_at) return Promise.resolve({ data: [], error: null })
            satir.deger = v.deger
            satir.updated_at = damga()
            durum.yazmalar.push({ tur: 'guncelle', alan: sorgu.alan ?? '', deger: v.deger })
            return Promise.resolve({ data: [{ updated_at: satir.updated_at }], error: null })
          },
        }
        return zincir
      },
    }),
  } as never
}

const yeniDurum = (satirlar: Array<[string, Satir]> = []): Sahte => ({ satirlar: new Map(satirlar), govdeler: [], yazmalar: [] })
const KIRACI = 'k-1'
const ESKI = '2026-12-24T09:00:00+00:00'
const MAGAZA_DEGERI = { satis_kipi: 'teklif', kisa_tanitim: 'Tanıtım', kart_acik: true, taksit_azami: 6, seri_marka_zorunlu: true }

describe('seriMarkaZorunluYaz', () => {
  it('kiracı yoksa hiçbir sorgu atılmaz ve yetkisiz döner', async () => {
    const d = yeniDurum()
    expect(await seriMarkaZorunluYaz(istemci(d), null, null, false)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(d.yazmalar).toEqual([])
  })

  it('mantıksal olmayan değer doğrulama hatasıdır (yazılmaz)', async () => {
    const d = yeniDurum([['magaza', { deger: MAGAZA_DEGERI, updated_at: ESKI }]])
    for (const bozuk of ['false', 0, null, undefined, {}]) {
      expect(await seriMarkaZorunluYaz(istemci(d), KIRACI, ESKI, bozuk)).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { seri_marka_zorunlu: 'gecersiz' } } })
    }
    expect(d.yazmalar).toEqual([])
  })

  it('YALNIZ bu anahtar değişir: magaza satırındaki öbür alanlar olduğu gibi korunur ve yeni damga döner', async () => {
    const d = yeniDurum([['magaza', { deger: { ...MAGAZA_DEGERI }, updated_at: ESKI }]])
    const sonuc = await seriMarkaZorunluYaz(istemci(d), KIRACI, ESKI, false)
    expect(sonuc).toEqual({ ok: true, guncelleme: '2026-12-30T10:00:01+00:00' })
    expect(d.yazmalar).toEqual([{ tur: 'guncelle', alan: 'magaza', deger: { ...MAGAZA_DEGERI, seri_marka_zorunlu: false } }])
    expect(d.govdeler).toEqual([['deger']])
  })

  it('satır yoksa (beklenen null) tek anahtarlı satır eklenir; kolon izni: tenant_id, alan, deger', async () => {
    const d = yeniDurum()
    const sonuc = await seriMarkaZorunluYaz(istemci(d), KIRACI, null, false)
    expect(sonuc.ok).toBe(true)
    expect(d.yazmalar).toEqual([{ tur: 'ekle', alan: 'magaza', deger: { seri_marka_zorunlu: false } }])
    expect(d.govdeler).toEqual([['alan', 'deger', 'tenant_id']])
  })

  it('değer zaten aynıysa yazılmaz ve mevcut damga döner', async () => {
    const d = yeniDurum([['magaza', { deger: { ...MAGAZA_DEGERI }, updated_at: ESKI }]])
    expect(await seriMarkaZorunluYaz(istemci(d), KIRACI, ESKI, true)).toEqual({ ok: true, guncelleme: ESKI })
    expect(d.yazmalar).toEqual([])
  })

  it('iyimser kilit: istemcinin okuduğu damga bugünküyle aynı değilse eski döner, hiçbir şey yazılmaz', async () => {
    const d = yeniDurum([['magaza', { deger: { ...MAGAZA_DEGERI }, updated_at: '2026-12-30T09:00:00+00:00' }]])
    expect(await seriMarkaZorunluYaz(istemci(d), KIRACI, ESKI, false)).toEqual({ ok: false, hata: { kod: 'eski' } })
    // Satır yokken istemci bir damga bekliyorsa da (satır silinmiş) eski.
    expect(await seriMarkaZorunluYaz(istemci(yeniDurum()), KIRACI, ESKI, false)).toEqual({ ok: false, hata: { kod: 'eski' } })
    expect(d.yazmalar).toEqual([])
  })

  it('beklenen damga biçimi bozuksa yazılmaz', async () => {
    const d = yeniDurum([['magaza', { deger: { ...MAGAZA_DEGERI }, updated_at: ESKI }]])
    for (const bozuk of ['', 'x'.repeat(41)]) {
      expect(await seriMarkaZorunluYaz(istemci(d), KIRACI, bozuk, false)).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    }
    expect(d.yazmalar).toEqual([])
  })

  it('yetki: güncelleme politikası reddederse (0 satır, damga aynı) yetkisiz döner; 42501 de yetkisiz', async () => {
    const reddedilen = yeniDurum([['magaza', { deger: { ...MAGAZA_DEGERI }, updated_at: ESKI }]])
    reddedilen.guncellemeBos = true
    expect(await seriMarkaZorunluYaz(istemci(reddedilen), KIRACI, ESKI, false)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(reddedilen.satirlar.get('magaza')?.deger).toEqual(MAGAZA_DEGERI)
    const hataliOkuma = yeniDurum()
    hataliOkuma.hata = { code: '42501' }
    expect(await seriMarkaZorunluYaz(istemci(hataliOkuma), KIRACI, null, false)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
  })

  it('ağ ve bilinmeyen veritabanı hataları sabit koda eşlenir (ham mesaj sızmaz)', async () => {
    const ag = yeniDurum()
    ag.hata = { code: '57014' }
    expect(await seriMarkaZorunluYaz(istemci(ag), KIRACI, null, false)).toEqual({ ok: false, hata: { kod: 'ag' } })
    const bilinmeyen = yeniDurum()
    bilinmeyen.hata = { code: 'XX000' }
    expect(await seriMarkaZorunluYaz(istemci(bilinmeyen), KIRACI, null, false)).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
  })
})
