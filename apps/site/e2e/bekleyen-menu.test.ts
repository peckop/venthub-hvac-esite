import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { bantAdresleriDilden } from '../components/kabuk/dilden-metin'
import tohum from '../lib/rota/tohum/adres.json'
import {
  BAYAT_MESAJI,
  BEKLEYEN_MENU,
  BEKLEYEN_URNLER,
  KART_DURUM_BAYATLIK_MS,
  type KartDurumDosyasi,
  type MenuSonucu,
  menuKararlari as menuKararlariGercek,
  yolAnahtari,
} from './bekleyen-menu'

/**
 * INV-YENI-SITE-MENU-2 (ALT-326) — "bekleyen menü sayfası" listesinin (bekleyen-menu.ts) ve kart durumu dosyasının (kart-durum.json)
 * DB'siz eşlik ve karar testleri. Canlı menü testi (menu.e2e.ts, INV-YENI-SITE-MENU-1) bu listeye dayanarak "bilinen" ve "kırmızı"yı ayırır;
 * liste ya da dosya sessizce bozulursa o ayrım yanlış yeşil verirdi. Bu dosya listeyi her PR'da (Kanban'sız, tarayıcısız) kapatır.
 *
 * KOLLAR (her kuralın negatif/sabotaj kolu vardır; kol yoksa kural ölçülmemiş sayılır):
 *   1. her bekleyen adres tohumda (adres.json) VAR ve menüde (bant-menu) ÜRETİLİYOR
 *   2. her URN kart-durum.json'da var, fazla kart yok; dosya hash'i içerikle tutarlı (elle düzenleme DB'siz de yakalanır);
 *      Done kartta completedAt zorunlu
 *   3. kart-durum.cjs'in biçim ayrıştırması ile bekleyen-menu.ts'in gerçek değerleri AYNI
 *   4. ön ek / startsWith kullanılmıyor (metin kuralı); ön ek tuzağı karar işlevinde de kırmızı
 *   5. karar tablosu: açık+4xx bilinen; Done+4xx kırmızı; listede yok kırmızı; kart yok kırmızı; bayat kırmızı; ağ hatası kırmızı
 *
 * TAZELİK BURADA ÖLÇÜLMEZ: dosyanın yaşı zamana bağlıdır; her PR'ı 3 gün sonra kırmızı yapardı. Tazelik canlı testtedir (karar işlevi).
 */

const KOK_DIZIN = path.dirname(__filename)
const MENU_DOSYASI = path.join(KOK_DIZIN, 'bekleyen-menu.ts')
const E2E_DOSYASI = path.join(KOK_DIZIN, 'menu.e2e.ts')
const KART_DOSYASI = path.join(KOK_DIZIN, 'kart-durum.json')

interface KartKaydiHam {
  urn: string
  id: string
  numara: string
  sutun: string
  columnId: string
  durum: string
  acik: boolean
  completedAt: string | null
  [alan: string]: unknown
}
interface DosyaHam {
  surum: number
  generatedAt: string
  hash: string
  kartlar: KartKaydiHam[]
  [alan: string]: unknown
}
interface KartDurumBetigi {
  bekleyenGirdileri(menuMetni: string): { girdiler: { adres: string; urn: string }[]; urnler: string[]; bos: boolean }
  hashHesapla(kartlar: readonly unknown[]): string
  dosyaSorunlari(dosya: unknown, secenek?: { beklenenUrnler?: readonly string[] }): string[]
  dosyaOlustur(kartlar: readonly unknown[], simdi: Date): DosyaHam
  kartKaydi(urn: string, kart: Record<string, unknown>, sutun: string): KartKaydiHam
}
const betik = createRequire(__filename)('../../../scripts/board/kart-durum.cjs') as KartDurumBetigi

/**
 * ARC-426: karar ve sabotaj testleri GERÇEK listeyi fikstür olarak KULLANMAZ (gerçek liste boşalınca 27 test kırmızı oluyordu).
 * Sabit liste (iki adres, tek kart) menuKararlari'na enjekte edilir; gerçek liste ve gerçek kart-durum.json yalnız "gerçek ... ihlalsiz" kollarında kalır.
 */
const FIKSTUR_MENU: Readonly<Record<string, string>> = { '/tr/bilgi-merkezi': 'URN-204', '/en/knowledge-hub': 'URN-204' }
const FIKSTUR_HARITA: ReadonlyMap<string, string> = new Map(Object.entries(FIKSTUR_MENU))
const FIKSTUR_URNLER: readonly string[] = ['URN-204']
const menuKararlari = (sonuclar: readonly MenuSonucu[], kartDosyasi: unknown, simdi: Date) => menuKararlariGercek(sonuclar, kartDosyasi, simdi, FIKSTUR_HARITA)

const gercekDosya = (): DosyaHam => JSON.parse(readFileSync(KART_DOSYASI, 'utf8')) as DosyaHam
const kopya = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** Hash'i yeniden hesaplanmış dosya: hash kuralını DEVRE DIŞI bırakır, böylece diğer kurallar kendi başına sınanır. */
function yenidenHashle(dosya: DosyaHam): DosyaHam {
  return { ...dosya, hash: betik.hashHesapla(dosya.kartlar) }
}

/** Tüm bekleyen URN'ler için geçerli, taze bir dosya (kartlar açık ya da seçilenler Done). */
function dosyaYap(simdi: Date, doneUrnler: readonly string[] = []): DosyaHam {
  const kartlar = FIKSTUR_URNLER.map((urn) =>
    doneUrnler.includes(urn)
      ? betik.kartKaydi(urn, { id: `id-${urn}`, title: `${urn} · deneme`, columnId: 'done', status: 'completed', completedAt: '2026-12-15T10:00:00.000Z' }, 'Done')
      : betik.kartKaydi(urn, { id: `id-${urn}`, title: `${urn} · deneme`, columnId: 'backlog', status: 'pending' }, 'Backlog'),
  )
  return betik.dosyaOlustur(kartlar, simdi)
}

