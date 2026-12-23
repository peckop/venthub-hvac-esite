// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { ROTA_TABLOSU, adresCoz, adresParcala, kayitAdresi, type RotaKaydi, type RotaTuru } from '@/lib/rota'
import { hamTohum } from '@/lib/rota/ham-tohum'
import { SABIT_SAYFALAR, haritaGirdileri } from './girdiler'
import type { YayinKumeleri } from './kumeler'

/**
 * kart ALT-385: harita = rota tablosu × yayın kümeleri. Küme, tablonun kendi adreslerinden türetilir (her şey yayında varsayımı); sonra tek tek daraltılır.
 */
const KOK = 'https://venthub.com.tr'

function parca(kayit: RotaKaydi, dil: Dil): string | null {
  const adres = kayitAdresi(kayit, dil)
  return adres === null ? null : (adresParcala(adres)?.ad ?? null)
}

function dilKumesi(tur: RotaTuru): Record<Dil, string[]> {
  const cikti: Record<Dil, string[]> = { tr: [], en: [] }
  for (const dil of DILLER) cikti[dil] = ROTA_TABLOSU.filter((k) => k.tur === tur && k.yonlenir === undefined).flatMap((k) => parca(k, dil) ?? [])
  return cikti
}

function tamKume(): YayinKumeleri {
  return {
    kategori: dilKumesi('kategori'),
    aile: dilKumesi('aile'),
    aileSayfa: dilKumesi('aileSayfa'),
    urun: dilKumesi('urun'),
    marka: ROTA_TABLOSU.filter((k) => k.tur === 'marka').flatMap((k) => parca(k, 'tr') ?? []),
    uygulama: ROTA_TABLOSU.filter((k) => k.tur === 'uygulama' && k.yonlenir === undefined).map((k) => k.kimlik),
    yazi: ROTA_TABLOSU.filter((k) => k.tur === 'rehber' && k.yonlenir === undefined).flatMap((k) => {
      const slugTr = parca(k, 'tr')
      return slugTr === null ? [] : [{ kod: k.kimlik, slugTr }]
    }),
  }
}

const BOS: YayinKumeleri = { kategori: { tr: [], en: [] }, aile: { tr: [], en: [] }, aileSayfa: { tr: [], en: [] }, urun: { tr: [], en: [] }, marka: [], uygulama: [], yazi: [] }

const tumUrller = (k: YayinKumeleri): string[] => haritaGirdileri(k, KOK).flatMap((g) => DILLER.flatMap((d) => g.diller[d] ?? []))

describe('sabit sayfa listesi, tohum bayraklarıyla çelişmez', () => {
  const tohum = hamTohum().sabit as Record<string, { noindex?: boolean; sitemap?: boolean }>

  it('listedeki her kayıt tabloda ve tohumda vardır, noindex değildir, sitemap: false taşımaz', () => {
    for (const kimlik of SABIT_SAYFALAR) {
      expect(ROTA_TABLOSU.some((k) => k.tur === 'sabit' && k.kimlik === kimlik), `${kimlik} tabloda yok`).toBe(true)
      expect(tohum[kimlik], `${kimlik} tohumda yok`).toBeDefined()
      expect(tohum[kimlik]?.noindex, `${kimlik} noindex`).not.toBe(true)
      expect(tohum[kimlik]?.sitemap, `${kimlik} sitemap:false`).not.toBe(false)
    }
  })

  it('noindex ya da sitemap:false olan hiçbir sabit kayıt haritaya giremez (hesap, arama, teklif, auth, sepet, ödeme, karşılaştır)', () => {
    const kapali = Object.entries(tohum).filter(([, v]) => v.noindex === true || v.sitemap === false).map(([k]) => k)
    expect(kapali.length).toBeGreaterThan(8)
    for (const kimlik of kapali) expect(SABIT_SAYFALAR, kimlik).not.toContain(kimlik)
    const urller = tumUrller(tamKume())
    for (const kimlik of kapali) {
      for (const dil of DILLER) {
        const adres = ROTA_TABLOSU.find((k) => k.tur === 'sabit' && k.kimlik === kimlik)?.adres[dil]
        if (adres !== undefined && adres !== '') expect(urller, `${kimlik} ${dil}`).not.toContain(`${KOK}${adres}`)
      }
    }
  })
})

