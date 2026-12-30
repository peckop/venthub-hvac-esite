import { describe, expect, it, vi } from 'vitest'

import type { DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'

import { csvIndir, type CsvEylemi } from './csv-indir'
import type { EkranSuzgeci, EkranSuzgeciYuvasi, YuvaAni } from './ekran-suzgeci'

const indir = vi.hoisted(() => vi.fn())
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir }))

const M = (a: string): string => a
const SUZGEC: EkranSuzgeci = { hizli: '', tarih: '', site: false, durum: 'gonderildi', q: '' }
const KIMLIK = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const yuva = (tasinamayan: boolean): EkranSuzgeciYuvasi => {
  const an: YuvaAni = { suzgec: SUZGEC, tasinamayan }
  const kapat = (): void => undefined
  return { yazGorunum: kapat, yazListe: kapat, yazEkranSuzgeci: kapat, oku: () => an, abone: () => kapat }
}

const SONUC = (satir: number): DisaAktarSonucu => ({ ok: true, dosyaAdi: 'teklifler.csv', icerik: 'x', satir, kesildi: false })

function eylemKur(satir: number): { eylem: CsvEylemi; cagrilar: Parameters<CsvEylemi>[] } {
  const cagrilar: Parameters<CsvEylemi>[] = []
  const eylem: CsvEylemi = async (...a) => {
    cagrilar.push(a)
    return SONUC(satir)
  }
  return { eylem, cagrilar }
}

describe('csvIndir: toplu seçili dışa aktarma ekran süzgecinden bağımsızdır (STS-167)', () => {
  it('taşınamayan süzgeç + seçili → dosya iner, sunucuya süzgeç GİTMEZ', async () => {
    indir.mockClear()
    const { eylem, cagrilar } = eylemKur(2)
    const secili = [KIMLIK(1), KIMLIK(2)]
    const ileti = await csvIndir({ eylem, dil: 'tr', yuva: yuva(true), M, secili })
    expect(cagrilar).toEqual([['tr', undefined, secili]])
    expect(indir).toHaveBeenCalledTimes(1)
    expect(ileti).toBe('tkl.csv-indi')
  })

  it('aynı taşınamayan süzgeçle başlıktaki düğme (seçili yok) KAPALI kalır: çağrı yok, dosya yok', async () => {
    indir.mockClear()
    const { eylem, cagrilar } = eylemKur(2)
    const ileti = await csvIndir({ eylem, dil: 'tr', yuva: yuva(true), M })
    expect(ileti).toBe('tkl.csv-suzgec-tasinamaz')
    expect(cagrilar).toEqual([])
    expect(indir).not.toHaveBeenCalled()
  })

  it('başlıktaki düğme taşınabilir süzgeçle süzgeci gönderir (değişmedi)', async () => {
    indir.mockClear()
    const { eylem, cagrilar } = eylemKur(1)
    await csvIndir({ eylem, dil: 'tr', yuva: yuva(false), M })
    expect(cagrilar).toEqual([['tr', SUZGEC]])
    expect(indir).toHaveBeenCalledTimes(1)
  })

  it('seçilenden az kayıt girdiyse (okunamayan ya da başka firmaya ait kimlik) "N seçiliden M" iletisi eklenir', async () => {
    indir.mockClear()
    const { eylem } = eylemKur(1)
    const ileti = await csvIndir({ eylem, dil: 'tr', yuva: yuva(true), M, secili: [KIMLIK(1), KIMLIK(2)] })
    expect(ileti).toContain('tkl.csv-secim-eksik')
  })
})
