// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { etiket, etiketCoz } from '@/lib/tazeleme/etiket'
// test-destek, `next/cache`i içe alan './onbellek'ten ÖNCE gelir (AsyncLocalStorage kurulumu, test-destek.ts başı).
import { sahteNextOnbellegi } from './test-destek'
import { okumaOlcumuKapsaminda } from './okuma-olcumu'
import { ONBELLEK_EMNIYET_SN, katalogOnbellegi, onbellegiAtlayarak, sayfaAdresi, type KatalogOnbellekGirdisi } from './onbellek'

/**
 * URN-193: katalog okumalarının kalıcı veri önbelleği sarmalı. `unstable_cache` GERÇEKTİR (Next'in kodu); yalnız render
 * dışındaki depo (`globalThis.__incrementalCache`) bellek içi taklit edilir (test-destek.ts `sahteNextOnbellegi`).
 * Kapsam: anahtar ve etiket kurulumu (kural 12: kiracı ve dil), hata yolu (hata önbelleğe yazılmaz), etiket üretilemezse
 * önbelleksiz okuma. Yükleyicilerin hangi etiketi taşıdığı ve webhook eşlemesiyle uyumu `yukleyici.tazeleme.test.ts`'tedir.
 */
const KIRACI_A = '11111111-1111-4111-8111-111111111111'
const KIRACI_B = '22222222-2222-4222-8222-222222222222'

const depo = sahteNextOnbellegi()

beforeEach(() => depo.temizle())
afterAll(() => depo.sok())

function girdi(oku: () => Promise<unknown>, ust: Partial<KatalogOnbellekGirdisi<unknown>> = {}): KatalogOnbellekGirdisi<unknown> {
  return {
    ad: 'deneme',
    kiraciId: KIRACI_A,
    diller: ['tr'],
    girdiler: ['x'],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'kategori')],
    oku,
    ...ust,
  }
}

describe('katalogOnbellegi: kalıcı önbellek', () => {
  it('ilk çağrı okur ve yazar; aynı girdiyle ikinci çağrı (başka istek) okumaz ve aynı sonucu verir', async () => {
    const oku = vi.fn(async () => ({ ad: 'Fanlar', sayi: 3 }))
    const ilk = await katalogOnbellegi(girdi(oku))
    const ikinci = await katalogOnbellegi(girdi(oku))
    expect(ilk).toEqual({ ad: 'Fanlar', sayi: 3 })
    expect(ikinci).toEqual(ilk)
    expect(oku).toHaveBeenCalledTimes(1)
    expect(depo.yazimlar).toHaveLength(1)
  })

  it('onbellegiAtlayarak kapsamında önbellekteki girdi OKUNMAZ ve yazılmaz (URN-436: doğrudan okuma eski iç parça sunmaz)', async () => {
    const oku = vi.fn<() => Promise<string>>().mockResolvedValueOnce('eski').mockResolvedValue('yeni')
    expect(await katalogOnbellegi(girdi(oku))).toBe('eski')
    const yazim = depo.yazimlar.length
    expect(await onbellegiAtlayarak(() => katalogOnbellegi(girdi(oku)))).toBe('yeni')
    expect(depo.yazimlar).toHaveLength(yazim)
    // Kapsam dışında eski girdi hâlâ önbellekte.
    expect(await katalogOnbellegi(girdi(oku))).toBe('eski')
  })

  it('null sonuç (satır yok) da önbelleklenir: yeni satırın INSERT etiketi onu düşürür (bkz. yukleyici.tazeleme.test.ts)', async () => {
    const oku = vi.fn(async () => null)
    expect(await katalogOnbellegi(girdi(oku))).toBeNull()
    expect(await katalogOnbellegi(girdi(oku))).toBeNull()
    expect(oku).toHaveBeenCalledTimes(1)
  })

  it('emniyet kemeri: veri girdisinin ömrü ONBELLEK_EMNIYET_SN (24 saat; sayfa ISR\'si ile birleşince en kötü bayatlık yaklaşık 48 saat)', async () => {
    await katalogOnbellegi(girdi(async () => 1))
    expect(ONBELLEK_EMNIYET_SN).toBe(86400)
    expect(depo.yazimlar.map((y) => y.revalidate)).toEqual([ONBELLEK_EMNIYET_SN])
  })
})

describe('katalogOnbellegi: ölçüm anahtarı değiştirmez (URN-436; Next sabit anahtarı geri çağrı metnini içerir)', () => {
  it('ölçümsüz dolan parça ölçümlü koşuda isabet sayılır ve tersi; okuma bir kez çalışır', async () => {
    const oku = vi.fn(async () => ({ n: 1 }))
    await katalogOnbellegi(girdi(oku))
    const { olcum } = await okumaOlcumuKapsaminda(() => katalogOnbellegi(girdi(oku)))
    expect(olcum.parcalar).toHaveLength(1)
    expect(olcum.parcalar[0]?.isabet).toBe(true)
    expect(oku).toHaveBeenCalledTimes(1)

    depo.temizle()
    const oku2 = vi.fn(async () => ({ n: 2 }))
    await okumaOlcumuKapsaminda(() => katalogOnbellegi(girdi(oku2)))
    await katalogOnbellegi(girdi(oku2))
    expect(oku2).toHaveBeenCalledTimes(1)
    expect(depo.yazimlar).toHaveLength(1)
  })
})

