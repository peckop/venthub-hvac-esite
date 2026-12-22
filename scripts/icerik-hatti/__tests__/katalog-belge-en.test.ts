import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DUZELTME, PAKET, argumanlar, hedefNesne, hedefSatirlar, kaynakDenetle, kilit, ozet, sonDenetim, trliMi, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-belge-en.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const PROTOTIP = 'C:/tmp/ops653/site/vitrin/assets/icerik'

type Satir = Record<string, unknown>
const olcuKur = (belge: string, ek: Satir = {}): Satir => ({ birim: 'mm', harf: ['A', 'B'], cizim: [{ gorsel: 'x.png', kaynakSayfa: 3, modeller: [] }], olcu: { SKU1: { A: 10 } }, kaynak: { belge, sayfa: '35', ...ek } })
const canliKur = (degis: (kod: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...PAKET.map(([kod, tr], i) => degis(kod, { id: `id${i}`, kod, durum: 'yayinda', ad: 'x', olcu_cizimi: olcuKur(tr) })),
  { id: 'baska', kod: 'baska-seri', durum: 'yayinda', ad: 'y', olcu_cizimi: olcuKur('Vortice Industrial Ventilation (163043)') },
]

describe('katalog-belge-en (KTL-223, OPS-823)', () => {
  it('paket 20 seri; özet ve onay numarası başlıktaki ile aynı; hiçbir EN ad Türkçe sözcük taşımaz, hiçbir TR ad İngilizce olmaz', () => {
    expect(PAKET).toHaveLength(20)
    expect(new Set(PAKET.map(([k]) => k)).size).toBe(20)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-belge-en.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('823')
    expect(PAKET.every(([, tr, en]) => trliMi(tr) && !trliMi(en))).toBe(true)
    expect(DUZELTME).toEqual(['vortice-lineo-es'])
  })

  it('hedef nesne yalnız kaynak.belge_en ekler (belge ve sayfa aynı, öteki alanlar aynı, belge_en belgeden hemen sonra)', () => {
    const o = olcuKur('Katalog', { ek: 'not' })
    const h = hedefNesne(o, 'Catalogue') as { kaynak: Record<string, unknown> } & Satir
    expect(h.kaynak).toEqual({ belge: 'Katalog', belge_en: 'Catalogue', sayfa: '35', ek: 'not' })
    expect(Object.keys(h.kaynak)).toEqual(['belge', 'belge_en', 'sayfa', 'ek'])
    expect({ ...h, kaynak: null }).toEqual({ ...o, kaynak: null })
    // girdi değişmedi
    expect((o.kaynak as Record<string, unknown>).belge_en).toBeUndefined()
  })

  it('hedef satırlar yalnız kod ve olcu_cizimi taşır', () => {
    const satirlar = hedefSatirlar(canliKur())
    expect(satirlar).toHaveLength(20)
    expect(satirlar.every((s) => Object.keys(s).sort().join() === 'kod,olcu_cizimi')).toBe(true)
    expect((satirlar[0]!.olcu_cizimi as { kaynak: { belge_en: string } }).kaynak.belge_en).toBe(PAKET[0]![2])
  })

  describe('önceki değer kilidi', () => {
    it('temiz canlıda, kısmen yazılmış canlıda ve tamamlanmış canlıda (idempotent) temiz', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === PAKET[3]![0] ? { ...s, olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, PAKET[3]![2]) } : s)))).toEqual([])
      expect(kilit(canliKur((k, s) => ({ ...s, olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, PAKET.find(([x]: string[]) => x === k)![2]) })))).toEqual([])
    })

    it('seri yok / yayında değil / belge değişmiş / başka belge_en varsa reddeder', () => {
      expect(kilit(canliKur().filter((s) => s.kod !== PAKET[0]![0])).join()).toContain('canlıda 0 satır')
      expect(kilit(canliKur((k, s) => (k === PAKET[1]![0] ? { ...s, durum: 'taslak' } : s))).join()).toContain('yayında olmalı')
      expect(kilit(canliKur((k, s) => (k === PAKET[2]![0] ? { ...s, olcu_cizimi: olcuKur('Başka belge') } : s))).join()).toContain('değer değişmiş')
      expect(kilit(canliKur((k, s) => (k === PAKET[4]![0] ? { ...s, olcu_cizimi: olcuKur(PAKET[4]![1], { belge_en: 'Elle yazılmış' }) } : s))).join()).toContain('zaten')
      expect(kilit(canliKur((k, s) => (k === PAKET[5]![0] ? { ...s, olcu_cizimi: null } : s))).join()).toContain('nesne değil')
    })
  })

  it('yazılacaklar yalnız hedeften farklı serilerdir (tamamlananlar yeniden yazılmaz)', () => {
    const canli = canliKur((k, s) => (k === PAKET[0]![0] ? { ...s, olcu_cizimi: hedefNesne(s.olcu_cizimi as Satir, PAKET[0]![2]) } : s))
    const y = yazilacaklar(hedefSatirlar(canli), canli)
    expect(y).toHaveLength(19)
    expect(y.some((x) => x.kod === PAKET[0]![0])).toBe(false)
  })

  describe('yedek kapsamı', () => {
    const yedekKur = (): { is: string; kiraci: string; satirlar: Satir[] } => ({ is: 'ktl223', kiraci: KIRACI, satirlar: PAKET.map(([kod, tr]) => ({ kod, olcu_cizimi: olcuKur(tr) })) })
    it('önceki hâli taşıyan tam 20 serilik yedek geçer', () => expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([]))
    it('başka iş, kiracı, eksik seri, fazla kolon ve belge_en taşıyan yedek reddedilir', () => {
      expect(yedekDenetle({ ...yedekKur(), is: 'ktl222' }, KIRACI).join()).toContain('bu iş')
      expect(yedekDenetle(yedekKur(), 'baska').join()).toContain('kiracı')
      expect(yedekDenetle({ ...yedekKur(), satirlar: yedekKur().satirlar.slice(1) }, KIRACI).join()).toContain('aynı değil')
      const fazla = yedekKur(); fazla.satirlar[0] = { ...fazla.satirlar[0], durum: 'arsiv' }
      expect(yedekDenetle(fazla, KIRACI).join()).toContain('dışında kolon')
      const yazili = yedekKur(); yazili.satirlar[2] = { kod: PAKET[2]![0], olcu_cizimi: olcuKur(PAKET[2]![1], { belge_en: PAKET[2]![2] }) }
      expect(yedekDenetle(yazili, KIRACI).join()).toContain('önceki hâl olmalı')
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
    const hedef = new Map(hedefSatirlar(once).map((x) => [x.kod as string, x.olcu_cizimi]))
    const sonraKur = () => once.map((s) => (hedef.has(s.kod as string) ? { ...s, olcu_cizimi: hedef.get(s.kod as string) } : s))
    it('yalnız belge_en eklenmişse temiz', () => expect(sonDenetim(once, sonraKur(), hedef)).toEqual([]))
    it('paket dışı satır, başka kolon ya da satır sayısı değişirse uyarır', () => {
      const s1 = sonraKur(); s1[20] = { ...s1[20], durum: 'arsiv' }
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
    it.skipIf(!var_)('prototip dosyası özetle sabit; 20 EN ad prototiple ya da onaylı kalıpla uyumlu', () => expect(kaynakDenetle(PROTOTIP)).toEqual([]))
    it('özeti uyuşmayan dosyayı reddeder', () => {
      expect(() => kaynakDenetle('x', () => Buffer.from('{}'))).toThrow(/özet uyuşmuyor/)
    })
  })
})
