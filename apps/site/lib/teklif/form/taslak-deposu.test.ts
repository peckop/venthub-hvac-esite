import { describe, expect, it } from 'vitest'

import { BOS_FORM } from './form-durumu'
import { TASLAK_ANAHTARI, TASLAK_OMRU_MS, formBosMu, taslagiCoz, taslakOku, taslakSil, taslakYaz, type TaslakDepolama } from './taslak-deposu'

function sahteDepolama(baslangic: Record<string, string> = {}) {
  const veri = new Map(Object.entries(baslangic))
  const depolama: TaslakDepolama = {
    getItem: (a) => veri.get(a) ?? null,
    setItem: (a, d) => void veri.set(a, d),
    removeItem: (a) => void veri.delete(a),
  }
  return { depolama, veri }
}

const SIMDI = 1_800_000_000_000

describe('taslak deposu (TK-33)', () => {
  it('yazılan taslak geri okunur; KVKK ve dosya alanı tipte yoktur', () => {
    const { depolama, veri } = sahteDepolama()
    taslakYaz({ ...BOS_FORM, ad: 'Ayşe', sektor: ['otel'], kanal: ['eposta'] }, SIMDI, depolama)
    expect(veri.has(TASLAK_ANAHTARI)).toBe(true)
    expect(taslakOku(SIMDI + 1000, depolama)).toMatchObject({ ad: 'Ayşe', sektor: ['otel'], kanal: ['eposta'] })
    expect(veri.get(TASLAK_ANAHTARI)).not.toMatch(/kvkk|dosya/i)
  })
  it('boş form taslak tutmaz, varsa siler', () => {
    const { depolama, veri } = sahteDepolama()
    taslakYaz({ ...BOS_FORM, ad: 'Ayşe' }, SIMDI, depolama)
    taslakYaz(BOS_FORM, SIMDI, depolama)
    expect(veri.size).toBe(0)
    expect(formBosMu(BOS_FORM)).toBe(true)
  })
  it('30 günden eski taslak silinir ve yok sayılır', () => {
    const { depolama, veri } = sahteDepolama()
    taslakYaz({ ...BOS_FORM, ad: 'Ayşe' }, SIMDI, depolama)
    expect(taslakOku(SIMDI + TASLAK_OMRU_MS + 1, depolama)).toBeNull()
    expect(veri.size).toBe(0)
  })
  it('gelecek tarihli ya da bozuk kayıt silinir; sayfa açılışı bozulmaz', () => {
    const gelecek = sahteDepolama({ [TASLAK_ANAHTARI]: JSON.stringify({ t: SIMDI + 5000, v: { ad: 'x' } }) })
    expect(taslakOku(SIMDI, gelecek.depolama)).toBeNull()
    expect(gelecek.veri.size).toBe(0)
    const bozuk = sahteDepolama({ [TASLAK_ANAHTARI]: '{bozuk' })
    expect(taslakOku(SIMDI, bozuk.depolama)).toBeNull()
  })
  it('depolama yok ya da hata veriyorsa sessiz çalışır', () => {
    expect(taslakOku(SIMDI, null)).toBeNull()
    expect(() => taslakYaz({ ...BOS_FORM, ad: 'A' }, SIMDI, null)).not.toThrow()
    const hatali: TaslakDepolama = {
      getItem: () => {
        throw new Error('kapali')
      },
      setItem: () => {
        throw new Error('dolu')
      },
      removeItem: () => {
        throw new Error('kapali')
      },
    }
    expect(taslakOku(SIMDI, hatali)).toBeNull()
    expect(() => taslakYaz({ ...BOS_FORM, ad: 'A' }, SIMDI, hatali)).not.toThrow()
    expect(() => taslakSil(hatali)).not.toThrow()
  })
  it('taslagiCoz: geçersiz seçenek ve tanınmayan alan atılır', () => {
    const form = taslagiCoz({ yol: 'x', prj: 'var', rol: 'hacker', kanal: ['eposta', 'sms'], sektor: ['otel', 3], bilinmeyen: 1, satirNotlari: { A: 'not', B: 5, C: '' } })
    expect(form).toMatchObject({ yol: null, prj: 'var', rol: null, kanal: ['eposta'], sektor: ['otel'], satirNotlari: { A: 'not' } })
    // elle bozulmuş şehir ve sektör zorunlu alan denetimini geçemez
    expect(taslagiCoz({ sehir: 'Atlantis', sektor: ['yok-boyle', 'otel'] })).toMatchObject({ sehir: null, sektor: ['otel'] })
    expect(taslagiCoz({ sehir: 'Ankara' })).toMatchObject({ sehir: 'Ankara' })
    expect(form).not.toHaveProperty('bilinmeyen')
    expect(taslagiCoz('metin')).toBeNull()
    expect(taslagiCoz([1])).toBeNull()
  })
  it('taslakSil kaydı kaldırır', () => {
    const { depolama, veri } = sahteDepolama({ [TASLAK_ANAHTARI]: '{}' })
    taslakSil(depolama)
    expect(veri.size).toBe(0)
  })
})
