import { describe, expect, it } from 'vitest'
import { AILELER, argumanlar, BOLUMLER, GORSEL_ADRESI, gorselleriCoz, gorselYollari, istegeBagliDenetle, MEDYA, raporDenetle, satirlariKur, veriOku } from '../katalog-seri-kaydi.mjs'
import { planKur, SERI_GORSELLERI } from '../seri-gorsel-r2-yukle.mjs'

const kimlik = Object.fromEntries(AILELER.map((k, i) => [k, `id-${i}`]))

describe('katalog-seri-kaydi (KTL-176)', () => {
  it('iki serinin prototip kaydı okunur; zorunlu bölümler dolu', () => {
    for (const kod of AILELER) {
      const k = veriOku(kod)
      for (const b of BOLUMLER) expect(Array.isArray(k[b]) && k[b].length > 0, `${kod}.${b}`).toBe(true)
    }
  })

  it('satırlar yalnız iş anahtarı (kod) ve seri_kaydi taşır', () => {
    const { satirlar } = satirlariKur(kimlik)
    expect(satirlar.map((s: { kod: string }) => s.kod)).toEqual(AILELER)
    for (const s of satirlar) expect(Object.keys(s).sort()).toEqual(['kod', 'seri_kaydi'])
  })

  it('kayıttaki 4 görsel yolunun hepsi yükleme tablosunda var; hiçbir göreli yol açıkta kalmaz', () => {
    const yollar = AILELER.flatMap((k) => gorselYollari(veriOku(k)))
    // kesit.gorsel ile bloklar[].gorsel.src aynı kesit görselini gösterir (KTL-190): tabloda tek kayıt
    expect([...new Set(yollar)].sort()).toEqual(SERI_GORSELLERI.map((g: { goreli: string }) => g.goreli).sort())
    expect(satirlariKur(kimlik).cozulemeyen).toEqual([])
  })

  it('medyada olmayan görsel listelenir; atla açıkken görselli öğe diziden çıkar, paket reddedilmez, başka alan değişmez', () => {
    const yuklu = new Set([GORSEL_ADRESI['gorsel/olcu/lineo-quiet-a.png']])
    const { satirlar, cozulemeyen } = satirlariKur(kimlik, veriOku, GORSEL_ADRESI, { yuklu, atla: true })
    expect(cozulemeyen).toHaveLength(4) // blok görseli, kesit görseli, ölçü çizimi B, in-line yuvarlak ölçü çizimi
    const lq = satirlar.find((s: { kod: string }) => s.kod === 'vortice-lineo-quiet')!.seri_kaydi
    expect(lq.kesit).toBeUndefined() // görseli medyada yok: kesit bölümü atlanır, paket reddedilmez
    expect(lq.olcuCizimi.map((c: { dosya: string }) => c.dosya)).toEqual([GORSEL_ADRESI['gorsel/olcu/lineo-quiet-a.png']])
    expect(JSON.stringify(lq)).not.toContain('gorsel/')
    expect(JSON.stringify(lq)).toContain('Katalog s.19 kendi içinde çelişkili')
    const cc = satirlar.find((s: { kod: string }) => s.kod === 'vortice-vort-commercial-in-line-circular')!.seri_kaydi
    expect(cc.olcuCizimi).toEqual([])
    expect(cc.ozet.length).toBeGreaterThan(0)
  })

  it('görsel çevirmesi yalnız yolu değiştirir; atla kapalıyken çevrilemeyen yol olduğu gibi kalır', () => {
    const k = { a: [{ src: 'gorsel/x.png', baska: 'dokunma' }], dosya: 'gorsel/y.png', url: `${MEDYA}/z.png` }
    const { kayit, cozulemeyen } = gorselleriCoz(k, { 'gorsel/x.png': `${MEDYA}/x.png` })
    expect(kayit.a[0]).toEqual({ src: `${MEDYA}/x.png`, baska: 'dokunma' })
    expect(kayit.dosya).toBe('gorsel/y.png')
    expect(cozulemeyen).toEqual(['gorsel/y.png'])
    expect(gorselYollari(k)).toEqual(['gorsel/x.png', 'gorsel/y.png'])
  })

  it('yükleme planı: dosyası olmayan görsel eksik sayılır (hata değil), anahtar biçimsizse ve çakışırsa durur', () => {
    const var_mi = (y: unknown) => !String(y).endsWith('lineo-quiet-yapi-kesit.png')
    const plan = planKur(SERI_GORSELLERI, 'D:/k', var_mi, () => Buffer.from('x'))
    expect(plan.filter((p: { eksik: boolean }) => p.eksik).map((p: { goreli: string }) => p.goreli)).toEqual(['gorsel/lineo-quiet-yapi-kesit.png'])
    // Ölçü çizimleri 24 Kasım yüklemesiyle R2'de zaten var: dosya okunmaz, yüklenmez
    expect(plan.filter((p: { mevcut?: boolean }) => p.mevcut).map((p: { anahtar: string }) => p.anahtar)).toEqual(['olcu/lineo-quiet-a.png', 'olcu/lineo-quiet-b.png', 'olcu/in-line-yuvarlak-s45.png'])
    expect(planKur(SERI_GORSELLERI, 'D:/k', () => true, () => Buffer.from('x'))[0]).toMatchObject({ eksik: false, tur: 'image/png', boyut: 1, anahtar: 'seri/vortice-lineo-quiet/yapi-kesit.png' })
    expect(() => planKur([{ goreli: 'g', anahtar: 'Seri/X.png', dosya: 'a' }], 'D:/k', var_mi)).toThrow(/biçimsiz/)
    expect(() => planKur([SERI_GORSELLERI[0], SERI_GORSELLERI[0]], 'D:/k', var_mi, () => Buffer.from('x'))).toThrow(/çakışan/)
  })

  it('canlıda olmayan aile pakete girmez; boş bölüm durdurur', () => {
    expect(() => satirlariKur({ [AILELER[0]]: 'x' })).toThrow(/canlıda olmayan aile/)
    expect(() => satirlariKur(kimlik, () => ({ ozet: [], hangisi: [1], bloklar: [1], sss: [1], kullanim: [1] }))).toThrow(/ozet/)
  })

  it('isteğe bağlı aksesuar ve iddia bölümleri: yoksa geçer, biçimi bozuksa paket durur', () => {
    const iki = (s: string) => ({ tr: s, en: s })
    const temel = { ozet: [1], hangisi: [1], bloklar: [1], sss: [1], kullanim: [1] }
    expect(istegeBagliDenetle(temel)).toEqual([])
    expect(istegeBagliDenetle({ ...temel, iddia: iki('x'), aksesuar: { kaynak: iki('k'), ogeler: [{ b: iki('a'), t: iki('b') }] } })).toEqual([])
    expect(istegeBagliDenetle({ ...temel, iddia: { tr: 'x' } })[0]).toMatch(/iddia/)
    expect(istegeBagliDenetle({ ...temel, aksesuar: { ogeler: [] } })[0]).toMatch(/aksesuar/)
    expect(istegeBagliDenetle({ ...temel, aksesuar: { ogeler: [{ b: iki('a') }] } })[0]).toMatch(/ogeler\[0\]/)
    expect(() => satirlariKur(kimlik, () => ({ ...temel, iddia: 'düz metin' }))).toThrow(/iddia/)
  })

  it('KTL-192 ozetMetin: yoksa geçer; Lineo Quiet kaydında iki dilli metin ve sınırla durur, diğer seride yoktur; biçim bozuksa paket durur', () => {
    const iki = (s: string) => ({ tr: s, en: s })
    const temel = { ozet: [1], hangisi: [1], bloklar: [1], sss: [1], kullanim: [1] }
    expect(istegeBagliDenetle({ ...temel, ozetMetin: { metin: iki('m') } })).toEqual([])
    expect(istegeBagliDenetle({ ...temel, ozetMetin: { metin: iki('m'), sinir: iki('s') } })).toEqual([])
    expect(istegeBagliDenetle({ ...temel, ozetMetin: { sinir: iki('s') } })[0]).toMatch(/ozetMetin\.metin/)
    expect(istegeBagliDenetle({ ...temel, ozetMetin: { metin: iki('m'), sinir: { tr: 's' } } })[0]).toMatch(/ozetMetin\.sinir/)
    expect(istegeBagliDenetle({ ...temel, ozetMetin: 'düz' })[0]).toMatch(/ozetMetin/)
    const { satirlar } = satirlariKur(kimlik)
    const lq = satirlar.find((s: { kod: string }) => s.kod === 'vortice-lineo-quiet')!.seri_kaydi
    expect(lq.ozetMetin.metin.tr).toMatch(/ses emici kaplama/)
    expect(lq.ozetMetin.sinir.en).toMatch(/639 mm/)
    const cc = satirlar.find((s: { kod: string }) => s.kod !== 'vortice-lineo-quiet')!.seri_kaydi
    expect(cc.ozetMetin).toBeUndefined()
  })

  it('KTL-190 kesit: Lineo Quiet kaydında iki dilli 6 işaretle durur, görseli medya adresine çevrilir, diğer seride yoktur', () => {
    const { satirlar } = satirlariKur(kimlik)
    const lq = satirlar.find((s: { kod: string }) => s.kod === 'vortice-lineo-quiet')!.seri_kaydi
    expect(lq.kesit.gorsel).toBe(GORSEL_ADRESI['gorsel/lineo-quiet-yapi-kesit.png'])
    expect(lq.kesit.gorsel).toBe(`${MEDYA}/seri/vortice-lineo-quiet/yapi-kesit.png`)
    expect(lq.kesit.isaretler).toHaveLength(6)
    expect(istegeBagliDenetle(lq)).toEqual([])
    const cc = satirlar.find((s: { kod: string }) => s.kod === 'vortice-vort-commercial-in-line-circular')!.seri_kaydi
    expect(cc.kesit).toBeUndefined()
    // blok görseliyle kesit görseli aynı medya adresine çözülür
    expect(JSON.stringify(lq)).not.toContain('"gorsel/')
  })

  it('KTL-190 kesit denetimi: yoksa geçer; görsel, alt, işaret yüzdesi ve iki dil bozuksa paket durur', () => {
    const iki = (s: string) => ({ tr: s, en: s })
    const temel = { ozet: [1], hangisi: [1], bloklar: [1], sss: [1], kullanim: [1] }
    const iyi = { gorsel: 'gorsel/x.png', alt: iki('a'), isaretler: [{ x: 10, y: 20, ad: iki('b'), aciklama: iki('c') }] }
    expect(istegeBagliDenetle({ ...temel, kesit: iyi })).toEqual([])
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, baslik: iki('t') } })).toEqual([])
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, gorsel: '' } })[0]).toMatch(/kesit\.gorsel/)
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, alt: 'düz' } })[0]).toMatch(/kesit\.alt/)
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, baslik: { tr: 'x' } } })[0]).toMatch(/kesit\.baslik/)
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, isaretler: [] } })[0]).toMatch(/kesit\.isaretler/)
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, isaretler: [{ ...iyi.isaretler[0], x: 120 }] } })[0]).toMatch(/isaretler\[0\].*0-100/)
    expect(istegeBagliDenetle({ ...temel, kesit: { ...iyi, isaretler: [{ ...iyi.isaretler[0], aciklama: { tr: 'x' } }] } })[0]).toMatch(/isaretler\[0\].*\{tr, en\}/)
    expect(() => satirlariKur(kimlik, () => ({ ...temel, kesit: 'düz' }))).toThrow(/kesit/)
  })

  it('kuru koşu raporu: 2 satır, 0 hata, silme ve ekleme yok, hedef dışı kolon reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 2, ekle: 0, guncelle: 2, degismez: 0, hata: 0, sil: 0 }, satirlar: [] }
    expect(raporDenetle(iyi, 2)).toEqual([])
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 1 } }, 2)[0]).toMatch(/ekleniyor/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 2)[0]).toMatch(/siliniyor/)
    expect(raporDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { ad_tr: {} } }] }, 2)[0]).toMatch(/hedef dışı/)
    expect(raporDenetle({ ok: false, ozet: { hata: 1, toplam: 2 }, satirlar: [{ sira: 2, hatalar: ['x'] }] }, 2)[0]).toMatch(/satır 2/)
  })

  it('bilinmeyen ve değersiz bayrak durdurur', () => {
    expect(() => argumanlar(['--yaa'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
  })
})
