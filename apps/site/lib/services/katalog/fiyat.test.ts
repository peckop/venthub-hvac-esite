// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  FIYAT_KIMLIK_SINIRI,
  FIYAT_YUZEYLERI,
  FiyatKimlikSinirHatasi,
  fiyatGosterilirMi,
  vitrinFiyatlari,
  type FiyatYuzeyi,
} from './fiyat'
import { sahteVeritabani, type RpcYaniti } from './test-destek'

/**
 * URN-188 D4: fiyat süzgeci (`vitrin_fiyat`). RPC henüz yok (ALT-276 yazacak); testler taslak imzaya karşı sahte istemciyle
 * koşar: `vitrin_fiyat(uuid[])` → satır başına { model_id, net, brut, para_birimi }; teklif modu / yayında değil / satış kipi
 * kapalı ise net ve brüt NULL (taslak §2). Parametre adı ve dönüş kolon adları taslakta YAZILI DEĞİL: `fiyat.ts`teki
 * `VitrinFiyatArgumanlari` ve `VitrinFiyatSatiri` ALT-276 ile uyuşturulacak; bu dosyada o adlar `satir()` yardımcılarında,
 * `p_model_idleri` testinde ve RPC yanıt fikstürlerinde geçer.
 */
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

type Satir = { model_id: string; net: number | null; brut: number | null; para_birimi: string | null }

function istemci(yanit: RpcYaniti) {
  return sahteVeritabani({ tablolar: {}, rpcler: { vitrin_fiyat: yanit } })
}

/** Gerçek RPC'nin sözleşmesi: istenen her kimlik için satır döner (yayında değilse NULL fiyatlı). */
function satirlarla(satirlar: readonly Satir[]): RpcYaniti {
  return () => ({ data: satirlar, error: null })
}

