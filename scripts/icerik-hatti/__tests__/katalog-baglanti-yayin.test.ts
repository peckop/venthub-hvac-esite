import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AILE, ALAN, KAYNAKLAR, PAKET, argumanlar, hedefSatirlar, karisikMi, kaynakDenetle, kilit, ozet, sonDenetim, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-baglanti-yayin.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const PROTOTIP = 'C:/tmp/ops653/site/vitrin/assets/veri'

type Satir = Record<string, unknown>
const canliKur = (bagDurum = 'taslak', kalemDurum = 'taslak'): { aile: Satir[]; alan: Satir[]; bolum: Satir[]; bag: Satir[]; kalem: Satir[] } => ({
  aile: [{ id: 'a1', kod: AILE, durum: 'yayinda' }, { id: 'a2', kod: 'baska-seri', durum: 'yayinda' }],
  alan: [{ id: 'l1', kod: ALAN, durum: 'yayinda' }],
  bolum: [{ id: 'b1', alan_id: 'l1', kod: 'kanal', durum: 'yayinda' }, { id: 'b2', alan_id: 'l1', kod: 'wc', durum: 'yayinda' }],
  bag: [{ id: 'g1', aile_id: 'a1', alan_id: 'l1', durum: bagDurum }, { id: 'g2', aile_id: 'a2', alan_id: 'l1', durum: 'yayinda' }],
  kalem: [{ id: 'k1', bolum_id: 'b1', aile_id: 'a1', haric: false, durum: kalemDurum }, { id: 'k2', bolum_id: 'b1', aile_id: 'a2', haric: false, durum: 'yayinda' }],
})

