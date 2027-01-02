// KTL-270 (OPS-887): prototip teknik değerleri paketi (28 anahtar, 1475 değer, 665 model, yalnız boş hücreye): manifest kuralları, sözlük satırı, özet bağı, onay kapısı, karar.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, sozlukRaporDenetle, yazimOnayi } from '../ktl270-prototip-teknik-yaz.mjs'
import { ALANLAR, BEKLENEN_MODEL, BEKLENEN_SAYIM, manifestIhlalleri, sozlukIhlalleri, teknikGeriAl, teknikKarari } from '../ktl270-prototip-teknik-kurallar.mjs'

const YOL = join(__dirname, '..', 'ktl270-prototip-teknik-manifest.json')
const manifest = () => JSON.parse(readFileSync(YOL, 'utf8'))
type Satir = { sku: string; alan: string; deger: number | string; kaynak: string; alinti: string }

describe('manifest', () => {
  it('onaylı pakette ihlal yok: 1475 değer, 665 model, anahtar başına onaylı sayım', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.model_teknik).toHaveLength(1475)
    expect(new Set(m.model_teknik.map((t: Satir) => t.sku)).size).toBe(BEKLENEN_MODEL)
    for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) expect(m.model_teknik.filter((t: Satir) => t.alan === alan)).toHaveLength(n)
    expect(Object.keys(BEKLENEN_SAYIM).sort()).toEqual(Object.keys(ALANLAR).sort())
  })
  it('her satır prototip kaynağını ve ham değeri taşır, PDF okunmadığını söyler', () => {
    for (const t of manifest().model_teknik as Satir[]) {
      expect(t.kaynak).toMatch(/teknik-degerler-2026-11-03\.json/)
      expect(t.kaynak).toMatch(/PDF'i okunmadı/)
      expect(t.alinti).toMatch(/\[|olcu:/)
    }
  })
  it('dönüşüm kuralları manifestte yazılı (her alan ailesi için bir kural)', () => {
    const k = manifest().donusum_kurallari
    for (const a of ['faz', 'yalitim', 'besleme', 'sicaklik', 'debi', 'olcu', 'sesLw', 'akim']) expect(typeof k[a]).toBe('string')
  })
  it('kopmuş gerilim ifadesi paket dışı: voltage_v değeri yok; "3 V" ve "200 V" reddedilir (alt sınır 12 V)', () => {
    const m = manifest()
    expect(m.model_teknik.some((t: Satir) => t.alan === 'voltage_v')).toBe(false)
    for (const sku of ['DAN-80102', 'DAN-80105', 'DAN-80101', 'AVE-80141']) expect(m.model_teknik.some((t: Satir) => t.sku === sku && t.alan === 'voltage_v')).toBe(false)
    const uc = manifest(); uc.model_teknik.push({ sku: 'DAN-80102', alan: 'voltage_v', deger: 3, kaynak: 'prototip dosyası, PDF okunmadı', alinti: 'gerilim: [3,"V"]' })
    expect(manifestIhlalleri(uc).join(' ')).toMatch(/DAN-80102\.voltage_v: 3 izinli aralık \[12, 1000\] dışında/)
    expect(ALANLAR.voltage_v.min).toBe(12)
  })
  it('hariç tutulanlar paket dışı: VRT-41228..41231 ve duman tahliye sıcaklığı satırı yok', () => {
    const m = manifest().model_teknik as Satir[]
    expect(m.some((t) => /^VRT-4122[89]$|^VRT-4123[01]$/.test(t.sku))).toBe(false)
    const duman = ['VRT-45612', 'VRT-45641']
    expect(m.some((t) => duman.includes(t.sku) && t.alan === 'max_operating_temperature_c')).toBe(false)
  })
  it('sabotaj: aralık dışı SEC, metin motor ömrü, bozuk montaj biçimi, bozuk faz/IP, yabancı anahtar, kiracı, kaynaksız, çift ve eksik satır reddedilir', () => {
    const sec = manifest(); sec.model_teknik.find((t: Satir) => t.alan === 'sec_kwh_m2_yil').deger = 12
    expect(manifestIhlalleri(sec).join(' ')).toMatch(/izinli aralık/)
    const omur = manifest(); omur.model_teknik.find((t: Satir) => t.alan === 'motor_life_h').deger = '30000'
    expect(manifestIhlalleri(omur).join(' ')).toMatch(/sayı olmalı/)
    const montaj = manifest(); montaj.model_teknik.find((t: Satir) => t.alan === 'mounting_height_text').deger = '2,3 m'
    expect(manifestIhlalleri(montaj).join(' ')).toMatch(/metin biçimi/)
    const faz = manifest(); faz.model_teknik.find((t: Satir) => t.alan === 'phase').deger = '1~'
    expect(manifestIhlalleri(faz).join(' ')).toMatch(/metin biçimi/)
    const ip = manifest(); ip.model_teknik.find((t: Satir) => t.alan === 'ip_rating').deger = 'IP 44'
    expect(manifestIhlalleri(ip).join(' ')).toMatch(/metin biçimi/)
    const yabanci = manifest(); yabanci.model_teknik[0].alan = 'fire_rating'
    expect(manifestIhlalleri(yabanci).join(' ')).toMatch(/yazılabilen anahtar değil/)
    const k = manifest(); k.kiraci = 'x'
    expect(manifestIhlalleri(k).join(' ')).toMatch(/kiracı/)
    const s = manifest(); s.model_teknik[1].kaynak = ''
    expect(manifestIhlalleri(s).join(' ')).toMatch(/kaynak/)
    const c = manifest(); c.model_teknik.push({ ...c.model_teknik[0] })
    expect(manifestIhlalleri(c).join(' ')).toMatch(/iki kez/)
    const e = manifest(); e.model_teknik.pop()
    expect(manifestIhlalleri(e).join(' ')).toMatch(/onaylı sayım/)
  })
})

