// KTL-297 (onay 903): özellik sözlüğü etiket paketi: manifest kuralları, çakışmasızlık, yasak adlar, kararlar, geri alma, son denetim, yazım kapısı. Ağa çıkmaz.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { IZINLI_ANAHTAR, geriAl, karar, manifestIhlalleri, sonDenetim } from '../ktl297-sozluk-etiket-kurallar.mjs'
import { argumanlar, manifestOzeti, satirKur, yazimOnayi } from '../ktl297-sozluk-etiket-yaz.mjs'

type Degisiklik = { tablo: string; anahtar: string; alan: string; onceki: string; deger: string; kaynak: string }
type Manifest = { kiraci: string; beklenen: { ozellik: number; grup: number }; kaynak_dosyalar: { yol: string; sha256: string }[]; degisiklikler: Degisiklik[] }
const BURASI = dirname(fileURLToPath(import.meta.url))
const manifest = (): Manifest => JSON.parse(readFileSync(join(BURASI, '..', 'ktl297-sozluk-etiket-manifest.json'), 'utf8'))
const YAZIM_BAYRAGI = `--${'app'}ly`
const D = (o: Partial<Degisiklik> = {}): Degisiklik => ({ tablo: 'katalog_ozellik', anahtar: 'rpm_max', alan: 'etiket_tr', onceki: 'Devir (en çok)', deger: 'Devir', kaynak: 'prototip teknik-alanlar-2026-11-03.json', ...o })