function kimlikler(adet: number): string[] {
  return Array.from({ length: adet }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
}

describe('vitrinFiyatlari: kimlik sınırı, boş girdi, yinelenen kimlik', () => {
  it('101 benzersiz kimlik tipli hata verir ve RPC çağrılmaz', async () => {
    const { istemci: db, rpcCagrilari } = istemci(satirlarla([]))
    const sonuc = vitrinFiyatlari(db, kimlikler(FIYAT_KIMLIK_SINIRI + 1))
    await expect(sonuc).rejects.toBeInstanceOf(FiyatKimlikSinirHatasi)
    await expect(sonuc).rejects.toMatchObject({ name: 'FiyatKimlikSinirHatasi', istenen: 101, sinir: 100 })
    expect(rpcCagrilari).toHaveLength(0)
  })

  it('tam 100 kimlik geçer ve RPC tek çağrıda hepsini alır', async () => {
    const { istemci: db, rpcCagrilari } = istemci(satirlarla([]))
    await vitrinFiyatlari(db, kimlikler(FIYAT_KIMLIK_SINIRI))
    expect(rpcCagrilari).toHaveLength(1)
    const gonderilen = rpcCagrilari[0]?.args
    expect(Object.values(gonderilen ?? {})[0]).toHaveLength(100)
  })

  it('boş dizi RPC çağırmaz ve boş sonuç verir', async () => {
    const { istemci: db, rpcCagrilari } = istemci(satirlarla([]))
    const sonuc = await vitrinFiyatlari(db, [])
    expect(sonuc.size).toBe(0)
    expect(rpcCagrilari).toHaveLength(0)
  })

  it('yinelenen kimlikler tekilleşir: RPC her kimliği bir kez, ilk görülme sırasıyla alır', async () => {
    const { istemci: db, rpcCagrilari } = istemci(satirlarla([]))
    await vitrinFiyatlari(db, [B, A, B, A, C])
    expect(rpcCagrilari).toHaveLength(1)
    expect(Object.values(rpcCagrilari[0]?.args ?? {})).toEqual([[B, A, C]])
  })

  it('sınır tekilleştirmeden SONRA sayılır: 150 kimlik ama 3 benzersiz ise hata yoktur', async () => {
    const { istemci: db, rpcCagrilari } = istemci(satirlarla([]))
    const tekrarli = Array.from({ length: 150 }, (_, i) => [A, B, C][i % 3] ?? A)
    await vitrinFiyatlari(db, tekrarli)
    expect(rpcCagrilari).toHaveLength(1)
  })

  it('RPC parametre adı p_model_idleri (taslakta adı yok; ALT-276 farklı yazarsa tek burası ve fiyat.ts güncellenir)', async () => {
    const { istemci: db, rpcCagrilari } = istemci(satirlarla([]))
    await vitrinFiyatlari(db, [A])
    expect(rpcCagrilari).toEqual([{ ad: 'vitrin_fiyat', args: { p_model_idleri: [A] } }])
  })
})

describe('vitrinFiyatlari: sonuç eşleme (fiyat ya da teklif; yarım fiyat sızmaz)', () => {
  // Beklenen değerler taslak §2 çözülmüş örneğinden: net 101680.55, KDV yüzde 20, brüt 122016.66 (hesap koddan değil taslaktan).
  it('net ve brüt doluysa fiyat durumu verir', async () => {
    const { istemci: db } = istemci(satirlarla([{ model_id: A, net: 101680.55, brut: 122016.66, para_birimi: 'TRY' }]))
    const sonuc = await vitrinFiyatlari(db, [A])
    expect(sonuc.get(A)).toEqual({ durum: 'fiyat', net: 101680.55, brut: 122016.66, para: 'TRY' })
  })

  it('net ve brüt NULL ise teklif durumu verir ve nesnede fiyat alanı hiç yoktur (RSC yüküne fiyat girmez)', async () => {
    const { istemci: db } = istemci(satirlarla([{ model_id: A, net: null, brut: null, para_birimi: 'TRY' }]))
    const teklif = (await vitrinFiyatlari(db, [A])).get(A)
    expect(teklif).toEqual({ durum: 'teklif' })
    expect(Object.keys(teklif ?? {})).toEqual(['durum'])
  })

  it.each([
    ['net dolu, brüt NULL', 1000, null],
    ['net NULL, brüt dolu', null, 1200],
  ])('%s: teklif durumudur, dolu olan tutar da sonuca girmez', async (_ad, net, brut) => {
    const { istemci: db } = istemci(satirlarla([{ model_id: A, net, brut, para_birimi: 'TRY' }]))
    const teklif = (await vitrinFiyatlari(db, [A])).get(A)
    expect(teklif).toEqual({ durum: 'teklif' })
    expect(JSON.stringify(teklif)).not.toMatch(/1000|1200/)
  })

  it('RPC satır döndürmediği kimlik teklif sayılır (yayında olmayan ya da olmayan model fiyat göstermez)', async () => {
    const { istemci: db } = istemci(satirlarla([{ model_id: A, net: 1000, brut: 1200, para_birimi: 'TRY' }]))
    const sonuc = await vitrinFiyatlari(db, [A, B])
    expect(sonuc.get(A)).toMatchObject({ durum: 'fiyat' })
    expect(sonuc.get(B)).toEqual({ durum: 'teklif' })
  })

  it('istenmeyen kimlik için dönen satır sonuca girmez; sonuç anahtarları tam istenen kimliklerdir', async () => {
    const { istemci: db } = istemci(
      satirlarla([
        { model_id: A, net: 1000, brut: 1200, para_birimi: 'TRY' },
        { model_id: C, net: 5, brut: 6, para_birimi: 'TRY' },
      ]),
    )
    const sonuc = await vitrinFiyatlari(db, [A, B])
    expect([...sonuc.keys()]).toEqual([A, B])
  })

  it('veri null ve hata yoksa istenen her kimlik teklif olur', async () => {
    const { istemci: db } = istemci(() => ({ data: null, error: null }))
    const sonuc = await vitrinFiyatlari(db, [A, B])
    expect([...sonuc.values()]).toEqual([{ durum: 'teklif' }, { durum: 'teklif' }])
  })
})

/**
 * rendering-cache-standard §2 tablosundan birebir (beklenen değerler cetvelden elle alınmıştır, koddan türetilmemiştir):
 *  PDP + varyant seçici EVET · kart, kategori, keşif, marka, ana sayfa, arama HAYIR · sepet, checkout, sipariş özeti EVET ·
 *  admin ve hesabım cetvelde EVET (fiyat görünür) ama vitrin_fiyat'ı çağırmaz → HAYIR (OPS kararı 12 Ara).
 *  `json-ld-offer`: taslak §2 JSON-LD Offer'ı PDP ailesinde sayar.
 */
const BEKLENEN_YUZEYLER: ReadonlyArray<readonly [FiyatYuzeyi, boolean]> = [
  ['pdp', true],
  ['varyant-secici', true],
  ['json-ld-offer', true],
  ['sepet', true],
  ['odeme', true],
  ['siparis-ozeti', true],
  // OPS kararı 12 Ara: fiyatı görürler ama vitrin_fiyat'tan değil, kendi servislerinden okurlar.
  ['hesabim', false],
  ['admin', false],
  ['aile-karti', false],
  ['model-karti', false],
  ['kategori', false],
  ['kesif', false],
  ['marka', false],
  ['ana-sayfa', false],
  ['arama', false],
]

describe('fiyat yüzeyleri (rendering-cache-standard §2)', () => {
  it.each(BEKLENEN_YUZEYLER)('%s -> fiyat gösterilir mi: %s', (yuzey, beklenen) => {
    expect(fiyatGosterilirMi(yuzey)).toBe(beklenen)
  })

  it('yüzey kümesi tam beklenen kümedir: yeni yüzey bu listeye ve cetvele bilinçli eklenir', () => {
    expect(Object.keys(FIYAT_YUZEYLERI).sort()).toEqual(BEKLENEN_YUZEYLER.map(([yuzey]) => yuzey).sort())
  })

  it.each(['bilinmeyen', '', 'toString', 'constructor', '__proto__', 'PDP'])('bilinmeyen yüzey %j KAPALIdır (fail-closed)', (ad) => {
    expect(fiyatGosterilirMi(ad as FiyatYuzeyi)).toBe(false)
  })
})

describe('vitrinFiyatlari: hata yolları (hata yutulmaz)', () => {
  it('RPC hatası KatalogOkumaHatasi olarak yükselir; kod korunur, boş sonuca çevrilmez', async () => {
    const { istemci: db } = istemci(() => ({ data: null, error: { message: 'permission denied for function vitrin_fiyat', code: '42501' } }))
    await expect(vitrinFiyatlari(db, [A])).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'vitrin_fiyat', kod: '42501' })
  })

  it.each([
    ['para birimi NULL', { model_id: A, net: 1000, brut: 1200, para_birimi: null }],
    ['para birimi üç büyük harf değil', { model_id: A, net: 1000, brut: 1200, para_birimi: 'try' }],
    ['net sayı değil (metin)', { model_id: A, net: '1000.00', brut: 1200, para_birimi: 'TRY' }],
    ['brüt sonsuz', { model_id: A, net: 1000, brut: Number.POSITIVE_INFINITY, para_birimi: 'TRY' }],
  ])('sözleşme ihlali: %s -> KatalogOkumaHatasi (belirsiz fiyat çizilmez, teklife de sessizce çevrilmez)', async (_ad, satir) => {
    const { istemci: db } = istemci(() => ({ data: [satir], error: null }))
    await expect(vitrinFiyatlari(db, [A])).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'vitrin_fiyat' })
  })

  it('aynı model için iki satır dönerse sözleşme ihlalidir (hangi fiyatın doğru olduğu bilinemez)', async () => {
    const { istemci: db } = istemci(
      satirlarla([
        { model_id: A, net: 1000, brut: 1200, para_birimi: 'TRY' },
        { model_id: A, net: 900, brut: 1080, para_birimi: 'TRY' },
      ]),
    )
    await expect(vitrinFiyatlari(db, [A])).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'vitrin_fiyat' })
  })
})
