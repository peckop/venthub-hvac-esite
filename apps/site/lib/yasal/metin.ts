import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import {
  PROTOTIP_ALANLARI,
  PROTOTIP_DEGERLERI,
  PROTOTIP_DESTEK_METINLERI,
  PROTOTIP_IADE,
  PROTOTIP_KULLANIM,
  PROTOTIP_KVKK_BASLIKLARI,
  PROTOTIP_KVKK_FORM,
  type PrototipBlok,
  type PrototipBolum,
} from './prototip'

/**
 * Yasal sayfa görünümünün verisi (URN-208). SAF ve SUNUCU tarafı; prototip `templates/metin/Metin.dc.html` `_rv()` ile aynı
 * kurallar, teklif kipi (satışa özgü belgeler `mesafeli` ve `onbilgi` yok):
 *  - Sekmeler KVKK, gizlilik, çerez, kullanım, iade.
 *  - Metni olmayan sayfada "Metin yayımlanmadı" kutusu ve destek düğmesi; KVKK'da yalnız içeriği olan başlık çizilir.
 *  - İade'de "Online satış şu an kapalıdır" notu ve destek düğmesi.
 *  - Garanti ve teslimat (TSR-202) `destek` grubundadır: kendi iki sekmesi, konum satırı Destek üzerinden, durum kutusu yok; destek düğmesi yalnız garantide (`cta: 1`).
 */

export const YASAL_SAYFALARI = ['kvkk', 'gizlilik', 'cerez', 'kullanim', 'iade'] as const
/** Destek grubu (prototipte `gr: 'destek'`): kendi sekme kümesi ve konum yolu. */
export const DESTEK_SAYFALARI = ['garanti', 'teslimat'] as const
export type YasalSayfa = (typeof YASAL_SAYFALARI)[number] | (typeof DESTEK_SAYFALARI)[number]

function destekMi(sayfa: YasalSayfa): sayfa is (typeof DESTEK_SAYFALARI)[number] {
  return (DESTEK_SAYFALARI as readonly string[]).includes(sayfa)
}

const BASLIKLAR: Readonly<Record<YasalSayfa, SozlukAnahtari>> = {
  kvkk: 't.kvkk-aydinlatma-metni',
  gizlilik: 't.gizlilik-politikasi',
  cerez: 't.cerez-politikasi',
  kullanim: 't.kullanim-kosullari',
  iade: 't.iptal-ve-iade-kosullari',
  garanti: 't.garanti-ve-servis',
  teslimat: 't.teslimat-ve-kargo',
}

/** `etiket`: değeri olmayan şirket alanının etiketli boşluğu. */
export interface YasalParca {
  metin: string
  tur: 'duz' | 'kalin' | 'etiket'
}

export type YasalBlok =
  | { tur: 'paragraf' | 'kucuk'; parcalar: YasalParca[] }
  | { tur: 'liste'; maddeler: YasalParca[][] }

export interface YasalBolum {
  baslik?: string
  bloklar: YasalBlok[]
}

export interface YasalIcerik {
  baslik: string
  /** Konum satırının ortadaki halkası: yasal grupta "Yasal" (bağlantısız), destek grubunda "Destek" (destek sayfasına). */
  grup: { ad: string; href?: string }
  sekmeler: { id: YasalSayfa; ad: string; href?: string; secili: boolean }[]
  durum?: { etiket: string; metin: string }
  bolumler: YasalBolum[]
  cta?: { ad: string; href: string }
}