describe('sözlük satırı (noise_lwa_db)', () => {
  it('manifestteki satır beklenen etiket, birim ve grupla; tek satır', () => {
    const m = manifest()
    expect(sozlukIhlalleri(m)).toEqual([])
    expect(m.ozellik_sozluk).toHaveLength(1)
    expect(m.ozellik_sozluk[0]).toMatchObject({ anahtar: 'noise_lwa_db', etiket_tr: 'Ses gücü LwA', birim: 'dB(A)', grup: 'performans' })
  })
  it('sabotaj: satır yok, ikinci satır, yanlış birim, eksik alan reddedilir', () => {
    const yok = manifest(); delete yok.ozellik_sozluk
    expect(sozlukIhlalleri(yok).join(' ')).toMatch(/tek satır/)
    const iki = manifest(); iki.ozellik_sozluk.push({ ...iki.ozellik_sozluk[0] })
    expect(sozlukIhlalleri(iki).join(' ')).toMatch(/tek satır/)
    const birim = manifest(); birim.ozellik_sozluk[0].birim = 'dB'
    expect(sozlukIhlalleri(birim).join(' ')).toMatch(/birim/)
    const alan = manifest(); delete alan.ozellik_sozluk[0].bicim
    expect(sozlukIhlalleri(alan).join(' ')).toMatch(/alanları/)
    expect(manifestIhlalleri(birim).join(' ')).toMatch(/ozellik_sozluk\.birim/)
  })
  it('sözlük kuru koşu denetimi: yalnız ekleme geçer; güncelleme, silme, hata ve sayı farkı reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 1, ekle: 1, guncelle: 0, sil: 0, hata: 0 }, satirlar: [] }
    expect(sozlukRaporDenetle(iyi, 1)).toEqual([])
    expect(sozlukRaporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 0, guncelle: 1 } }, 1).join(' ')).toMatch(/ekle 0|güncelleniyor/)
    expect(sozlukRaporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 1).join(' ')).toMatch(/siliniyor/)
    expect(sozlukRaporDenetle({ ok: false, ozet: { toplam: 1, hata: 1 }, satirlar: [] }, 1).length).toBeGreaterThan(0)
    expect(sozlukRaporDenetle(iyi, 2).join(' ')).toMatch(/beklenen 2/)
  })
})

describe('yazma kararı', () => {
  const s = { sku: 'VRT-11201', alan: 'sec_kwh_m2_yil', deger: -6.6 }
  it('boş alana yazar, dolu farklıya dokunmaz (dur), aynıysa zaten', () => {
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ sec_kwh_m2_yil: -5 }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ sec_kwh_m2_yil: -6.6 }, s).durum).toBe('zaten-yeni')
  })
  it('öteki teknik alanlar korunur; geri alma yalnız yazılan değer yerindeyse alanı çıkarır', () => {
    const k = teknikKarari({ weight_kg: 0.6 }, s) as { yeniTeknik: Record<string, unknown> }
    expect(k.yeniTeknik).toEqual({ weight_kg: 0.6, sec_kwh_m2_yil: -6.6 })
    expect(teknikGeriAl(k.yeniTeknik, s)).toEqual({ durum: 'geri', yeniTeknik: { weight_kg: 0.6 } })
    expect(teknikGeriAl({ sec_kwh_m2_yil: -1 }, s).durum).toBe('atla')
  })
  it('metin değer (faz) boş hücreye yazılır, canlıdaki "3" yerine "1" gelmez', () => {
    const f = { sku: 'VRT-1', alan: 'phase', deger: '1' }
    expect(teknikKarari({}, f).durum).toBe('yazilacak')
    expect(teknikKarari({ phase: '3' }, f).durum).toBe('dolu-farkli')
  })
})

describe('onay kapısı', () => {
  it('bayraksız çalıştırmada onay istemez; yazım özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('yanlış özet reddedilir; özet sabit 64 hane', () => {
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('başlıktaki özet diskteki manifestle aynı; onay numarası 887; manifestte tek değer değişirse özet değişir', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl270-prototip-teknik-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/^\s*\*\s*OPS-ONAY-NO:\s*(\d+)\s*$/m.exec(baslik)?.[1]).toBe('887')
    const m = manifest(); m.model_teknik[0].deger = 0
    const bozuk = createHash('sha256').update(JSON.stringify(m, null, 1) + '\n').digest('hex')
    expect(bozuk).not.toBe(manifestOzeti())
  })
})
