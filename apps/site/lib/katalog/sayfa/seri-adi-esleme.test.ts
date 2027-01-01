import { describe, expect, it } from 'vitest'
import { aileKisaAdi, aileKisaAdiVeri, seriGorunenAdi } from './icerik'
import { eslenmisSeriAdi, SERI_ADI_ESLEME } from './seri-adi-esleme'

/** Prototip seri adı tablosu (yeni-site-standard.md Y28): kod → prototip yazımı. Eşleme dosyasından BAĞIMSIZ yazıldı (yanlışlıkla değişirse kırılır). */
const PROTOTIP: ReadonlyArray<readonly [string, string]> = [
  ['vortice-ariett', 'Ariett'],
  ['vortice-phantom', 'Phantom'],
  ['vortice-platt', 'Platt'],
  ['vortice-penta', 'Penta'],
  ['vortice-notus', 'Notus'],
  ['vortice-sanikit', 'Sanikit'],
  ['vortice-jet-a-f400', 'Vort JET-A F400'],
  ['vortice-jet-r', 'Vort JET-R'],
  ['vortice-jet-r-f400', 'Vort JET-R F400'],
  ['vortice-jet-a', 'Vort JET-A'],
  ['vortice-lineo-es', 'Lineo ES'],
  ['vortice-heatmaster-f400', 'Heatmaster F400'],
  ['vortice-ca-in-line-quiet-es', 'CA-IN-LINE Quiet ES'],
  ['vortice-ca-in-line-quiet', 'CA-IN-LINE Quiet'],
  ['vortice-punto-evo-es', 'Punto Evo ES'],
  ['vortice-punto-filo', 'Punto Filo'],
  ['vortice-punto-evo-gold', 'Punto Evo Gold'],
  ['vortice-punto-evo', 'Punto Evo'],
  ['vortice-punto-four', 'Punto Four'],
  ['vortice-punto-ghost', 'Punto Ghost'],
  ['vortice-punto', 'Punto'],
  ['vortice-vario', 'Vario'],
  ['vortice-vario-i', 'Vario I'],
  ['vortice-ca-we-d', 'CA WE D'],
  ['vortice-vort-quadro', 'Vort Quadro'],
  ['vortice-vort-quadro-i', 'Vort Quadro I'],
  ['vortice-qbk-he-comfort', 'Vort QBK HE Comfort'],
  ['vortice-qbk-he-sal', 'Vort QBK HE SAL'],
  ['vortice-torrette-tr-ed-v', 'Torrette TR-ED-V'],
  ['vortice-torrette-tr-ed', 'Torrette TR-ED'],
  ['vortice-torrette-tr-e', 'Torrette TR-E'],
  ['vortice-torrette-tr-e-v', 'Torrette TR-E-V'],
  ['vortice-torrette-rf-eu', 'Torrette RF-EU'],
  ['vortice-vorticel-e', 'Vorticel E'],
  ['vortice-vorticel-ehp-es', 'Vorticel EHP ES'],
  ['vortice-vorticel-ehp', 'Vorticel EHP'],
  ['vortice-vorticel-a-e-es', 'Vorticel A-E ES'],
  ['vortice-vorticel-a-e', 'Vorticel A-E'],
  ['vortice-vorticel-mhp', 'Vorticel MHP'],
  ['vortice-vorticel-elp', 'Vorticel ELP'],
  ['vortice-vorticel-mp', 'Vorticel MP'],
  ['vortice-vorticel-mpc-e', 'Vorticel MPC-E'],
  ['vortice-vorticent-c-e', 'Vorticent C E'],
  ['vortice-vorticent-crc-a', 'Vorticent CRC-A'],
  ['vortice-vorticent-crc-r', 'Vorticent CRC-R'],
  ['vortice-vorticent-cms', 'Vorticent CMS'],
  ['vortice-slimroof-es', 'Slimroof ES'],
  ['vortice-hri-dh', 'Vort HRI DH'],
  ['vortice-hri-flat', 'Vort HRI Flat'],
  ['vortice-vort-press', 'Vort Press'],
]