describe('haritaGirdileri', () => {
  it('ana sayfa, kök sayfalar ve sabit sayfalar, katalog kümesi BOŞ olsa da vardır; katalog adresi yoktur', () => {
    const urller = tumUrller(BOS)
    expect(urller).toContain(`${KOK}/tr`)
    expect(urller).toContain(`${KOK}/en`)
    expect(urller).toContain(`${KOK}/tr/urunler`)
    expect(urller).toContain(`${KOK}/tr/destek`)
    expect(urller.some((u) => u.includes('-p-'))).toBe(false)
    expect(urller.some((u) => u.includes('/tr/markalar/'))).toBe(false)
  })

  it('tam kümede her adres rota çözücüde vardır, yönlenen ya da noindex sabit değildir, tekrar yoktur', () => {
    const urller = tumUrller(tamKume())
    expect(new Set(urller).size).toBe(urller.length)
    expect(urller.length).toBeGreaterThan(500)
    for (const url of urller) {
      const yol = url.slice(KOK.length)
      if (yol === '/tr' || yol === '/en') continue
      const hedef = adresCoz(yol)
      expect(hedef, yol).not.toBeNull()
      const kayit = ROTA_TABLOSU.find((k) => k.tur === hedef?.tur && k.kimlik === hedef?.kimlik)
      expect(kayit?.yonlenir, `${yol} yönleniyor`).toBeUndefined()
    }
  })

  it('rehber yazıları yayındaki yazı kümesinden girer: yalnız TR, tek dilli, hreflang yok, yayında olmayan yazı yok', () => {
    const yazilar = tamKume().yazi
    expect(yazilar.length).toBeGreaterThan(0)
    const yazi = yazilar[0] as { kod: string; slugTr: string }
    const girdiler = haritaGirdileri({ ...BOS, yazi: [yazi] }, KOK)
    const yaziGirdileri = girdiler.filter((g) => adresCoz(g.url.slice(KOK.length))?.tur === 'rehber')
    expect(yaziGirdileri).toHaveLength(1)
    const g = yaziGirdileri[0]
    expect(Object.keys(g?.diller ?? {})).toEqual(['tr'])
    expect(adresCoz((g?.url ?? '').slice(KOK.length))?.kimlik).toBe(yazi.kod)
    expect(g?.url.startsWith(`${KOK}/tr/bilgi-merkezi/`)).toBe(true)
    expect(haritaGirdileri(BOS, KOK).some((x) => adresCoz(x.url.slice(KOK.length))?.tur === 'rehber')).toBe(false)
    const tam = haritaGirdileri(tamKume(), KOK).filter((x) => adresCoz(x.url.slice(KOK.length))?.tur === 'rehber')
    expect(tam).toHaveLength(yazilar.length)
  })

  it('boş slug ya da aynı adrese düşen yazı haritayı bozmaz', () => {
    const yazi = tamKume().yazi[0] as { kod: string; slugTr: string }
    const g = haritaGirdileri({ ...BOS, yazi: [yazi, yazi, { kod: 'bos', slugTr: '' }] }, KOK).filter((x) => adresCoz(x.url.slice(KOK.length))?.tur === 'rehber')
    expect(g).toHaveLength(1)
  })

  it('kümede olmayan slug haritaya girmez: yayındaki tek model kalır', () => {
    const model = ROTA_TABLOSU.find((k) => k.tur === 'urun')
    expect(model).toBeDefined()
    const tek = parca(model as RotaKaydi, 'tr') as string
    const k: YayinKumeleri = { ...BOS, urun: { tr: [tek], en: [] } }
    const modelUrlleri = tumUrller(k).filter((u) => u.includes('-p-'))
    expect(modelUrlleri).toEqual([`${KOK}${kayitAdresi(model as RotaKaydi, 'tr')}`])
  })

  it('bir dilin sayfası yayında değilse yalnız o dil girer ve hreflang taşımaz; iki dil de varsa her sürüm karşılıklı alternates taşır', () => {
    const model = ROTA_TABLOSU.find((k) => k.tur === 'urun') as RotaKaydi
    const tr = parca(model, 'tr') as string
    const en = parca(model, 'en') as string
    const yalnizTr = haritaGirdileri({ ...BOS, urun: { tr: [tr], en: [] } }, KOK).find((g) => g.url.includes('-p-'))
    expect(yalnizTr?.diller).toEqual({ tr: `${KOK}${kayitAdresi(model, 'tr')}` })
    const ikisi = haritaGirdileri({ ...BOS, urun: { tr: [tr], en: [en] } }, KOK).find((g) => g.url.includes('-p-'))
    expect(ikisi?.diller).toEqual({ tr: `${KOK}${kayitAdresi(model, 'tr')}`, en: `${KOK}${kayitAdresi(model, 'en')}` })
  })

  it('çıktı kararlıdır: aynı küme iki kez aynı sıra, ana sayfa ilk', () => {
    const a = haritaGirdileri(tamKume(), KOK)
    const b = haritaGirdileri(tamKume(), KOK)
    expect(a).toEqual(b)
    expect(a[0]?.url).toBe(`${KOK}/tr`)
  })

  it('kök, çağıranın verdiği adres köküdür (önizleme kökü canlı adresi sızdırmaz)', () => {
    const urller = tumUrller(BOS).map((u) => u.slice(0, 24))
    expect(urller.every((u) => u.startsWith(KOK))).toBe(true)
    expect(tumUrller(BOS).every((u) => !u.includes('yeni.venthub'))).toBe(true)
  })
})