const SIMDI = new Date('2026-12-16T12:00:00.000Z')
const sonuc404 = (yol: string): MenuSonucu => ({ adres: `https://canli.test${yol}`, durum: 404 })

describe('INV-YENI-SITE-MENU-2 · kol 1: her bekleyen adres tohumda var ve menüde üretiliyor', () => {
  /** adres.json'daki her `tr`/`en` adresi (yönlendirme dizileri `yonlenSabit` kapsam dışı: onlar eski→yeni çiftleridir). */
  function tohumAdresleri(): Set<string> {
    const kume = new Set<string>()
    const gez = (d: unknown): void => {
      if (Array.isArray(d)) {
        for (const e of d) gez(e)
        return
      }
      if (d === null || typeof d !== 'object') return
      for (const [anahtar, deger] of Object.entries(d)) {
        if ((anahtar === 'tr' || anahtar === 'en') && typeof deger === 'string') kume.add(deger)
        else if (anahtar !== 'yonlenSabit') gez(deger)
      }
    }
    gez(tohum)
    return kume
  }

  /** Menüde çizilen adresler (iki dil); parça (#sss) atılır: toplayıcı da parçayı atar. */
  function menuAdresleri(): Set<string> {
    const kume = new Set<string>()
    for (const dil of ['tr', 'en'] as const) for (const adres of Object.values(bantAdresleriDilden(dil))) kume.add(yolAnahtari(adres))
    return kume
  }

  /** Listedeki ihlaller: tohumda olmayan, menüde üretilmeyen, dil önekine uymayan adres. */
  function listeIhlalleri(liste: Readonly<Record<string, string>>, tohumda: ReadonlySet<string>, menude: ReadonlySet<string>): string[] {
    const ihlal: string[] = []
    for (const adres of Object.keys(liste)) {
      if (!tohumda.has(adres)) ihlal.push(`${adres}: tohumda (adres.json) yok`)
      if (!menude.has(adres)) ihlal.push(`${adres}: menüde (bant-menu/dilden-metin) üretilmiyor`)
      if (!/^\/(tr|en)\/[^?#]*$/.test(adres)) ihlal.push(`${adres}: dil önekli yol değil (sorgu/parça/köken yok)`)
    }
    return ihlal
  }

  it('enstrüman: tohum ve menü kümeleri boş değil (boş kümeyle "ihlal yok" yeşil sayılmasın)', () => {
    expect(tohumAdresleri().size).toBeGreaterThan(50)
    expect(menuAdresleri().size).toBeGreaterThanOrEqual(15)
    // ARC-425: boş liste GEÇERLİDİR; "liste boş göründü" yanlış yeşili kol 3'te (betiğin ayrıştırması = modülün gerçek girdileri) kapanır.
  })

  it('gerçek liste: ihlal yok', () => {
    expect(listeIhlalleri(BEKLEYEN_MENU, tohumAdresleri(), menuAdresleri())).toEqual([])
  })

  it('SABOTAJ: tohumda olmayan adres, ön ekli alt yol, menüde üretilmeyen adres ve köken/sorgu içeren adres ihlal verir', () => {
    const bozuk = {
      ...BEKLEYEN_MENU,
      '/tr/olmayan-sayfa': 'URN-202',
      '/tr/markalar/olmayan-marka': 'URN-202',
      '/tr/markalar/vortice': 'URN-202', // tohumda var (marka sayfası) ama menüde üretilmiyor
      '/tr/sepet': 'URN-202', // tohumda var ama menüde (üstbilgi/altbilgi) üretilmiyor
      'https://canli.test/tr/markalar': 'URN-202',
      '/tr/arama?q=fan': 'URN-202',
    }
    const ihlal = listeIhlalleri(bozuk, tohumAdresleri(), menuAdresleri())
    expect(ihlal).toContain('/tr/olmayan-sayfa: tohumda (adres.json) yok')
    expect(ihlal).toContain('/tr/markalar/olmayan-marka: tohumda (adres.json) yok')
    expect(ihlal).not.toContain('/tr/markalar/vortice: tohumda (adres.json) yok')
    expect(ihlal).toContain('/tr/markalar/vortice: menüde (bant-menu/dilden-metin) üretilmiyor')
    expect(ihlal).toContain('/tr/sepet: menüde (bant-menu/dilden-metin) üretilmiyor')
    expect(ihlal.some((s) => s.startsWith('https://canli.test/tr/markalar: dil önekli yol değil'))).toBe(true)
    expect(ihlal.some((s) => s.startsWith('/tr/arama?q=fan: dil önekli yol değil'))).toBe(true)
  })
})

describe('INV-YENI-SITE-MENU-2 · kol 2: kart-durum.json içerikle tutarlı ve listeyle eşit', () => {
  it('gerçek dosya: DB\'siz sorun yok, kart kümesi bekleyen URN kümesiyle birebir', () => {
    expect(betik.dosyaSorunlari(gercekDosya(), { beklenenUrnler: BEKLEYEN_URNLER })).toEqual([])
    expect(gercekDosya().kartlar.map((k) => k.urn)).toEqual([...BEKLEYEN_URNLER])
  })

  it('enstrüman: dosyada kart var ve en az bir adresli URN listeden türüyor', () => {
    // ARC-425: boş liste geçerli; dosyadaki kart sayısı listeden türeyen URN sayısına EŞİT olmalı (iki taraf birlikte boşalabilir).
    expect(gercekDosya().kartlar.length).toBe(BEKLEYEN_URNLER.length)
    expect(new Set(Object.values(BEKLEYEN_MENU)).size).toBe(BEKLEYEN_URNLER.length)
  })

  it('SABOTAJ: dosya elle düzenlenmiş (kart Done yapılmış ama hash eski) → hash tutarsız', () => {
    const d = kopya(dosyaYap(SIMDI))
    const k = d.kartlar[0]!
    k.acik = false
    k.columnId = 'done'
    k.sutun = 'Done'
    k.completedAt = '2026-12-15T10:00:00.000Z'
    expect(betik.dosyaSorunlari(d).join('\n')).toContain('hash içerikle tutarsız')
  })

  it('SABOTAJ: kart silinmiş ve hash yeniden yazılmış → listede olup dosyada olmayan kart (DB\'siz kapı)', () => {
    const d = kopya(dosyaYap(SIMDI))
    d.kartlar.push({ ...d.kartlar[0]!, urn: 'URN-999', numara: 'URN-999', id: 'ek-kimlik' })
    d.kartlar = d.kartlar.filter((k) => k.urn !== 'URN-204')
    expect(betik.dosyaSorunlari(yenidenHashle(d), { beklenenUrnler: FIKSTUR_URNLER }).join('\n')).toContain('bekleyen listede olup dosyada olmayan kart: URN-204')
  })

  it('SABOTAJ: listede olmayan fazla kart → dosyada olup listede olmayan kart', () => {
    const d = kopya(dosyaYap(SIMDI))
    d.kartlar.push({ ...d.kartlar[0]!, urn: 'URN-999', numara: 'URN-999', id: 'baska-id' })
    expect(betik.dosyaSorunlari(yenidenHashle(d), { beklenenUrnler: FIKSTUR_URNLER }).join('\n')).toContain('dosyada olup bekleyen listede olmayan kart: URN-999')
  })

  it('SABOTAJ: Done kartta completedAt yok → zorunlu kural kırmızı (hash tutarlı olsa bile)', () => {
    const d = kopya(dosyaYap(SIMDI))
    const k = d.kartlar[0]!
    k.acik = false
    k.columnId = 'done'
    k.completedAt = null
    expect(betik.dosyaSorunlari(yenidenHashle(d)).join('\n')).toContain('kart Done ama completedAt yok')
  })

  it('SABOTAJ: acik ile columnId çelişiyor ya da açık kartta completedAt dolu ya da fazladan alan ya da sıra bozuk', () => {
    const celisik = kopya(dosyaYap(SIMDI))
    celisik.kartlar[0]!.acik = false
    celisik.kartlar[0]!.completedAt = '2026-12-15T10:00:00.000Z'
    expect(betik.dosyaSorunlari(yenidenHashle(celisik)).join('\n')).toContain('Done ⇔ acik=false')

    const acikTarihli = kopya(dosyaYap(SIMDI))
    acikTarihli.kartlar[0]!.completedAt = '2026-12-15T10:00:00.000Z'
    expect(betik.dosyaSorunlari(yenidenHashle(acikTarihli)).join('\n')).toContain('kart açık ama completedAt dolu')

    const fazlaAlan = kopya(dosyaYap(SIMDI))
    fazlaAlan.kartlar[0]!.gizliAlan = 'x'
    expect(betik.dosyaSorunlari(yenidenHashle(fazlaAlan)).join('\n')).toContain('alan kümesi beklenenden farklı')

    const sirasiz = kopya(dosyaYap(SIMDI))
    sirasiz.kartlar.push({ ...sirasiz.kartlar[0]!, urn: 'URN-999', numara: 'URN-999', id: 'ek-kimlik' })
    sirasiz.kartlar.reverse()
    expect(betik.dosyaSorunlari(sirasiz).join('\n')).toContain('kartlar urn sırasında değil')
  })

  it('SABOTAJ: kartın numarası urn ile farklı (başka karta bağlanmış kayıt) ve tekrar eden kart kimliği → kırmızı', () => {
    const baska = kopya(dosyaYap(SIMDI))
    baska.kartlar[0]!.numara = 'URN-999'
    expect(betik.dosyaSorunlari(yenidenHashle(baska)).join('\n')).toContain('numara ("URN-999") urn ile aynı değil')

    const ayniKimlik = kopya(dosyaYap(SIMDI))
    ayniKimlik.kartlar.push({ ...ayniKimlik.kartlar[0]!, urn: 'URN-999', numara: 'URN-999' })
    expect(betik.dosyaSorunlari(yenidenHashle(ayniKimlik)).join('\n')).toContain('kart kimliği tekrar ediyor')
  })

  it('SABOTAJ: boş/biçimsiz dosya "sorun yok" demez (null, dizi, kartsız, hash biçimsiz)', () => {
    expect(betik.dosyaSorunlari(null)).not.toEqual([])
    expect(betik.dosyaSorunlari([])).not.toEqual([])
    expect(betik.dosyaSorunlari({ ...dosyaYap(SIMDI), kartlar: [] })).not.toEqual([])
    expect(betik.dosyaSorunlari({ ...dosyaYap(SIMDI), hash: 'abc' }).join('\n')).toContain('hash')
  })
})

describe('INV-YENI-SITE-MENU-2 · yayına çıkan sayfa listeden çıkar (URN-206 Hesapla)', () => {
  it('Hesapla yayında: iki dildeki adresi bekleyen listede ve kart dosyasında YOK; Hesapla menüde ve tohumda durur', () => {
    expect(Object.keys(BEKLEYEN_MENU)).not.toContain('/tr/hesapla')
    expect(Object.keys(BEKLEYEN_MENU)).not.toContain('/en/calculate')
    expect(BEKLEYEN_URNLER).not.toContain('URN-206')
    expect(BEKLEYEN_URNLER).not.toContain('URN-233')
    expect(Object.keys(BEKLEYEN_MENU)).not.toContain('/tr/uygulama-alanlari')
    expect(Object.keys(BEKLEYEN_MENU)).not.toContain('/en/applications')
    expect(gercekDosya().kartlar.map((k) => k.urn)).not.toContain('URN-206')
    // ARC-426: Bilgi Merkezi (URN-204) yayında 200 veriyor; iki adres ve kartı listeden çıktı (liste boşaldı).
    expect(Object.keys(BEKLEYEN_MENU)).not.toContain('/tr/bilgi-merkezi')
    expect(Object.keys(BEKLEYEN_MENU)).not.toContain('/en/knowledge-hub')
    expect(BEKLEYEN_URNLER).not.toContain('URN-204')
    expect(gercekDosya().kartlar.map((k) => k.urn)).not.toContain('URN-204')
    expect(tohum.sabit.hesapla).toMatchObject({ tr: '/tr/hesapla', en: '/en/calculate' })
  })
})

describe('INV-YENI-SITE-MENU-2 · kol 3: kart-durum.cjs ayrıştırması bekleyen-menu.ts ile aynı', () => {
  it('betiğin metinden çıkardığı girdiler = modülün gerçek girdileri (sıra dahil)', () => {
    const metin = readFileSync(MENU_DOSYASI, 'utf8')
    const cikarilan = betik.bekleyenGirdileri(metin)
    expect(cikarilan.girdiler.map((g) => [g.adres, g.urn])).toEqual(Object.entries(BEKLEYEN_MENU))
    expect(cikarilan.urnler).toEqual([...BEKLEYEN_URNLER])
  })

  it('INV-SCRUB-1 alt-sınırı: yorumunda https:// geçen liste satırından adres ve URN doğru toplanır (şemadaki // yorum işareti sanılmaz); iki noktadan hemen sonraki // yorum DEĞİLDİR', () => {
    const iskelet = (govde: string) => `export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {\n${govde}\n}\n`
    const cikarilan = betik.bekleyenGirdileri(
      iskelet(
        [
          "  '/tr/markalar': 'URN-202', // bkz https://yeni.venthub.com.tr/tr/markalar",
          "  '/en/brands': 'URN-202',// kaynak: https://example.test/a//b?c=d",
          "  '/tr/belgeler': 'URN-205' // virgülsüz, https://example.test",
        ].join('\n'),
      ),
    )
    expect(cikarilan.girdiler.map((g) => [g.adres, g.urn])).toEqual([
      ['/tr/markalar', 'URN-202'],
      ['/en/brands', 'URN-202'],
      ['/tr/belgeler', 'URN-205'],
    ])
    expect(cikarilan.urnler).toEqual(['URN-202', 'URN-205'])
    // `:` ile biten bir değerden hemen sonra gelen // şema ayracıdır, yorum değil: satır tanınmaz ve atlanmaz
    expect(() => betik.bekleyenGirdileri(iskelet("  '/tr/a': 'URN-1'://x"))).toThrow(/tanınmayan satır/)
  })

  it('SABOTAJ: tanınmayan satır, tekrar eden adres, kapanmayan blok ve boş blok sessiz atlanmaz, hata verir', () => {
    const iskelet = (govde: string) => `export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {\n${govde}\n}\n`
    expect(() => betik.bekleyenGirdileri(iskelet("  '/tr/a': 'URN-1',\n  '/tr/b': \"URN-2\","))).toThrow(/tanınmayan satır/)
    expect(() => betik.bekleyenGirdileri(iskelet("  ['/tr/' + 'a']: 'URN-1',"))).toThrow(/tanınmayan satır/)
    expect(() => betik.bekleyenGirdileri(iskelet("  '/tr/a': 'URN-1',\n  '/tr/a': 'URN-2',"))).toThrow(/aynı adres iki kez/)
    expect(() => betik.bekleyenGirdileri("export const BEKLEYEN_MENU = {\n  '/tr/a': 'URN-1',\n")).toThrow(/kapanmıyor/)
    expect(() => betik.bekleyenGirdileri('const baska = 1\n')).toThrow(/bulunamadı/)
  })

  it('ARC-425 BOŞ LİSTE geçerlidir (en sıkı hâl): yalnız yorum/boş satır gövdesi bos=true, girdi ve URN yok; dolu liste bos=false', () => {
    const iskelet = (govde: string) => `export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {\n${govde}\n}\n`
    for (const govde of ['', '  // yalnız yorum', '\n  // bir\n\n  // iki\n']) {
      const c = betik.bekleyenGirdileri(iskelet(govde))
      expect([c.girdiler, c.urnler, c.bos]).toEqual([[], [], true])
    }
    expect(betik.bekleyenGirdileri(iskelet("  '/tr/a': 'URN-1',")).bos).toBe(false)
  })

  it('ARC-425 SABOTAJ: "ayrıştırma başarısız, liste boş göründü" KIRMIZI kalır: bildirim yok, tek satırlık `{}`, kapanmayan blok ve tanınmayan girdi hata verir (boş görünen liste sessiz geçmez)', () => {
    const iskelet = (govde: string) => `export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {\n${govde}\n}\n`
    expect(() => betik.bekleyenGirdileri('')).toThrow(/bulunamadı/)
    expect(() => betik.bekleyenGirdileri('export const BAŞKA = {\n}\n')).toThrow(/bulunamadı/)
    expect(() => betik.bekleyenGirdileri('export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {}\n')).toThrow(/bulunamadı/)
    expect(() => betik.bekleyenGirdileri('export const BEKLEYEN_MENU = {\n  // yorum\n')).toThrow(/kapanmıyor/)
    // girdi biçimi tanınmazsa boşmuş gibi atlanmaz
    expect(() => betik.bekleyenGirdileri(iskelet("  '/tr/a': URN_1,"))).toThrow(/tanınmayan satır/)
    // blok yorum satırı yorum sayılmaz: içindeki girdi sessizce atlanıp "boş liste" yeşili vermesin (denetçi bulgusu, PR 3217)
    expect(() => betik.bekleyenGirdileri(iskelet("  /* '/tr/a': 'URN-1', */"))).toThrow(/tanınmayan satır/)
    expect(() => betik.bekleyenGirdileri(iskelet("  '/tr/a': 'URN-1', '/tr/b': 'URN-2',"))).toThrow(/tanınmayan satır/)
  })

  it('ARC-425 dosya: boş kart listesi YALNIZ boş beklenen listeyle geçer; beklenen verilmediyse ya da doluysa kırmızı; boş liste + dolu dosya kırmızı', () => {
    const bos = { surum: 1, generatedAt: '2026-12-22T05:00:00.000Z', hash: '', kartlar: [] as unknown[] }
    bos.hash = betik.hashHesapla(bos.kartlar)
    expect(betik.dosyaSorunlari(bos, { beklenenUrnler: [] })).toEqual([])
    expect(betik.dosyaSorunlari(bos).join('\n')).toContain('kartlar boş')
    expect(betik.dosyaSorunlari(bos, { beklenenUrnler: ['URN-204'] }).join('\n')).toContain('kartlar boş')
    const dolu = dosyaYap(SIMDI)
    expect(betik.dosyaSorunlari(dolu, { beklenenUrnler: [] }).join('\n')).toContain('dosyada olup bekleyen listede olmayan kart')
  })
})

describe('INV-YENI-SITE-MENU-2 · kol 4: ön ek / startsWith kullanılmıyor (metin kuralı)', () => {
  /** Yorumlar atılır (kural açıklaması yorumda geçebilir); kalan kodda yasak çağrılar aranır. */
  const YASAK = /\b(startsWith|endsWith|indexOf)\b|\.(includes|match|matchAll|search|exec|test)\(|\bnew RegExp\(/g
  function yasakCagrilar(kod: string): string[] {
    const yorumsuz = kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    return [...yorumsuz.matchAll(YASAK)].map((m) => m[0])
  }

  it('bekleyen-menu.ts ve menu.e2e.ts adres eşleşmesinde ön ek/içerme/düzenli ifade kullanmaz', () => {
    expect(yasakCagrilar(readFileSync(MENU_DOSYASI, 'utf8'))).toEqual([])
    expect(yasakCagrilar(readFileSync(E2E_DOSYASI, 'utf8'))).toEqual([])
  })

  it('SABOTAJ: denetleyici yasak çağrıları koddan yakalar, yorumdakini saymaz', () => {
    expect(yasakCagrilar("if (yol.startsWith('/tr/markalar')) return true")).toEqual(['startsWith'])
    expect(yasakCagrilar("Object.keys(L).some((k) => yol.includes(k))")).toEqual(['.includes('])
    expect(yasakCagrilar("const e = new RegExp('^/tr/' + x)")).toEqual(['new RegExp('])
    expect(yasakCagrilar('const ok = /^\\/tr\\//.test(yol)')).toEqual(['.test('])
    expect(yasakCagrilar('// startsWith yasak\n/* indexOf( de yasak */\nconst x = 1')).toEqual([])
  })

  it('SABOTAJ: ön ek tuzağı karar işlevinde kırmızı; ön ekli bir uygulama aynı girdiyi YANLIŞLIKLA bilinen sayardı', () => {
    const onEkliBilinenMi = (yol: string) => Object.keys(FIKSTUR_MENU).some((anahtar) => yol.startsWith(anahtar))
    const tuzaklar = ['/tr/bilgi-merkezi/ek', '/tr/bilgi-merkezi/', '/en/knowledge-hub/ek', '/en/knowledge-hub/orders']
    const dosya = dosyaYap(SIMDI)
    for (const yol of tuzaklar) {
      expect(onEkliBilinenMi(yol), `ön ekli uygulama ${yol} adresini bilinen sayar (kusur gizlenirdi)`).toBe(true)
      const karar = menuKararlari([sonuc404(yol)], dosya, SIMDI)
      expect(karar.bilinen, yol).toEqual([])
      expect(karar.kirmizi.length, yol).toBe(1)
      expect(karar.kirmizi[0], yol).toContain('bekleyen listede YOK')
    }
  })
})

describe('INV-YENI-SITE-MENU-2 · kol 5: karar tablosu (menuKararlari)', () => {
  const dosya = dosyaYap(SIMDI)

  it('listede + kart AÇIK + 404 → bilinen: kırmızı yok, kayıt düşer (kart numarası ve sütun açıklamada)', () => {
    const karar = menuKararlari([sonuc404('/tr/bilgi-merkezi'), sonuc404('/en/knowledge-hub')], dosya, SIMDI)
    expect(karar.kirmizi).toEqual([])
    expect(karar.bilinen.map((b) => [b.urn, b.durum])).toEqual([
      ['URN-204', 404],
      ['URN-204', 404],
    ])
    expect(karar.bilinen[0]!.aciklama).toContain('URN-204 açık (Backlog)')
  })

  it('listedeki HER adres kartı açıkken bilinen sayılır (2 adres, 1 kart): liste ile karar tablosu aynı kümeyi kullanır', () => {
    const sonuclar = Object.keys(FIKSTUR_MENU).map(sonuc404)
    const karar = menuKararlari(sonuclar, dosya, SIMDI)
    expect(karar.kirmizi).toEqual([])
    expect(karar.bilinen.length).toBe(Object.keys(FIKSTUR_MENU).length)
  })

  it('listede + kart Done + 404 → KIRMIZI (sayfa yayında değil ya da kart erken kapandı)', () => {
    const karar = menuKararlari([sonuc404('/tr/bilgi-merkezi')], dosyaYap(SIMDI, ['URN-204']), SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi).toHaveLength(1)
    expect(karar.kirmizi[0]).toContain('URN-204 kartı Done')
  })

  it('Done kartın HER adresi kırmızı olur, bilinen kalmaz', () => {
    const karar = menuKararlari([sonuc404('/tr/bilgi-merkezi'), sonuc404('/en/knowledge-hub')], dosyaYap(SIMDI, ['URN-204']), SIMDI)
    expect(karar.kirmizi).toHaveLength(2)
    expect(karar.bilinen).toEqual([])
  })

  it('listede OLMAYAN 404 ve 500 → KIRMIZI "bekleyen listede YOK"', () => {
    const karar = menuKararlari([sonuc404('/tr/olmayan'), { adres: 'https://canli.test/tr/olmayan-iki', durum: 500 }], dosya, SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi).toHaveLength(2)
    for (const satir of karar.kirmizi) expect(satir).toContain('bekleyen listede YOK')
  })

  // E1 (denetçi, ENGELLEYİCİ): "bilinen" yalnız sayfanın YOKLUĞUNU gösteren durumdur. 5xx, 401, 403, 429 bir arızayı ya da erişim
  // sorununu gösterir; bekleyen listedeki adreste de gerçek bir kusuru gizlerdi (kapı gevşerdi). Her durum için ayrı kol.
  it.each([404, 410])('E1: listede + kart AÇIK + %i → bilinen (sayfanın yokluğu)', (durum) => {
    const karar = menuKararlari([{ adres: 'https://canli.test/tr/bilgi-merkezi', durum }], dosya, SIMDI)
    expect(karar.kirmizi).toEqual([])
    expect(karar.bilinen.map((b) => [b.urn, b.durum])).toEqual([['URN-204', durum]])
  })

  it.each([500, 503, 403, 429])('E1: listede + kart AÇIK + %i → KIRMIZI "beklenmeyen durum", bilinen DEĞİL', (durum) => {
    const karar = menuKararlari([{ adres: 'https://canli.test/tr/bilgi-merkezi', durum }], dosya, SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi).toHaveLength(1)
    expect(karar.kirmizi[0]).toContain('beklenmeyen durum')
    expect(karar.kirmizi[0]).toContain(String(durum))
    expect(karar.kirmizi[0]).toContain('URN-204')
  })

  it('E1: diğer 4xx/5xx de bilinen sayılmaz (400, 401, 405, 502, 504); yalnız 404 ve 410 geçer', () => {
    for (const durum of [400, 401, 405, 408, 451, 502, 504]) {
      const karar = menuKararlari([{ adres: 'https://canli.test/tr/bilgi-merkezi', durum }], dosya, SIMDI)
      expect(karar.bilinen, String(durum)).toEqual([])
      expect(karar.kirmizi[0], String(durum)).toContain('beklenmeyen durum')
    }
  })

  it('E1 FİKSTÜRÜ: aynı koşuda 404 (bilinen) ile 500 (arıza) birlikte → 404 bilinen kalır, 500 kırmızı olur ve sayfa yokluğunu gizlemez', () => {
    const karar = menuKararlari(
      [sonuc404('/tr/bilgi-merkezi'), { adres: 'https://canli.test/tr/belgeler', durum: 500 }, { adres: 'https://canli.test/en/calculate', durum: 503 }],
      dosya,
      SIMDI,
    )
    expect(karar.bilinen.map((b) => b.urn)).toEqual(['URN-204'])
    expect(karar.kirmizi).toHaveLength(2)
  })

  it('E1: beklenmeyen durum kart dosyasına bakmadan kırmızıdır (bayat/null dosyada da aynı mesaj, dosya hatası arkasına saklanmaz)', () => {
    const karar = menuKararlari([{ adres: 'https://canli.test/tr/bilgi-merkezi', durum: 500 }], null, SIMDI)
    expect(karar.kirmizi[0]).toContain('beklenmeyen durum')
    expect(karar.kirmizi[0]).not.toContain('okunamadı')
  })

  it('listede olup kartı dosyada OLMAYAN adres → KIRMIZI (dosya geçerli, kart satırı yok)', () => {
    const d = kopya(dosya)
    d.kartlar.push({ ...d.kartlar[0]!, urn: 'URN-999', numara: 'URN-999', id: 'ek-kimlik' })
    d.kartlar = d.kartlar.filter((k) => k.urn !== 'URN-204')
    const karar = menuKararlari([sonuc404('/tr/bilgi-merkezi')], yenidenHashle(d), SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi[0]).toContain("URN-204 kart-durum.json'da YOK")
  })

  it('dosya okunamadı (null) ya da hash bozuk (elle düzenlenmiş) → bilinen sayılmaz, KIRMIZI', () => {
    expect(menuKararlari([sonuc404('/tr/bilgi-merkezi')], null, SIMDI).kirmizi[0]).toContain('okunamadı')
    const elle = kopya(dosya)
    elle.kartlar[0]!.acik = false
    elle.kartlar[0]!.columnId = 'done'
    const karar = menuKararlari([sonuc404('/tr/bilgi-merkezi')], elle, SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi[0]).toContain('kart-durum.json geçersiz')
  })

  it('tazelik: tam 3 gün tazedir (bilinen), 1 ms fazlası BAYAT → KIRMIZI ve mesaj komutu söyler; gelecekteki tarih geçersiz', () => {
    const sinirdaki = dosyaYap(new Date(SIMDI.getTime() - KART_DURUM_BAYATLIK_MS))
    expect(menuKararlari([sonuc404('/tr/bilgi-merkezi')], sinirdaki, SIMDI).bilinen).toHaveLength(1)

    const bayat = dosyaYap(new Date(SIMDI.getTime() - KART_DURUM_BAYATLIK_MS - 1))
    const karar = menuKararlari([sonuc404('/tr/bilgi-merkezi')], bayat, SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi[0]).toContain(BAYAT_MESAJI)
    expect(BAYAT_MESAJI).toBe('kart-durum.json bayat, node scripts/board/kart-durum.cjs --yaz')

    const gelecek = dosyaYap(new Date(SIMDI.getTime() + 10 * 60 * 1000))
    expect(menuKararlari([sonuc404('/tr/bilgi-merkezi')], gelecek, SIMDI).kirmizi[0]).toContain('gelecekte')
  })

  it('bayat dosya yalnız KULLANILIRSA kırmızı yapar: hiçbir adres 4xx değilse dosyaya bakılmaz', () => {
    const bayat = dosyaYap(new Date(SIMDI.getTime() - 30 * 24 * 60 * 60 * 1000))
    const karar = menuKararlari([{ adres: 'https://canli.test/tr/urunler', durum: 200 }], bayat, SIMDI)
    expect(karar).toEqual({ kirmizi: [], bilinen: [] })
  })

  it('ağ hatası KIRMIZI (listedeki adreste de): durumu bilinmeyen adres bekleyen sayılmaz', () => {
    const karar = menuKararlari([{ adres: 'https://canli.test/tr/markalar', hata: 'getaddrinfo ENOTFOUND' }], dosya, SIMDI)
    expect(karar.bilinen).toEqual([])
    expect(karar.kirmizi[0]).toContain('AĞ HATASI')
  })

  // O4 (denetçi): listede olup AÇILAN adres artık "bekleyen" değildir; liste sessizce eskimesin diye KIRMIZIDIR ve ne yapılacağını söyler.
  it.each([200, 204, 301])('O4: listede + %i (açılıyor) → KIRMIZI "listeden çıkar: <adres>"; kart açık ya da Done fark etmez', (durum) => {
    for (const d of [dosya, dosyaYap(SIMDI, ['URN-204'])]) {
      const karar = menuKararlari([{ adres: 'https://canli.test/tr/bilgi-merkezi', durum }], d, SIMDI)
      expect(karar.bilinen).toEqual([])
      expect(karar.kirmizi).toHaveLength(1)
      expect(karar.kirmizi[0]).toContain('listeden çıkar: /tr/bilgi-merkezi')
      expect(karar.kirmizi[0]).toContain('URN-204')
    }
  })

  it('O4: listede OLMAYAN adres 2xx ise sessiz geçer (kırmızı yalnız LİSTEDE olup açılana)', () => {
    expect(menuKararlari([{ adres: 'https://canli.test/tr/urunler', durum: 200 }], dosya, SIMDI)).toEqual({ kirmizi: [], bilinen: [] })
  })

  it('O4: bayat/okunamayan dosya "listeden çıkar" kararını DEĞİŞTİRMEZ (dosyaya bakılmaz)', () => {
    const karar = menuKararlari([{ adres: 'https://canli.test/tr/bilgi-merkezi', durum: 200 }], null, SIMDI)
    expect(karar.kirmizi).toHaveLength(1)
    expect(karar.kirmizi[0]).toContain('listeden çıkar')
  })

  it('anahtar yol + sorgudur: köken ve parça atılır, sorgu eşleşmeyi bozar (tam eşitlik)', () => {
    expect(yolAnahtari('https://yeni.venthub.com.tr/tr/bilgi-merkezi#sss')).toBe('/tr/bilgi-merkezi')
    expect(yolAnahtari('/tr/bilgi-merkezi')).toBe('/tr/bilgi-merkezi')
    expect(menuKararlari([sonuc404('/tr/bilgi-merkezi?x=1')], dosya, SIMDI).kirmizi).toHaveLength(1)
    expect(menuKararlari([{ adres: 'https://baska.test/tr/bilgi-merkezi', durum: 404 }], dosya, SIMDI).bilinen).toHaveLength(1)
  })

  it('SABOTAJ: "her 4xx bilinen" ya da "kartı hiç bakmadan bilinen" gevşek uygulaması bu tabloyu kırar (kapı gevşemez)', () => {
    const gevsek = (s: MenuSonucu) => 'durum' in s && s.durum >= 400
    const girdiler: MenuSonucu[] = [sonuc404('/tr/olmayan'), sonuc404('/tr/bilgi-merkezi')]
    expect(girdiler.every(gevsek)).toBe(true)
    // gerçek uygulama: listede olmayan kırmızı, Done kartın adresi kırmızı
    expect(menuKararlari([sonuc404('/tr/olmayan')], dosya, SIMDI).kirmizi).toHaveLength(1)
    expect(menuKararlari([sonuc404('/tr/bilgi-merkezi')], dosyaYap(SIMDI, ['URN-204']), SIMDI).kirmizi).toHaveLength(1)
  })

  it('GERÇEK liste ve gerçek kart-durum.json ile karar (liste boş da olabilir, ARC-426): listedeki her adres bilinen/kırmızı olur, listede olmayan 404 kırmızı, 200 sessiz geçer', () => {
    const d = gercekDosya() as unknown as KartDurumDosyasi
    // Gerçek dosyanın KENDİ üretim anından 1 saat sonrası: tazelik burada ölçülmez (zamana bağlı), kart sınıflaması ölçülür.
    const oAn = new Date(Date.parse(d.generatedAt) + 60 * 60 * 1000)
    const adresler = Object.keys(BEKLEYEN_MENU)
    const karar = menuKararlariGercek(adresler.map(sonuc404), d, oAn)
    expect(karar.bilinen.length + karar.kirmizi.length).toBe(adresler.length)
    // en sıkı hâl: listede olmayan adreste 404 kırmızıdır, 200 geçer
    expect(menuKararlariGercek([sonuc404('/tr/listede-olmayan-sayfa')], d, oAn).kirmizi.join('\n')).toContain('bekleyen listede YOK')
    expect(menuKararlariGercek([{ adres: 'https://canli.test/tr/urunler', durum: 200 }], d, oAn)).toEqual({ kirmizi: [], bilinen: [] })
  })
})

describe('INV-YENI-SITE-MENU-2 · kol 6: menu.e2e.ts kararı bekleyen-menu.ts\'e bağlar (kaynak kilidi, K2)', () => {
  /**
   * NİÇİN: karar işlevi (kol 5) mükemmel olsa da menu.e2e.ts onu ÇAĞIRMAZSA ya da sonucunu iddia etmezse canlı kapı sessizce yeşil olur
   * (kırmızı listesi hesaplanır ama hiçbir şey onu sınamaz). Vitest e2e dosyasını çalıştırmaz; bu yüzden bağlantı kaynak metninden ölçülür.
   * Yorumlar atılır: yorumlanmış çağrı "var" sayılmaz.
   */
  const yorumsuz = (kod: string): string => kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  function eksikler(kod: string): string[] {
    const k = yorumsuz(kod)
    const eksik: string[] = []
    if (!/import \{[^}]*\bmenuKararlari\b[^}]*\} from '\.\/bekleyen-menu'/.test(k)) eksik.push("menuKararlari, './bekleyen-menu'ten içe aktarılmıyor")
    if (!/\bmenuKararlari\(\s*sonuclar\s*,\s*kartDurumunuOku\(\)\s*,\s*new Date\(\)\s*\)/.test(k)) {
      eksik.push('menuKararlari(sonuclar, kartDurumunuOku(), new Date()) çağrısı yok (kart durumu ya da zaman karara verilmiyor)')
    }
    if (!/expect\(\s*karar\.kirmizi\s*,[\s\S]*?\)\s*\.toEqual\(\[\]\)/.test(k)) eksik.push('expect(karar.kirmizi, …).toEqual([]) iddiası yok (kırmızılar hesaplanıyor ama sınanmıyor)')
    if (!/readFileSync\(path\.join\(__dirname, 'kart-durum\.json'\), 'utf8'\)/.test(k)) eksik.push("kartDurumunuOku commit'li kart-durum.json'u okumuyor")
    return eksik
  }
  const KAYNAK = readFileSync(E2E_DOSYASI, 'utf8').replace(/\r\n/g, '\n') // CRLF çalışma kopyası: çok satırlı sabotaj metni LF ister

  it('gerçek menu.e2e.ts: içe aktarma, karar çağrısı, kırmızı iddiası ve kart durumu okuması yerinde', () => {
    expect(eksikler(KAYNAK)).toEqual([])
  })

  it('SABOTAJ: çağrı silinir/yorumlanır, kart durumu verilmez, iddia gevşer ya da dosya okuması değişirse AYRIŞIR (sağlam kaynak boş, bozuk kaynak dolu)', () => {
    const cagri = 'menuKararlari(sonuclar, kartDurumunuOku(), new Date())'
    const iddia = '.toEqual([])'
    expect(KAYNAK.includes(cagri), 'sabotaj hedefi (çağrı) kaynakta yok; kaynak değişti, sabotajı güncelle').toBe(true)
    expect(KAYNAK.includes(iddia), 'sabotaj hedefi (iddia) kaynakta yok; kaynak değişti, sabotajı güncelle').toBe(true)
    const bozuklar: Array<[string, string]> = [
      ['çağrı yorumlandı', KAYNAK.replace(`const karar = ${cagri}`, `// const karar = ${cagri}\n        const karar = { kirmizi: [], bilinen: [] }`)],
      ['kart durumu verilmiyor', KAYNAK.replace(cagri, 'menuKararlari(sonuclar, null, new Date())')],
      ['zaman verilmiyor', KAYNAK.replace(cagri, 'menuKararlari(sonuclar, kartDurumunuOku(), new Date(0))')],
      ['iddia gevşedi', KAYNAK.replace(iddia, '.toBeDefined()')],
      ['iddia yorumlandı', KAYNAK.replace('expect(\n          karar.kirmizi,', '// expect(\n          karar.kirmizi,')],
      ['dosya okuması değişti', KAYNAK.replace("'kart-durum.json'", "'baska.json'")],
      ['içe aktarma düştü', KAYNAK.replace("import { type MenuSonucu, menuKararlari } from './bekleyen-menu'", "import { type MenuSonucu } from './bekleyen-menu'")],
    ]
    for (const [ad, kod] of bozuklar) {
      expect(kod, `${ad}: sabotaj metni değişmedi (hedef bulunamadı)`).not.toBe(KAYNAK)
      expect(eksikler(kod).length, `${ad}: kilit bozuk kaynağı yakalamadı`).toBeGreaterThan(0)
    }
  })
})