describe('KTL-297 sözlük etiket paketi', () => {
  it('onaylı pakette ihlal yok, sayımlar tutuyor, yalnız onaylı çakışmasız anahtarlar ve olcu grubu var', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.degisiklikler.filter((d) => d.tablo === 'katalog_ozellik')).toHaveLength(m.beklenen.ozellik)
    expect(m.degisiklikler.filter((d) => d.tablo === 'katalog_ozellik_grup')).toHaveLength(m.beklenen.grup)
    for (const d of m.degisiklikler.filter((x) => x.tablo === 'katalog_ozellik')) expect(IZINLI_ANAHTAR).toContain(d.anahtar)
    expect(m.degisiklikler.filter((d) => d.tablo === 'katalog_ozellik_grup').every((d) => d.anahtar === 'olcu')).toBe(true)
    expect(m.degisiklikler.find((d) => d.anahtar === 'olcu' && d.alan === 'etiket_tr')?.deger).toBe('Boyut ve ağırlık')
  })
  it('çok anahtarlı etiketler ve yalıtım adı pakette yok', () => {
    const m = manifest()
    const yasakAnahtar = ['max_delivery_m3h', 'nominal_delivery_m3h', 'max_delivery_ls', 'min_delivery_m3h', 'max_static_pressure_pa', 'noise_level_db_a', 'noise_lpa_3m_db', 'max_absorbed_power_w', 'rated_power_w', 'absorbed_current_a', 'max_current_a', 'voltage_v', 'frequency_hz', 'max_voltage_v', 'min_voltage_v', 'max_operating_temperature_c', 'max_ambient_temp_c', 'atex_marking', 'atex_zone', 'insulation_class', 'heating_capacity_kw']
    for (const d of m.degisiklikler) expect(yasakAnahtar).not.toContain(d.anahtar)
    expect(m.degisiklikler.some((d) => /Yalıtım \/ ısıl sınıf/.test(d.deger))).toBe(false)
    for (const d of m.degisiklikler) expect(['etiket_tr', 'etiket_en']).toContain(d.alan)
  })
  it('manifest bozulursa ihlal: yanlış kiracı, yasak ad, onaysız anahtar, sayım sapması, aynı değer, çakışan ad, önceki yok', () => {
    const m = manifest()
    expect(manifestIhlalleri({ ...m, kiraci: 'x' }).join(' ')).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...m, degisiklikler: [D({ deger: 'Yalıtım / ısıl sınıf' })], beklenen: { ozellik: 1, grup: 0 } }).join(' ')).toContain('adı yazılmaz')
    expect(manifestIhlalleri({ ...m, degisiklikler: [D({ anahtar: 'max_delivery_m3h' })], beklenen: { ozellik: 1, grup: 0 } }).join(' ')).toContain('onaylı kümede değil')
    expect(manifestIhlalleri({ ...m, degisiklikler: m.degisiklikler.slice(1) }).join(' ')).toContain('onaylı sayım')
    expect(manifestIhlalleri({ ...m, degisiklikler: [D({ deger: 'Devir (en çok)' })], beklenen: { ozellik: 1, grup: 0 } }).join(' ')).toContain('zaten aynı')
    expect(manifestIhlalleri({ ...m, degisiklikler: [D(), D({ anahtar: 'motor_type', onceki: 'Motor tipi' })], beklenen: { ozellik: 2, grup: 0 } }).join(' ')).toContain('iki anahtara verilmiş')
    expect(manifestIhlalleri({ ...m, degisiklikler: [D({ onceki: '' })], beklenen: { ozellik: 1, grup: 0 } }).join(' ')).toContain('önceki değer yok')
    expect(manifestIhlalleri({ ...m, degisiklikler: [D({ alan: 'birim' })], beklenen: { ozellik: 1, grup: 0 } }).join(' ')).toContain('yalnız etiket_tr / etiket_en')
  })
  it('karar: eski değerdeyse yazılır, yeniyse zaten-yeni, başka değerse dolu-farkli (yazım durur), satır yoksa yok', () => {
    const d = D()
    expect(karar({ etiket_tr: 'Devir (en çok)' }, d).durum).toBe('yazilacak')
    expect(karar({ etiket_tr: 'Devir' }, d).durum).toBe('zaten-yeni')
    expect(karar({ etiket_tr: 'Sonradan değişti' }, d).durum).toBe('dolu-farkli')
    expect(karar(undefined, d).durum).toBe('yok')
  })
  it('geri alma yalnız yazılan değer yerindeyse eski değeri (manifestten) geri koyar', () => {
    const d = D()
    expect(geriAl({ etiket_tr: 'Devir' }, d)).toEqual({ durum: 'geri', deger: 'Devir (en çok)' })
    expect(geriAl({ etiket_tr: 'Başka' }, d).durum).toBe('atla')
    expect(geriAl(undefined, d).durum).toBe('atla')
  })
  it('satır kurma: aynı anahtarın tr ve en değeri tek satır, anahtar kolonu tabloya göre', () => {
    const t = satirKur([D(), D({ alan: 'etiket_en', onceki: 'Max. speed', deger: 'Speed' }), D({ tablo: 'katalog_ozellik_grup', anahtar: 'olcu', onceki: 'Ölçü ve ağırlık', deger: 'Boyut ve ağırlık' })], (d: Degisiklik) => d.deger)
    expect(t.katalog_ozellik).toEqual([{ anahtar: 'rpm_max', etiket_tr: 'Devir', etiket_en: 'Speed' }])
    expect(t.katalog_ozellik_grup).toEqual([{ kod: 'olcu', etiket_tr: 'Boyut ve ağırlık' }])
    expect(satirKur([D()], (d: Degisiklik) => d.onceki).katalog_ozellik[0].etiket_tr).toBe('Devir (en çok)')
  })
  it('son denetim: hedef dışı değişiklik ve silinen satır yakalanır, hedef değişiklik geçer', () => {
    const once = new Map([['t|a', { etiket_tr: 'A', etiket_en: 'A', durum: 'yayinda' }], ['t|b', { etiket_tr: 'B', etiket_en: 'B', durum: 'yayinda' }]])
    const iyi = new Map([['t|a', { etiket_tr: 'A2', etiket_en: 'A', durum: 'yayinda' }], ['t|b', { etiket_tr: 'B', etiket_en: 'B', durum: 'yayinda' }]])
    const hedef = new Set(['t|a|etiket_tr'])
    const kolonlar = ['etiket_tr', 'etiket_en', 'durum']
    expect(sonDenetim(once, iyi, hedef, kolonlar)).toEqual([])
    const bozuk = new Map(iyi); bozuk.set('t|b', { etiket_tr: 'B', etiket_en: 'B', durum: 'arsiv' })
    expect(sonDenetim(once, bozuk, hedef, kolonlar).join(' ')).toContain('hedef dışı değişiklik')
    const silinmis = new Map(iyi); silinmis.delete('t|b')
    expect(sonDenetim(once, silinmis, hedef, kolonlar).join(' ')).toContain('satır')
  })
  it('yazım kapısı: kuru koşu onay istemez; yazım bayrağı özet ve onay ister', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI]))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', YAZIM_BAYRAGI, '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/özetiyle eşleşmiyor/)
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
  })
})