describe('katalog-baglanti-yayin (KTL-222, OPS-822)', () => {
  it('paket yalnız iki satırın taslak→yayinda durum geçişi; özet ve onay numarası başlıktaki ile aynı', () => {
    expect(PAKET).toHaveLength(2)
    expect(PAKET.every(([, aile, , once, hedef]) => aile === AILE && once === 'taslak' && hedef === 'yayinda')).toBe(true)
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-baglanti-yayin.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('822')
  })

  it('hedef satırlar yalnız iş anahtarı kimlikleri ve durum taşır', () => {
    expect(hedefSatirlar(canliKur())).toEqual([
      { tablo: 'katalog_aile_uygulama', satir: { aile_id: 'a1', alan_id: 'l1', durum: 'yayinda' } },
      { tablo: 'uygulama_bolum_kalemi', satir: { bolum_id: 'b1', aile_id: 'a1', durum: 'yayinda' } },
    ])
  })

  describe('önceki değer kilidi', () => {
    it('iki satır da taslakken ve yayındayken (idempotent) temiz', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur('yayinda', 'yayinda'))).toEqual([])
    })

    it('YARIM YAZIM (bağ yayinda, kalem taslak ya da tersi) kabul edilir: ileri yazım yalnız eksik satırı tamamlar', () => {
      const yarim = canliKur('yayinda', 'taslak')
      expect(kilit(yarim)).toEqual([])
      expect(kilit(canliKur('taslak', 'yayinda'))).toEqual([])
      expect(karisikMi(yarim)).toBe(true)
      expect(karisikMi(canliKur())).toBe(false)
      expect(karisikMi(canliKur('yayinda', 'yayinda'))).toBe(false)
      const mevcut = { katalog_aile_uygulama: { durum: 'yayinda' }, uygulama_bolum_kalemi: { durum: 'taslak' } }
      expect(yazilacaklar(hedefSatirlar(yarim), mevcut).map((x: { tablo: string }) => x.tablo)).toEqual(['uygulama_bolum_kalemi'])
      expect(yazilacaklar(hedefSatirlar(yarim), { ...mevcut, uygulama_bolum_kalemi: { durum: 'yayinda' } })).toEqual([])
    })

    it('YARIM GERİ ALMA da kabul edilir: yedekteki değere dönmemiş satır yazılır, dönmüş olan yazılmaz', () => {
      const yarim = canliKur('taslak', 'yayinda') // bağ geri alınmış, kalem kalmış
      expect(kilit(yarim)).toEqual([])
      const geri = hedefSatirlar(yarim, 'taslak')
      const mevcut = { katalog_aile_uygulama: { durum: 'taslak' }, uygulama_bolum_kalemi: { durum: 'yayinda' } }
      expect(yazilacaklar(geri, mevcut).map((x: { tablo: string }) => x.tablo)).toEqual(['uygulama_bolum_kalemi'])
    })

    it('karışık hâlde bile taslak/yayinda dışındaki değer reddedilir', () => {
      expect(kilit(canliKur('arsiv', 'yayinda')).join('\n')).toMatch(/bağ: durum arsiv/)
      expect(kilit(canliKur('yayinda', 'arsiv')).join('\n')).toMatch(/kalem: durum arsiv/)
    })

    it('durum başka bir değerse ya da kalem hariçse hiçbiri yazılmaz', () => {
      expect(kilit(canliKur('arsiv', 'arsiv')).join('\n')).toMatch(/bağ: durum arsiv/)
      const hariç = canliKur()
      hariç.kalem[0].haric = true
      expect(kilit(hariç).join('\n')).toMatch(/haric=true/)
    })

    it('seri, alan ya da bölüm yayında değilse ve satır eksik ya da çiftse durur', () => {
      const a = canliKur(); a.aile[0].durum = 'taslak'
      expect(kilit(a).join('\n')).toMatch(/seri durumu taslak/)
      const b = canliKur(); b.alan[0].durum = 'taslak'
      expect(kilit(b).join('\n')).toMatch(/alan durumu taslak/)
      const c = canliKur(); c.bolum[0].durum = 'taslak'
      expect(kilit(c).join('\n')).toMatch(/bölüm durumu taslak/)
      const d = canliKur(); d.bag.shift()
      expect(kilit(d).join('\n')).toMatch(/0 satır/)
      const e = canliKur(); e.kalem.push({ ...e.kalem[0], id: 'k9' })
      expect(kilit(e).join('\n')).toMatch(/2 satır/)
      const f = canliKur(); f.aile.shift()
      expect(kilit(f).join('\n')).toMatch(/canlıda yok/)
    })
  })

  it('yazım onayı: kuru koşu onay istemez; özet, kaynak dizini ve OPS onayı olmadan yazım reddedilir; geri almada kaynak dizini gerekmez', () => {
    expect(() => yazimOnayi({ yaz: false })).not.toThrow()
    expect(() => yazimOnayi({ yaz: true })).toThrow(/--beklenen-ozet/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'a'.repeat(64), 'kaynak-dizin': 'x' })).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet() })).toThrow(/--kaynak-dizin zorunlu/)
    // doğru özet + kaynak dizini: bu ortamda OPS onayı yok → reddedilir (sebep kaynak dizini değil)
    const bos = {} as NodeJS.ProcessEnv
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet(), 'kaynak-dizin': 'x' }, bos)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet(), 'geri-al': 'y.json' }, bos)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': ozet(), 'geri-al': 'y.json' }, bos)).not.toThrow(/--kaynak-dizin zorunlu/)
  })

  it('geri alma yedeği yalnız bu iki satırı taşır: eksik, fazla, yabancı tablo, yabancı kiracı ve yabancı durum reddedilir', () => {
    const temiz = { is: 'ktl222', kiraci: KIRACI, satirlar: [{ tablo: 'katalog_aile_uygulama', id: 'g1', durum: 'taslak' }, { tablo: 'uygulama_bolum_kalemi', id: 'k1', durum: 'taslak' }] }
    expect(yedekDenetle(temiz, KIRACI)).toEqual([])
    expect(yedekDenetle({ ...temiz, kiraci: 'x' }, KIRACI).join('\n')).toMatch(/bu iş ya da kiracı için değil/)
    expect(yedekDenetle({ ...temiz, is: 'sira' }, KIRACI).join('\n')).toMatch(/bu iş ya da kiracı için değil/)
    expect(yedekDenetle({ ...temiz, satirlar: temiz.satirlar.slice(0, 1) }, KIRACI).join('\n')).toMatch(/tam iki satır/)
    expect(yedekDenetle({ ...temiz, satirlar: [...temiz.satirlar, { tablo: 'katalog_kategori', id: 'z', durum: 'taslak' }] }, KIRACI).join('\n')).toMatch(/tam iki satır/)
    expect(yedekDenetle({ ...temiz, satirlar: temiz.satirlar.map((s) => ({ ...s, durum: 'arsiv' })) }, KIRACI).join('\n')).toMatch(/yedekteki durum arsiv/)
    expect(yedekDenetle({ ...temiz, satirlar: temiz.satirlar.map(({ id: _id, ...s }) => s) }, KIRACI).join('\n')).toMatch(/satır kimliği yok/)
  })

  it('son denetim: yalnız hedef satırın durumu (ve updated_at) değişebilir; başka satır, başka kolon ve satır sayısı aynı kalmalı', () => {
    const once: Satir[] = [{ id: 'g1', durum: 'taslak', updated_at: 't0', kaynak: 'k' }, { id: 'g2', durum: 'yayinda', updated_at: 't0', kaynak: 'k' }]
    const iyi: Satir[] = [{ id: 'g1', durum: 'yayinda', updated_at: 't1', kaynak: 'k' }, { id: 'g2', durum: 'yayinda', updated_at: 't0', kaynak: 'k' }]
    expect(sonDenetim(once, iyi, 'g1', 'yayinda')).toEqual([])
    expect(sonDenetim(once, [{ ...iyi[0], durum: 'taslak' }, iyi[1]], 'g1', 'yayinda').join('\n')).toMatch(/durum taslak, beklenen yayinda/)
    expect(sonDenetim(once, [{ ...iyi[0], kaynak: 'baska' }, iyi[1]], 'g1', 'yayinda').join('\n')).toMatch(/beklenmeyen değişiklik \(kaynak\)/)
    expect(sonDenetim(once, [iyi[0], { ...iyi[1], durum: 'arsiv' }], 'g1', 'yayinda').join('\n')).toMatch(/g2: beklenmeyen değişiklik \(durum\)/)
    expect(sonDenetim(once, [iyi[0]], 'g1', 'yayinda').join('\n')).toMatch(/satır sayısı 2 → 1/)
  })

  it('bilinmeyen bayrak ve değersiz bayrak durur; yazım bayrağı değersizdir', () => {
    expect(argumanlar(['--kiraci', KIRACI, '--yaz', '--beklenen-ozet', 'abc'])).toMatchObject({ kiraci: KIRACI, yaz: true, 'beklenen-ozet': 'abc' })
    expect(() => argumanlar(['--geri-al=x.json'])).toThrow(/bilinmeyen argüman/)
    expect(() => argumanlar(['--geri-al'])).toThrow(/değer ister/)
  })

  it('prototip dosya özeti tutmuyorsa paket kurulmaz', () => {
    const oku = () => Buffer.from('{}')
    expect(() => kaynakDenetle('x', oku)).toThrow(/özet uyuşmuyor/)
    expect(Object.keys(KAYNAKLAR)).toHaveLength(6)
  })

  it.skipIf(!existsSync(PROTOTIP))('gerçek prototip dosyalarında kural ca-we-d bağını ve kanal kalemini üretiyor', () => {
    expect(kaynakDenetle(PROTOTIP)).toEqual([])
  })
})