/** `‹alan›` → değer (kalın) ya da etiketli boşluk; `**` arası kalın. */
export function parcala(metin: string, dil: Dil): YasalParca[] {
  const cikti: YasalParca[] = []
  let kalin = false
  for (const p of metin.split(/(‹[A-Za-z]+›|\*\*)/)) {
    if (p === '') continue
    if (p === '**') {
      kalin = !kalin
      continue
    }
    const alan = /^‹([A-Za-z]+)›$/.exec(p)?.[1]
    if (alan === undefined) {
      cikti.push({ metin: p, tur: kalin ? 'kalin' : 'duz' })
      continue
    }
    const deger = PROTOTIP_DEGERLERI[alan]
    if (deger !== undefined) cikti.push({ metin: deger, tur: 'kalin' })
    else cikti.push({ metin: PROTOTIP_ALANLARI[alan]?.[dil === 'tr' ? 0 : 1] ?? alan, tur: 'etiket' })
  }
  return cikti
}

function blok(b: PrototipBlok, dil: Dil): YasalBlok {
  if (typeof b === 'string') return { tur: 'paragraf', parcalar: parcala(b, dil) }
  if ('s' in b) return { tur: 'kucuk', parcalar: parcala(b.s, dil) }
  return { tur: 'liste', maddeler: b.map((madde) => parcala(madde, dil)) }
}

/** Başlıklı bölümler birden çoksa numaralanır (prototiple aynı). */
function bolumlere(kaynak: readonly PrototipBolum[], dil: Dil): YasalBolum[] {
  return kaynak.map((x, i) => {
    const bloklar = x.b.map((b) => blok(b, dil))
    if (x.h === undefined) return { bloklar }
    return { baslik: (kaynak.length > 1 ? `${i + 1}) ` : '') + x.h, bloklar }
  })
}

function bolumler(sayfa: YasalSayfa, dil: Dil): YasalBolum[] {
  if (destekMi(sayfa)) return bolumlere(PROTOTIP_DESTEK_METINLERI[sayfa][dil], dil)
  if (sayfa === 'iade') return bolumlere(PROTOTIP_IADE[dil], dil)
  if (sayfa === 'kullanim') {
    if (dil === 'tr') return bolumlere(PROTOTIP_KULLANIM.tr, dil)
    // İngilizce metin prototipte yazılmamış: yalnız başlıklar.
    return PROTOTIP_KULLANIM.enBaslik.map((h, i) => ({ baslik: `${i + 1}) ${h}`, bloklar: [] }))
  }
  if (sayfa === 'kvkk') {
    const baslik = PROTOTIP_KVKK_BASLIKLARI[dil][1]
    if (baslik === undefined) return []
    return [{ baslik, bloklar: [blok(PROTOTIP_KVKK_FORM[dil], dil)] }]
  }
  return []
}

export function yasalIcerigi(sayfa: YasalSayfa, dil: Dil): YasalIcerik {
  const s = sozluk(dil)
  const destekte = destekMi(sayfa)
  const destek = rotaAdresi('sabit', 'destek', dil)
  const icerik: YasalIcerik = {
    baslik: s[BASLIKLAR[sayfa]],
    grup: destekte ? { ad: s['t.destek'], ...(destek === null ? {} : { href: destek }) } : { ad: s['t.yasal'] },
    sekmeler: (destekte ? DESTEK_SAYFALARI : YASAL_SAYFALARI).map((id) => {
      const href = rotaAdresi('sabit', `yasal-${id}`, dil)
      return { id, ad: s[BASLIKLAR[id]], secili: id === sayfa, ...(href === null ? {} : { href }) }
    }),
    bolumler: bolumler(sayfa, dil),
  }
  const metinYok = sayfa !== 'kullanim' && sayfa !== 'iade' && !destekte
  if (metinYok) icerik.durum = { etiket: s['ds.yasal-metin-yok-b'], metin: s['ds.yasal-metin-yok-m'] }
  if (sayfa === 'iade') {
    icerik.durum = { etiket: s['t.online-satis-su-an-kapalidir'], metin: s['t.asagidaki-kosullar-online-satis-acildiginda-gece'] }
  }
  if ((metinYok || sayfa === 'iade' || sayfa === 'garanti') && destek !== null) icerik.cta = { ad: s['tx.e_destekIsteN'], href: destek }
  return icerik
}
