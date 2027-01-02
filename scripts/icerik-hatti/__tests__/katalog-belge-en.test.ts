import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DUZELTME, IC_NOT, PAKET, argumanlar, geriAlmaKilidi, hedefNesne, hedefSatirlar, kaynakDenetle, kilit, ozet, sha, sonDenetim, trliMi, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-belge-en.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const PROTOTIP = 'C:/tmp/ops653/site/vitrin/assets/icerik'

type Satir = Record<string, unknown>
type Spec = { kod: string; belge: string[] | null; sayfa: { tr: string; en: string; onceSha: string | null; kaynak: string } | null }
const PK = PAKET as Spec[]
const spec = (kod: string): Spec => PK.find((p) => p.kod === kod)!
const olcuKur = (belge: string, sayfa = '35', ek: Satir = {}): Satir => ({ birim: 'mm', harf: ['A', 'B'], cizim: [{ gorsel: 'x.png', kaynakSayfa: 3, modeller: [] }], olcu: { SKU1: { A: 10 } }, kaynak: { belge, sayfa, ...ek } })
// Canlıdaki ESKİ sayfa metni: onceSha'sı olan seride sha'sı tutan (iç notlu) metin yerine sınama için kendi metnini kullanan sahte; sha ayrıca doğrulanır.
const ESKI_SAYFA = 'ESKI metin sha taşıyan'
const canliKur = (degis: (kod: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...PK.map((p, i) => degis(p.kod, { id: `id${i}`, kod: p.kod, durum: 'yayinda', ad: 'x', olcu_cizimi: olcuKur(p.belge ? p.belge[0] : 'Vortice Industrial Ventilation (163043)', p.sayfa ? p.sayfa.tr : '35') })),
  { id: 'baska', kod: 'baska-seri', durum: 'yayinda', ad: 'y', olcu_cizimi: olcuKur('Vortice Industrial Ventilation (163043)') },
]

describe('katalog-belge-en (KTL-223, OPS-823)', () => {
  it('paket 22 seri; özet ve onay numarası başlıktaki ile aynı; EN adlar Türkçe sözcük taşımaz, TR belge adı Türkçedir', () => {
    expect(PK).toHaveLength(22)
    expect(new Set(PK.map((p) => p.kod)).size).toBe(22)
    expect(PK.filter((p) => p.belge)).toHaveLength(20)
    expect(PK.filter((p) => p.sayfa)).toHaveLength(9)
    expect(PK.filter((p) => p.sayfa?.onceSha)).toHaveLength(3)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-belge-en.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('823')
    expect(PK.every((p) => !p.belge || (trliMi(p.belge[0]) && !trliMi(p.belge[1])))).toBe(true)
    expect(PK.every((p) => !p.sayfa || (!trliMi(p.sayfa.en) && !IC_NOT.test(p.sayfa.tr)))).toBe(true)
    expect(DUZELTME).toEqual(['vortice-lineo-es'])
  })

  describe('hedef nesne', () => {
    it('belge_en belgeden, sayfa_en sayfadan hemen sonra gelir; başka alan değişmez; girdi değişmez', () => {
      const o = olcuKur('Katalog', '21 (aynı boydaki sürümler aynı ölçü satırından)', { ek: 'not' })
      const h = hedefNesne(o, spec('vortice-qbk-he-comfort')) as { kaynak: Record<string, unknown> } & Satir
      expect(h.kaynak).toEqual({ belge: 'Katalog', belge_en: 'Catalogue', sayfa: '21 (aynı boydaki sürümler aynı ölçü satırından)', sayfa_en: '21 (versions of the same size use the same dimension row)', ek: 'not' })
      expect(Object.keys(h.kaynak)).toEqual(['belge', 'belge_en', 'sayfa', 'sayfa_en', 'ek'])
      expect({ ...h, kaynak: null }).toEqual({ ...o, kaynak: null })
      expect((o.kaynak as Record<string, unknown>).belge_en).toBeUndefined()
    })

    it('yalnız sayfa serisinde belge değişmez ve belge_en eklenmez; yalnız belge serisinde sayfa_en eklenmez', () => {
      const a = hedefNesne(olcuKur('Vortice Industrial Ventilation (163043)', '81 (uzun gövde), s.82 (kısa gövde SC)'), spec('vortice-mpc-ed-f400')) as { kaynak: Record<string, unknown> }
      expect(a.kaynak).toEqual({ belge: 'Vortice Industrial Ventilation (163043)', sayfa: '81 (uzun gövde), s.82 (kısa gövde SC)', sayfa_en: '81 (long casing), p.82 (short casing SC)' })
      const b = hedefNesne(olcuKur('Vortice LINEO kataloğu (193047, Mayıs 2026)', '35'), spec('vortice-lineo-es')) as { kaynak: Record<string, unknown> }
      expect(b.kaynak).toEqual({ belge: 'Vortice LINEO kataloğu (193047, Mayıs 2026)', belge_en: 'Vortice LINEO catalogue (193047, May 2026)', sayfa: '35' })
    })

    it('iç notlu eski sayfa (sha eşleşir) yeni TR metne indirilir, EN eklenir', () => {
      const s = spec('jet-serisi')
      const o = olcuKur(s.belge![0], ESKI_SAYFA)
      const h = hedefNesne(o, s) as { kaynak: Record<string, unknown> }
      expect(h.kaynak.sayfa).toBe(s.sayfa!.tr)
      expect(h.kaynak.sayfa_en).toBe(s.sayfa!.en)
      expect(String(h.kaynak.sayfa)).not.toMatch(IC_NOT)
    })
  })

  it('hedef satırlar yalnız kod ve olcu_cizimi taşır', () => {
    const satirlar = hedefSatirlar(canliKur())
    expect(satirlar).toHaveLength(22)
    expect(satirlar.every((s: Satir) => Object.keys(s).sort().join() === 'kod,olcu_cizimi')).toBe(true)
  })

  describe('önceki değer kilidi', () => {
    it('temiz canlıda, kısmen yazılmış ve tamamlanmış canlıda (idempotent) temiz', () => {
      expect(kilit(canliKur())).toEqual([])
      const kismi = canliKur((k, s) => (k === 'jet-serisi' ? s : k === 'vortice-hri-dh' ? { ...s, olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, spec(k)) } : s))
      expect(kilit(kismi)).toEqual([])
      expect(kilit(canliKur((k, s) => ({ ...s, olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, spec(k)) })))).toEqual([])
    })

    it('seri yok / yayında değil / belge ya da sayfa değişmiş / başka belge_en,sayfa_en varsa reddeder', () => {
      expect(kilit(canliKur().filter((s) => s.kod !== PK[0]!.kod)).join()).toContain('canlıda 0 satır')
      expect(kilit(canliKur((k, s) => (k === PK[1]!.kod ? { ...s, durum: 'taslak' } : s))).join()).toContain('yayında olmalı')
      expect(kilit(canliKur((k, s) => (k === 'vortice-hri-dh' ? { ...s, olcu_cizimi: olcuKur('Başka belge') } : s))).join()).toContain('değer değişmiş')
      expect(kilit(canliKur((k, s) => (k === 'vortice-vort-quadro' ? { ...s, olcu_cizimi: olcuKur('Katalog', 'başka sayfa metni') } : s))).join()).toContain('kaynak.sayfa beklenen metin değil')
      expect(kilit(canliKur((k, s) => (k === 'vortice-hri-dh' ? { ...s, olcu_cizimi: olcuKur(spec(k).belge![0], '35', { belge_en: 'Elle yazılmış' }) } : s))).join()).toContain('zaten')
      expect(kilit(canliKur((k, s) => (k === 'vortice-vario-i' ? { ...s, olcu_cizimi: olcuKur('X', spec(k).sayfa!.tr, { sayfa_en: 'Elle' }) } : s))).join()).toContain('sayfa_en zaten')
      expect(kilit(canliKur((k, s) => (k === 'vortice-vario-i' ? { ...s, olcu_cizimi: null } : s))).join()).toContain('nesne değil')
    })

    it('iç notlu eski sayfa yalnız sha tutarsa kabul edilir', () => {
      const s = spec('jet-serisi')
      const dogru = canliKur((k, x) => (k === s.kod ? { ...x, olcu_cizimi: olcuKur(s.belge![0], 'gerçek eski metin') } : x))
      // sahte metin sha'yı tutmaz → reddedilir (gerçek canlıda sha tutuyor; canlı kuru koşu bunu kanıtlar)
      expect(sha('gerçek eski metin')).not.toBe(s.sayfa!.onceSha)
      expect(kilit(dogru).join()).toContain('kaynak.sayfa beklenen metin değil')
    })
  })

  it('yazılacaklar yalnız hedeften farklı serilerdir (tamamlananlar yeniden yazılmaz)', () => {
    const canli = canliKur((k, s) => (k === 'vortice-hri-dh' ? { ...s, olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, spec(k)) } : s))
    const y = yazilacaklar(hedefSatirlar(canli), canli)
    expect(y).toHaveLength(21)
    expect(y.some((x: Satir) => x.kod === 'vortice-hri-dh')).toBe(false)
  })

  describe('geri alma kilidi', () => {
    const yedekKur = (): { is: string; kiraci: string; satirlar: Satir[] } => ({ is: 'ktl223', kiraci: KIRACI, satirlar: PK.map((p) => ({ kod: p.kod, olcu_cizimi: olcuKur(p.belge ? p.belge[0] : 'Vortice Industrial Ventilation (163043)', p.sayfa ? p.sayfa.tr : '35') })) })
    it('canlı paket uygulanmış ya da zaten geri alınmışsa temiz', () => {
      const y = yedekKur()
      const yazili = y.satirlar.map((s, i) => ({ id: `i${i}`, kod: s.kod, durum: 'yayinda', olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, spec(String(s.kod))) }))
      expect(geriAlmaKilidi(yazili, y)).toEqual([])
      const geri = y.satirlar.map((s, i) => ({ id: `i${i}`, kod: s.kod, durum: 'yayinda', olcu_cizimi: s.olcu_cizimi }))
      expect(geriAlmaKilidi(geri, y)).toEqual([])
    })
    it('paketten sonra başka biri olcu_cizimi’ni değiştirdiyse hiçbiri yazılmaz', () => {
      const y = yedekKur()
      const yazili = y.satirlar.map((s, i) => ({ id: `i${i}`, kod: s.kod, durum: 'yayinda', olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, spec(String(s.kod))) }))
      ;(yazili[3]!.olcu_cizimi as { birim: string }).birim = 'cm'
      expect(geriAlmaKilidi(yazili, y).join()).toContain('paketten sonra başka biri')
    })
  })

  describe('yedek kapsamı', () => {
    const yedekKur = (): { is: string; kiraci: string; satirlar: Satir[] } => ({ is: 'ktl223', kiraci: KIRACI, satirlar: PK.map((p) => ({ kod: p.kod, olcu_cizimi: olcuKur(p.belge ? p.belge[0] : 'Vortice Industrial Ventilation (163043)', p.sayfa ? p.sayfa.tr : '35') })) })
    it('önceki hâli taşıyan tam 22 serilik yedek geçer', () => expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([]))
    it('başka iş, kiracı, eksik seri, fazla kolon ve belge_en/sayfa_en taşıyan yedek reddedilir', () => {
      expect(yedekDenetle({ ...yedekKur(), is: 'ktl222' }, KIRACI).join()).toContain('bu iş')
      expect(yedekDenetle(yedekKur(), 'baska').join()).toContain('kiracı')
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toContain('aynı değil')
      const fazla = yedekKur(); fazla.satirlar[0] = { ...fazla.satirlar[0], durum: 'arsiv' }
      expect(yedekDenetle(fazla, KIRACI).join()).toContain('dışında kolon')
      const yazili = yedekKur(); yazili.satirlar[2] = { kod: PK[2]!.kod, olcu_cizimi: olcuKur(PK[2]!.belge![0], '35', { belge_en: PK[2]!.belge![1] }) }
      expect(yedekDenetle(yazili, KIRACI).join()).toContain('önceki hâl olmalı')
      const sayfaYazili = yedekKur(); sayfaYazili.satirlar[3] = { kod: 'jet-serisi', olcu_cizimi: olcuKur(spec('jet-serisi').belge![0], 'başka sayfa') }
      expect(yedekDenetle(sayfaYazili, KIRACI).join()).toContain('önceki metin değil')
    })
  })

  describe('yazım onayı', () => {
    it('kuru koşu onay istemez; --yaz özet ve kaynak dizini ister', () => {
      expect(() => yazimOnayi({ yaz: false })).not.toThrow()
      expect(() => yazimOnayi({ yaz: true })).toThrow(/YAZIM ONAYI YOK/)
      expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'yanlis' })).toThrow(/eşleşmiyor/)
      expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet() })).toThrow(/kaynak-dizin/)
    })
    it('onay kanalı olmadan (ortam boş) onaylı özetle bile yazılamaz', () => {
      expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet(), 'kaynak-dizin': 'x' }, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    })
  })

  it('argümanlar bilinmeyen bayrağı ve değersiz bayrağı reddeder', () => {
    expect(argumanlar(['--kiraci', 'k', '--cikti', 'c', '--yaz'])).toMatchObject({ kiraci: 'k', cikti: 'c', yaz: true })
    expect(() => argumanlar(['--geri-al=x'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci', '--yaz'])).toThrow(/değer ister/)
  })

  describe('son denetim', () => {
    const once = canliKur()
    const hedef = new Map<string, unknown>((hedefSatirlar(once) as Satir[]).map((x) => [x.kod as string, x.olcu_cizimi]))
    const sonraKur = () => once.map((s) => (hedef.has(s.kod as string) ? { ...s, olcu_cizimi: hedef.get(s.kod as string) } : s))
    it('yalnız paketin eklediği alanlar değişmişse temiz', () => expect(sonDenetim(once, sonraKur(), hedef)).toEqual([]))
    it('paket dışı satır, başka kolon ya da satır sayısı değişirse uyarır', () => {
      const s1 = sonraKur(); s1[22] = { ...s1[22], durum: 'arsiv' }
      expect(sonDenetim(once, s1, hedef).join()).toContain('beklenmeyen değişiklik')
      const s2 = sonraKur(); s2[0] = { ...s2[0], ad: 'z' }
      expect(sonDenetim(once, s2, hedef).join()).toContain('beklenmeyen değişiklik (ad)')
      expect(sonDenetim(once, sonraKur().slice(1), hedef).join()).toContain('satır sayısı')
      const s3 = sonraKur(); s3[1] = { ...s3[1], olcu_cizimi: olcuKur('başka') }
      expect(sonDenetim(once, s3, hedef).join()).toContain('beklenen değerde değil')
    })
  })

  describe('prototip denetimi (yerel kopya varsa)', () => {
    const var_ = existsSync(join(PROTOTIP, 'olcu-cizimi-dizin.json'))
    it.skipIf(!var_)('prototip dosyası özetle sabit; EN belge/sayfa metinleri prototiple ya da onaylı kalıp/çeviriyle uyumlu', () => expect(kaynakDenetle(PROTOTIP)).toEqual([]))
    it('özeti uyuşmayan dosyayı reddeder', () => {
      expect(() => kaynakDenetle('x', () => Buffer.from('{}'))).toThrow(/özet uyuşmuyor/)
    })
  })
})
