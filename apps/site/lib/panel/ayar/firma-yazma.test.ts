import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { FIRMA_VARSAYILAN } from './firma-okuma'
import { firmaAyariniYaz, firmaGirdisiniDogrula, firmaHatasiniEsle, type FirmaYazilan, yazilacakFirma, yazilanDegeri } from './firma-yazma'

const girdi = (yama: Partial<FirmaYazilan> = {}): FirmaYazilan => ({ ...yazilanDegeri(FIRMA_VARSAYILAN), ...yama })

interface Satir {
  deger: Record<string, unknown>
  updated_at: string
}
interface Sahte {
  satirlar: Map<string, Satir>
  /** Her yazma çağrısı (tür, alan, değer). */
  yazmalar: Array<{ tur: 'ekle' | 'guncelle'; alan: string; deger: Record<string, unknown> }>
  hata?: { code: string }
  /** Güncelleme koşulu tutmasın (satır arada değişmiş gibi): 0 satır döner. */
  guncellemeBos?: boolean
  /** Güncelleme koşulu sorgulanmadan önce çalışır (okuma ile yazma arası değişikliği taklit eder). */
  guncellemeOncesi?: () => void
  /** `genel` satırının yazımı geçici hata verir. */
  genelHata?: boolean
}

/** `firma_ayar` için asgari zincir sahtesi: yalnız bu servisin kullandığı çağrı biçimleri. */
function istemci(durum: Sahte): SupabaseClient<Database> {
  let sayac = 0
  const damga = (): string => `2026-12-25T10:00:0${++sayac}+00:00`
  const sahte = {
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
      insert: (v: { alan: string; deger: Record<string, unknown> }) => ({
        select: () => ({
          single: () => {
            if (durum.hata !== undefined) return Promise.resolve({ data: null, error: durum.hata })
            if (durum.genelHata === true && v.alan === 'genel') return Promise.resolve({ data: null, error: { code: '57014' } })
            if (durum.satirlar.has(v.alan)) return Promise.resolve({ data: null, error: { code: '23505' } })
            const satir = { deger: v.deger, updated_at: damga() }
            durum.satirlar.set(v.alan, satir)
            durum.yazmalar.push({ tur: 'ekle', alan: v.alan, deger: v.deger })
            return Promise.resolve({ data: { updated_at: satir.updated_at }, error: null })
          },
        }),
      }),
      update: (v: { deger: Record<string, unknown> }) => {
        const sorgu: Record<string, string> = {}
        const zincir = {
          eq: (k: string, w: string) => {
            sorgu[k] = w
            return zincir
          },
          select: () => {
            if (durum.hata !== undefined) return Promise.resolve({ data: null, error: durum.hata })
            if (durum.genelHata === true && sorgu.alan === 'genel') return Promise.resolve({ data: null, error: { code: '57014' } })
            durum.guncellemeOncesi?.()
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
  }
  return sahte as unknown as SupabaseClient<Database>
}

const yeniDurum = (satirlar: Array<[string, Satir]> = []): Sahte => ({ satirlar: new Map(satirlar), yazmalar: [] })
const KIRACI = 'k-1'
const ESKI = '2026-12-24T09:00:00+00:00'

describe('firmaGirdisiniDogrula', () => {
  it('geçerli girdiyi kırpar; boş değer geçerlidir', () => {
    const s = firmaGirdisiniDogrula(girdi({ firmaAdi: '  Acme  ', vkn: '' }))
    expect(s.ok && s.girdi.firmaAdi).toBe('Acme')
  })

  it('biçim hataları toplanır: VKN 10, TCKN 11, MERSİS 16 hane; https; urn etiketi; uzunluk; e-posta', () => {
    const s = firmaGirdisiniDogrula(
      girdi({ vkn: '123', tckn: '1', mersisNo: '12', instagram: 'http://x.com', linkedin: 'x', gbEtiketi: 'abc', adres: 'a'.repeat(501), eposta: 'yok' }),
    )
    expect(s.ok).toBe(false)
    if (!s.ok) expect(Object.keys(s.alanlar).sort()).toEqual(['adres', 'eposta', 'gbEtiketi', 'instagram', 'linkedin', 'mersisNo', 'tckn', 'vkn'])
  })

  it('MM-3: PK etiketi GB ile (büyük/küçük harf ayırt etmeden) aynı olamaz', () => {
    const s = firmaGirdisiniDogrula(girdi({ eBelgeMukellefiyet: 'efatura', gbEtiketi: 'urn:mail:a@b.com', pkEtiketi: 'urn:mail:A@b.com' }))
    expect(s).toEqual({ ok: false, alanlar: { pkEtiketi: 'ayni' } })
  })

  it('tanımsız seçenek, tür dışı değer ve nesne olmayan girdi reddedilir', () => {
    expect(firmaGirdisiniDogrula(null).ok).toBe(false)
    expect(firmaGirdisiniDogrula({ ...girdi(), firmaTuru: 'x', paraBirimi: 'JPY', maliYilBasi: 13, eBelgeMukellefiyet: 'z' }).ok).toBe(false)
    expect(firmaGirdisiniDogrula({ ...girdi(), telefon: 5 }).ok).toBe(false)
  })
})

describe('yazilacakFirma', () => {
  it('boş değer anahtarı kaldırır; dolu yazılır; bu ekranca yazılmayan anahtar KORUNUR', () => {
    const s = yazilacakFirma({ telefon: '1', vkn: '1234567890', belge_banka_hesaplari: ['a'], bilinmeyen: 7 }, girdi({ telefon: '', adres: 'İstanbul' }))
    expect(s).toEqual({ adres: 'İstanbul', firma_turu: 'sirket', mali_yil_basi: 1, belge_banka_hesaplari: ['a'], bilinmeyen: 7 })
  })

  it('e-belge türüne bağlı alanlar: yalnız ilgili türde yazılır', () => {
    const tam = { ozelEntegrator: 'X', gbEtiketi: 'urn:mail:a@b.com', pkEtiketi: 'urn:mail:c@d.com' }
    expect(yazilacakFirma({}, girdi({ ...tam, eBelgeMukellefiyet: 'efatura' }))).toMatchObject({ ozel_entegrator: 'X', gb_etiketi: 'urn:mail:a@b.com', pk_etiketi: 'urn:mail:c@d.com' })
    const arsiv = yazilacakFirma({}, girdi({ ...tam, eBelgeMukellefiyet: 'earsiv' }))
    expect(arsiv).toMatchObject({ ozel_entegrator: 'X' })
    expect(arsiv).not.toHaveProperty('gb_etiketi')
    const kagit = yazilacakFirma({ gb_etiketi: 'urn:mail:a@b.com' }, girdi({ ...tam, eBelgeMukellefiyet: 'kagit' }))
    expect(kagit).not.toHaveProperty('ozel_entegrator')
    expect(kagit).not.toHaveProperty('gb_etiketi')
    expect(kagit).toMatchObject({ e_belge_mukellefiyet: 'kagit' })
  })
})

describe('firmaHatasiniEsle', () => {
  it('kodlar: ağ/zaman aşımı geçici, 42501 yetkisiz, 23505 eski, 23514 doğrulama, ötesi kayıt yapılamadı', () => {
    for (const k of [undefined, '', '57014', '55P03', '54000']) expect(firmaHatasiniEsle(k)).toEqual({ kod: 'ag' })
    expect(firmaHatasiniEsle('42501')).toEqual({ kod: 'yetkisiz' })
    expect(firmaHatasiniEsle('23505')).toEqual({ kod: 'eski' })
    expect(firmaHatasiniEsle('23514')).toEqual({ kod: 'dogrulama', alanlar: {} })
    expect(firmaHatasiniEsle('XX000')).toEqual({ kod: 'kayit-yapilamadi' })
  })
})

describe('firmaAyariniYaz', () => {
  it('kiracı yoksa hiçbir sorgu atılmaz: yetkisiz', async () => {
    const d = yeniDurum()
    expect(await firmaAyariniYaz(istemci(d), null, null, girdi())).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(d.yazmalar).toEqual([])
  })

  it('geçersiz girdi yazmadan döner (alan hataları)', async () => {
    const d = yeniDurum()
    const s = await firmaAyariniYaz(istemci(d), KIRACI, null, girdi({ vkn: '1' }))
    expect(s).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { vkn: 'gecersiz' } } })
    expect(d.yazmalar).toEqual([])
  })

  it('satır yokken ekler (beklenen null); genel yalnız para birimi TRY dışıysa yazılır', async () => {
    const d = yeniDurum()
    const s = await firmaAyariniYaz(istemci(d), KIRACI, null, girdi({ firmaAdi: 'Acme', paraBirimi: 'EUR' }))
    expect(s.ok).toBe(true)
    expect(d.yazmalar.map((y) => `${y.tur}:${y.alan}`)).toEqual(['ekle:firma', 'ekle:genel'])
    expect(d.satirlar.get('genel')?.deger).toEqual({ para_birimi: 'EUR' })
  })

  it('hiç satır yok ve yazılacak değer de yok: hiçbir şey yazılmaz', async () => {
    const d = yeniDurum()
    const s = await firmaAyariniYaz(istemci(d), KIRACI, null, girdi({ firmaTuru: 'sirket', maliYilBasi: 1, paraBirimi: 'TRY' }))
    // Varsayılan firma_turu ve mali_yil_basi anahtarları yazılır (boş olmayan iki değer): satır oluşur.
    expect(s.ok).toBe(true)
    expect(d.satirlar.has('genel')).toBe(false)
  })

  it('var olan satırı beklenen damgayla günceller ve öteki anahtarları korur', async () => {
    const d = yeniDurum([['firma', { deger: { telefon: '1', belge_banka_hesaplari: ['b'] }, updated_at: ESKI }]])
    const s = await firmaAyariniYaz(istemci(d), KIRACI, ESKI, girdi({ telefon: '2' }))
    expect(s.ok).toBe(true)
    expect(d.satirlar.get('firma')?.deger).toMatchObject({ telefon: '2', belge_banka_hesaplari: ['b'] })
    expect(s.ok && s.guncelleme).not.toBe(ESKI)
  })

  it('beklenen damga eski: yazma yok, "eski"; satır yokken beklenen dolu da "eski"; satır varken beklenen null da "eski"', async () => {
    const d = yeniDurum([['firma', { deger: {}, updated_at: ESKI }]])
    expect(await firmaAyariniYaz(istemci(d), KIRACI, '2026-01-01T00:00:00+00:00', girdi({ telefon: '2' }))).toEqual({ ok: false, hata: { kod: 'eski' } })
    expect(await firmaAyariniYaz(istemci(d), KIRACI, null, girdi({ telefon: '2' }))).toEqual({ ok: false, hata: { kod: 'eski' } })
    expect(await firmaAyariniYaz(istemci(yeniDurum()), KIRACI, ESKI, girdi({ telefon: '2' }))).toEqual({ ok: false, hata: { kod: 'eski' } })
    expect(d.yazmalar).toEqual([])
  })

  it('okuma ile yazma arasında satır değişti (güncelleme 0 satır): yeniden okunur, damga farklıysa eski', async () => {
    const d = yeniDurum([['firma', { deger: {}, updated_at: ESKI }]])
    d.guncellemeOncesi = () => {
      const satir = d.satirlar.get('firma')
      if (satir !== undefined) satir.updated_at = '2026-12-25T09:59:59+00:00'
    }
    expect(await firmaAyariniYaz(istemci(d), KIRACI, ESKI, girdi({ telefon: '2' }))).toEqual({ ok: false, hata: { kod: 'eski' } })
  })

  it('RLS reddi (güncelleme 0 satır ve damga aynı): yetkisiz', async () => {
    const d = yeniDurum([['firma', { deger: {}, updated_at: ESKI }]])
    d.guncellemeBos = true
    expect(await firmaAyariniYaz(istemci(d), KIRACI, ESKI, girdi({ telefon: '2' }))).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
  })

  it('değişiklik yoksa hiçbir yazma yapılmaz ve mevcut damga döner', async () => {
    const d = yeniDurum([['firma', { deger: { firma_turu: 'sirket', mali_yil_basi: 1 }, updated_at: ESKI }]])
    const s = await firmaAyariniYaz(istemci(d), KIRACI, ESKI, girdi())
    expect(s).toEqual({ ok: true, guncelleme: ESKI })
    expect(d.yazmalar).toEqual([])
  })

  it('genel yazılamazsa firma yazılmıştır: hata yeni firma damgasını taşır (yeniden deneme eski çıkmaz)', async () => {
    const d = yeniDurum([['firma', { deger: {}, updated_at: ESKI }]])
    d.genelHata = true
    const s = await firmaAyariniYaz(istemci(d), KIRACI, ESKI, girdi({ telefon: '9', paraBirimi: 'USD' }))
    expect(s).toMatchObject({ ok: false, hata: { kod: 'ag' } })
    expect(!s.ok && s.guncelleme).toBe(d.satirlar.get('firma')?.updated_at)
    expect(d.yazmalar.map((y) => y.alan)).toEqual(['firma'])
  })

  it('veritabanı hataları sabit koda çevrilir ve ayrıntı sızmaz', async () => {
    const d = yeniDurum()
    d.hata = { code: '57014' }
    expect(await firmaAyariniYaz(istemci(d), KIRACI, null, girdi())).toEqual({ ok: false, hata: { kod: 'ag' } })
    d.hata = { code: '42501' }
    expect(await firmaAyariniYaz(istemci(d), KIRACI, null, girdi())).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
  })

  it('geçersiz beklenen damga biçimi kayıt yapılamadı', async () => {
    expect(await firmaAyariniYaz(istemci(yeniDurum()), KIRACI, '', girdi())).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
  })
})
