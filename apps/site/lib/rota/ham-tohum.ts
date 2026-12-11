import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Dil } from '@/lib/dil'
import type { RotaTuru } from './tipler'

/**
 * Test yardımcısı (üretim koduna girmez): tohum dosyasını yükleyiciden BAĞIMSIZ, ham JSON olarak okur.
 * Eşlik ve çakışma testleri beklenen değeri buradan alır; yükleyicinin kendi çıktısı kanıt sayılmaz.
 */
export interface HamUc {
  tr: string
  en: string | null
  yonlen?: string
  hedef?: string
}

export interface HamTohum {
  _sayim: Record<string, number>
  kural: Record<string, string | string[]>
  kategori: Record<string, HamUc>
  aileSayfa: Record<string, HamUc>
  aile: Record<string, HamUc>
  model: Record<string, HamUc>
  uygulama: { mekan: Record<string, HamUc>; bina: Record<string, HamUc> }
  kok: Record<string, HamUc>
  marka: Record<string, HamUc & { tumUrunler: Record<Dil, string> }>
  rehber: Record<string, HamUc>
  sabit: Record<string, HamUc>
}

const TOHUM_YOLU = path.join(import.meta.dirname, 'tohum', 'adres.json')

/** Her çağrı taze kopya verir; sabotaj testleri kopyayı bellekte bozabilir. */
export function hamTohum(): HamTohum {
  return JSON.parse(readFileSync(TOHUM_YOLU, 'utf8')) as HamTohum
}

export interface BeklenenAdres {
  tur: RotaTuru
  kimlik: string
  dil: Dil
  adres: string
  /** Adresin dil önekinden sonraki, bölüm kuralına göre ayrılmış slug'ı (kök için boş). */
  slug: string
}

const DILLER_TEST: readonly Dil[] = ['tr', 'en']

/** Tohumdaki her adres satırı, kendi bölüm adlarından bağımsız (yalnız dize ayırma) beklenen kayda çevrilir. */
export function beklenenAdresler(ham: HamTohum): BeklenenAdres[] {
  const cikti: BeklenenAdres[] = []
  const ekle = (tur: RotaTuru, kimlik: string, uc: HamUc): void => {
    for (const dil of DILLER_TEST) {
      const adres = uc[dil]
      if (adres === null) continue
      const parcalar = adres.split('/')
      const slug = tur === 'kok' ? '' : tur === 'sabit' ? parcalar.slice(2).join('/') : (parcalar.at(-1) ?? '')
      cikti.push({ tur, kimlik, dil, adres, slug })
    }
  }
  for (const [k, v] of Object.entries(ham.kok)) ekle('kok', k, v)
  for (const [k, v] of Object.entries(ham.kategori)) ekle('kategori', k, v)
  for (const [k, v] of Object.entries(ham.aileSayfa)) ekle('aileSayfa', k, v)
  for (const [k, v] of Object.entries(ham.aile)) ekle('aile', k, v)
  for (const [k, v] of Object.entries(ham.model)) ekle('urun', k, v)
  for (const [k, v] of Object.entries(ham.uygulama.mekan)) ekle('uygulama', k, v)
  for (const [k, v] of Object.entries(ham.uygulama.bina)) ekle('uygulama', k, v)
  for (const [k, v] of Object.entries(ham.marka)) {
    if (k === '_liste') ekle('kok', 'markalar', v)
    else ekle('marka', k, v)
  }
  for (const [k, v] of Object.entries(ham.rehber)) {
    if (k === '_liste') ekle('kok', 'bilgi-merkezi', v)
    else ekle('rehber', k, v)
  }
  for (const [k, v] of Object.entries(ham.sabit)) ekle('sabit', k, v)
  return cikti
}