/** Veri satırı: UnoPIM yazımı (BÜYÜK HARF) ve `seri_kaydi` yedeği. */
const veri = (kod: string, ad: string) => ({
  kod,
  kisa_ad_tr: ad.toUpperCase(),
  kisa_ad_en: ad.toUpperCase(),
  ad_tr: `Vortice ${ad.toUpperCase()} Fan`,
  ad_en: `Vortice ${ad.toUpperCase()} Fan`,
  kisa_ad_kayit: { tr: ad.toUpperCase(), en: ad.toUpperCase() },
})

describe('seri adı eşlemesi (URN-363 ayrımı): 50 aile prototip yazımıyla', () => {
  it('tablo tam 50 satır ve eşleme dosyasıyla birebir aynı anahtarlar', () => {
    expect(PROTOTIP).toHaveLength(50)
    expect(new Set(PROTOTIP.map(([kod]) => kod)).size).toBe(50)
    expect(Object.keys(SERI_ADI_ESLEME).sort()).toEqual(PROTOTIP.map(([kod]) => kod).sort())
  })

  it.each(PROTOTIP)('%s → %s (iki dilde, iki çözücüde, veri adı BÜYÜK HARF olsa da)', (kod, ad) => {
    const satir = veri(kod, ad)
    expect(eslenmisSeriAdi(kod)).toBe(ad)
    for (const dil of ['tr', 'en'] as const) {
      expect(aileKisaAdi(satir, dil)).toBe(ad)
      expect(seriGorunenAdi(satir, satir.kisa_ad_kayit, dil)).toBe(ad)
    }
  })

  it('veri adı eşlemeden etkilenmez: UnoPIM yazımı `aileKisaAdiVeri` ile okunur (arama eski yazımla bulur)', () => {
    expect(aileKisaAdiVeri(veri('vortice-phantom', 'Phantom'), 'tr')).toBe('PHANTOM')
    expect(aileKisaAdiVeri(veri('vortice-ca-in-line-quiet', 'CA-IN-LINE Quiet'), 'en')).toBe('CA-IN-LINE QUIET')
  })

  it('eşlemede olmayan aile olduğu gibi kalır (genel dönüşüm yok): ne büyük-küçük harf düzeltilir ne ön ek atılır', () => {
    const bvuLs = veri('avens-bvu-ls', 'BVU-LS')
    expect(eslenmisSeriAdi('avens-bvu-ls')).toBeNull()
    expect(aileKisaAdi(bvuLs, 'tr')).toBe('BVU-LS')
    expect(seriGorunenAdi(bvuLs, bvuLs.kisa_ad_kayit, 'tr')).toBe('BVU-LS')
    // Kısa ad kolonu boş, yedek seri kaydında: yedek de aynen gelir.
    const yedekli = { kod: 'avens-yeni-seri', kisa_ad_tr: null, kisa_ad_en: null, kisa_ad_kayit: { tr: 'YENİ SERİ', en: 'NEW RANGE' } }
    expect(aileKisaAdi(yedekli, 'tr')).toBe('YENİ SERİ')
    expect(aileKisaAdi(yedekli, 'en')).toBe('NEW RANGE')
  })

  it('kod yoksa ya da boşsa eşleme devreye girmez; Object.prototype anahtarları eşleme sayılmaz', () => {
    expect(eslenmisSeriAdi(undefined)).toBeNull()
    expect(eslenmisSeriAdi(null)).toBeNull()
    expect(eslenmisSeriAdi('')).toBeNull()
    expect(eslenmisSeriAdi('constructor')).toBeNull()
    expect(eslenmisSeriAdi('__proto__')).toBeNull()
    expect(aileKisaAdi({ kisa_ad_tr: 'Lineo', kisa_ad_en: null, kisa_ad_kayit: null }, 'tr')).toBe('Lineo')
  })

  it('adresler eşlemeden etkilenmez: eşleme yalnız görünen adı üretir, slug kolonlarına dokunmaz', () => {
    const satir = { ...veri('vortice-ariett', 'Ariett'), slug_tr: 'ariett-tr', slug_en: 'ariett-en' }
    aileKisaAdi(satir, 'tr')
    expect(satir.slug_tr).toBe('ariett-tr')
    expect(satir.slug_en).toBe('ariett-en')
  })
})