describe('katalogOnbellegi: anahtar ve etiketlerde kiracı ve dil (CLAUDE.md kural 12)', () => {
  it('kiracı farkı ayrı girdidir: A kiracısının önbelleği B kiracısına sunulmaz', async () => {
    const oku = vi.fn(async () => 'a')
    await katalogOnbellegi(girdi(oku, { kiraciId: KIRACI_A }))
    await katalogOnbellegi(girdi(oku, { kiraciId: KIRACI_B }))
    expect(oku).toHaveBeenCalledTimes(2)
    await katalogOnbellegi(girdi(oku, { kiraciId: KIRACI_A }))
    await katalogOnbellegi(girdi(oku, { kiraciId: KIRACI_B }))
    expect(oku).toHaveBeenCalledTimes(2)
  })

  it('dil farkı ayrı girdidir (aynı kiracı, aynı girdiler)', async () => {
    const oku = vi.fn(async () => 'x')
    await katalogOnbellegi(girdi(oku, { diller: ['tr'] }))
    await katalogOnbellegi(girdi(oku, { diller: ['en'] }))
    expect(oku).toHaveBeenCalledTimes(2)
  })

  it('okuma adı ve girdiler ayrı girdidir; virgül içeren girdi komşu girdiyle karışmaz', async () => {
    const oku = vi.fn(async () => 'x')
    await katalogOnbellegi(girdi(oku, { ad: 'a' }))
    await katalogOnbellegi(girdi(oku, { ad: 'b' }))
    await katalogOnbellegi(girdi(oku, { girdiler: ['a,b', 'c'] }))
    await katalogOnbellegi(girdi(oku, { girdiler: ['a', 'b,c'] }))
    expect(oku).toHaveBeenCalledTimes(4)
  })

  it('yazılan anahtar kiracıyı ve dilleri açıkça taşır (ham anahtar dizgisi)', async () => {
    await katalogOnbellegi(girdi(async () => 1, { diller: ['tr', 'en'] }))
    const ham = depo.yazimlar[0]?.ham ?? ''
    expect(ham).toContain(KIRACI_A)
    expect(ham).toContain('tr+en')
  })

  it('etiketlerin hepsi kiracı ve dil taşır: tek dilli okuma yalnız kendi dilini, dil bağımsız okuma her dili etiketler', async () => {
    await katalogOnbellegi(girdi(async () => 1, { diller: ['en'], girdiler: ['tek'] }))
    await katalogOnbellegi(girdi(async () => 2, { diller: DILLER, girdiler: ['cok'] }))
    const [tek, cok] = depo.yazimlar
    const coz = (etiketler: readonly string[] | undefined) =>
      (etiketler ?? []).map((e) => {
        const bilesen = etiketCoz(e)
        return bilesen === null ? null : { kiraciId: bilesen.kiraciId, dil: bilesen.dil }
      })
    expect(coz(tek?.etiketler)).toEqual([{ kiraciId: KIRACI_A, dil: 'en' }])
    expect(coz(cok?.etiketler)).toEqual([
      { kiraciId: KIRACI_A, dil: 'tr' },
      { kiraciId: KIRACI_A, dil: 'en' },
    ])
  })

  it('etiket üretici çağıranın kiracısını alır (anahtardaki kiracı ile etiketteki kiracı ayrışamaz)', async () => {
    const alinan: Array<[string, Dil]> = []
    await katalogOnbellegi(
      girdi(async () => 1, {
        kiraciId: KIRACI_B,
        diller: DILLER,
        etiketler: (kiraciId, dil) => {
          alinan.push([kiraciId, dil])
          return [etiket.liste(kiraciId, dil, 'marka')]
        },
      }),
    )
    expect(alinan).toEqual([[KIRACI_B, 'tr'], [KIRACI_B, 'en']])
  })
})

describe('katalogOnbellegi: etiketle tazeleme', () => {
  it('etiket geçersiz kılınınca yeniden okur; yalnız o etiketi taşıyan girdi düşer', async () => {
    const okuTr = vi.fn(async () => 'tr')
    const okuEn = vi.fn(async () => 'en')
    await katalogOnbellegi(girdi(okuTr, { diller: ['tr'] }))
    await katalogOnbellegi(girdi(okuEn, { diller: ['en'] }))

    expect(depo.gecersizKil([etiket.liste(KIRACI_A, 'tr', 'kategori')])).toBe(1)
    await katalogOnbellegi(girdi(okuTr, { diller: ['tr'] }))
    await katalogOnbellegi(girdi(okuEn, { diller: ['en'] }))
    expect(okuTr).toHaveBeenCalledTimes(2)
    expect(okuEn).toHaveBeenCalledTimes(1)
  })

  it('başka kiracının etiketi girdiyi düşürmez', async () => {
    const oku = vi.fn(async () => 'x')
    await katalogOnbellegi(girdi(oku))
    expect(depo.gecersizKil([etiket.liste(KIRACI_B, 'tr', 'kategori')])).toBe(0)
    await katalogOnbellegi(girdi(oku))
    expect(oku).toHaveBeenCalledTimes(1)
  })
})

describe('katalogOnbellegi: hata yolları', () => {
  it('okuma hatası önbelleğe YAZILMAZ: hata aynen yükselir, sonraki çağrı yeniden okur ve sağlam sonucu yazar', async () => {
    const oku = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('veritabanı koptu'))
      .mockResolvedValue('sağlam')
    await expect(katalogOnbellegi(girdi(oku))).rejects.toThrow('veritabanı koptu')
    expect(depo.yazimlar).toHaveLength(0)

    expect(await katalogOnbellegi(girdi(oku))).toBe('sağlam')
    expect(depo.yazimlar).toHaveLength(1)
    expect(await katalogOnbellegi(girdi(oku))).toBe('sağlam')
    expect(oku).toHaveBeenCalledTimes(2)
  })

  it('etiket üretilemezse (kural dışı girdi) önbelleksiz okur: yazım yok, her çağrıda okur, sonuç doğru', async () => {
    const oku = vi.fn(async () => 'taze')
    const bozuk = girdi(oku, {
      etiketler: (kiraciId, dil) => [etiket.sayfa(kiraciId, dil, '/yanlis-dil/urunler/x')],
    })
    expect(await katalogOnbellegi(bozuk)).toBe('taze')
    expect(await katalogOnbellegi(bozuk)).toBe('taze')
    expect(oku).toHaveBeenCalledTimes(2)
    expect(depo.yazimlar).toHaveLength(0)
    expect(depo.okumaSayisi()).toBe(0)
  })

  it('kiracı UUID değilse etiket üretilemez: önbelleksiz okur (bozuk etiket yazılmaz)', async () => {
    const oku = vi.fn(async () => 'x')
    await katalogOnbellegi(girdi(oku, { kiraciId: 'kiraci-1' }))
    await katalogOnbellegi(girdi(oku, { kiraciId: 'kiraci-1' }))
    expect(oku).toHaveBeenCalledTimes(2)
    expect(depo.yazimlar).toHaveLength(0)
  })

  it('etiketsiz girdi önbelleğe alınmaz (düşürülemeyen girdi yalnız emniyet kemeriyle tazelenirdi)', async () => {
    const oku = vi.fn(async () => 'x')
    const etiketsiz = girdi(oku, { etiketler: () => [] })
    await katalogOnbellegi(etiketsiz)
    await katalogOnbellegi(etiketsiz)
    expect(oku).toHaveBeenCalledTimes(2)
    expect(depo.yazimlar).toHaveLength(0)
  })

  it('önbelleksiz yolda okuma hatası da yutulmaz', async () => {
    const oku = vi.fn(async () => {
      throw new Error('koptu')
    })
    await expect(katalogOnbellegi(girdi(oku, { etiketler: () => [] }))).rejects.toThrow('koptu')
  })
})

describe('sayfaAdresi: satırın kendi sayfa adresi (webhook eşlemesiyle aynı kurucu, rota modülü)', () => {
  it('slug dile göre bölüm adıyla adres olur (kategori, seri, üst aile, marka, model)', () => {
    expect(sayfaAdresi('kategori', 'fanlar', 'fanlar', 'tr')).toBe('/tr/urunler/fanlar')
    expect(sayfaAdresi('aile', 'lineo', 'lineo-serisi', 'en')).toBe('/en/products/lineo-serisi')
    expect(sayfaAdresi('marka', 'vortice', 'vortice', 'tr')).toBe('/tr/markalar/vortice')
    expect(sayfaAdresi('marka', 'vortice', 'vortice', 'en')).toBe('/en/brands/vortice')
    expect(sayfaAdresi('urun', 'VRT-1', 'm1-p-vrt-1', 'tr')).toBe('/tr/urunler/m1-p-vrt-1')
  })

  it('kural dışı slug fail-closed: fırlatır (çağıran önbelleksiz okur, çöp slug için girdi açılmaz)', () => {
    expect(() => sayfaAdresi('kategori', 'x', 'Büyük Harf', 'tr')).toThrow()
    expect(() => sayfaAdresi('kategori', 'x', '../etc', 'en')).toThrow()
    expect(() => sayfaAdresi('urun', 'VRT-1', 'slug-sku-ile-bitmiyor', 'tr')).toThrow()
  })
})
