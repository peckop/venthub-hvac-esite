/**
 * Bilgi Merkezi yazı sayfasının saf yardımcıları (TSR-169 parça 2, şartname BM-94, BM-95, BM-110, BM-69). Sözlüğe ve tarayıcıya ulaşmaz.
 * Okuma süresi ve tarih BURADA hesaplanmaz: `icerik_yazi.okuma_dk` tek kaynak olarak props ile gelir (OPS hükmü 2).
 */
import type { ArticleBlok } from '@/components/ds/content/ArticleBody'

export { BM_SERIT_ANAHTARLARI as YAZI_SERIT_ANAHTARLARI } from './bilgi-merkezi-ortak'

/**
 * Yazı iskeletinin çizdiği sözlük anahtarları (BM-198, BM-199). Hepsi bugün TR ve EN sözlükte var.
 * `ds.yazi-kisa-sn` ve `ds.yazi-tamami-dk` künye çiplerinin, `ds.yazi-sonraki` panel düğmesinin metnidir.
 */
export const YAZI_ISKELET_ANAHTARLARI: readonly string[] = [
  'tx.e_anasayfa', 'ds.rehberler', 'ds.yazi-yalniz-tr', 'ds.yazi-icindekiler', 'ds.yazi-okundu', 'ds.yazi-okundu-n', 'ds.kesif-sifirla', 't.teklif-iste',
  'ds.yazi-hizli', 'ds.kesif-dinle', 'ds.kesif-durdur', 'ds.kesif-dinle-yok', 'ds.yazi-kisa-sn', 'ds.yazi-tamami-dk', 'ds.yazi-kaynak-n',
  'ds.yazi-bolumler', 'ds.yazi-bolum-alt', 'ds.yazi-devami', 'ds.yazi-sonraki', 'ds.yazi-kapat', 'ds.yazi-ilgili', 'tx.e_sss', 'ds.yazi-kaynaklar',
  'ds.yazi-kisaca', 'ds.yazi-not', 't.buyut', 't.kapat', 'ds.kl-tamam', 't.temizle',
]

/** "Sırada ne var?" bandının sözlük anahtarları (BM-200); metni sunucu `YaziSirada`ya yazıyla verir. */
export const YAZI_SIRADA_ANAHTARLARI: readonly string[] = [
  'ss.sirada', 'ss.basa-don', 'ss.yazidaki', 'ss.rehberler', 'ss.alt-bilgi', 'ss.alt-teklif', 'ss.listeye-git', 'ss.sepete-git',
]

const ATIF = /\s*\[\d+(?:[,\s\u2013-]+\d+)*\]/g
/** Cümle sonu: nokta/soru/ünlem (ve ardından gelen `[n]` atıfları) + boşluk + büyük harf, rakam ya da tırnak. */
const CUMLE_SONU = /(?<=[.!?](?:\s*\[\d+(?:[,\s\u2013-]+\d+)*\])*)\s+(?=[A-ZÇĞİÖŞÜ0-9"])/

/** Satır içi işaretlemeyi düz yazıya indirir: atıf `[n]` silinir, `[ad](adres)` → ad, `**kalın**` → kalın, noktalama önündeki boşluk silinir. */
export function yaziDuzMetin(x: string): string {
  return x
    .replace(/\[([^\]]*)\]\((?:vh:|https?:)[^)\s]*\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(ATIF, '')
    .replace(/\s+([.,;:])/g, '$1')
    .trim()
}

function cumlelereBol(x: string): string[] {
  return x.split(CUMLE_SONU).map((s) => s.trim()).filter(Boolean)
}

export interface YaziGirisi {
  /** Girişin 1. cümlesi, düz yazı. */
  cevap: string
  /** 2. cümle, düz yazı; yoksa boş. */
  cevapAlt: string
  /** Sesli okunacak metin (ilk iki cümle, atıfsız). */
  okunacak: string
  /**
   * 3. ve sonraki cümleler ile sonraki paragraflar, ORİJİNAL işaretlemeyle (atıf, kalın, bağlantı korunur), paragraf paragraf.
   * BİLİNÇLİ FARK (OPS hükmü 11): prototip bu cümleleri düşürüyordu (BM-95); burada "Kısaca"dan önce ayrı paragraf olarak çizilir, metin kaybolmaz.
   */
  kalan: string[]
}

/** Giriş paragraflarını kısa cevap panosuna böler (BM-94, BM-95). Boş giriş → boş cevap, `kalan` boş. */
export function yaziGirisiniBol(paragraflar: readonly string[]): YaziGirisi {
  const cumleler = paragraflar.flatMap((p, pi) => cumlelereBol(p).map((s) => ({ pi, s })))
  const ilk = cumleler.slice(0, 2)
  const kalanCumleler = cumleler.slice(2)
  const kalan = paragraflar.map((_, pi) => kalanCumleler.filter((c) => c.pi === pi).map((c) => c.s).join(' ')).filter(Boolean)
  const cevap = ilk[0] ? yaziDuzMetin(ilk[0].s) : ''
  const cevapAlt = ilk[1] ? yaziDuzMetin(ilk[1].s) : ''
  return { cevap, cevapAlt, okunacak: [cevap, cevapAlt].filter(Boolean).join(' '), kalan }
}

/** Bölüm kartı özeti (BM-110): ilk paragrafın ilk cümlesi; paragraf yoksa ilk liste öğesinin ilk cümlesi ("baş: metin"); yoksa boş. */
export function yaziBolumOzeti(bloklar: readonly ArticleBlok[]): string {
  const p = bloklar.find((b) => b.t === 'p' && b.x)
  if (p?.x) return cumlelereBol(yaziDuzMetin(p.x))[0] ?? ''
  const liste = bloklar.find((b) => (b.t === 'ol' || b.t === 'ul') && b.li?.length)
  const oge = liste?.li?.[0]
  if (oge === undefined) return ''
  const metin = typeof oge === 'string' ? oge : Array.isArray(oge) ? oge.join(': ') : oge.x
  return cumlelereBol(yaziDuzMetin(metin))[0] ?? ''
}

/** Okundu kaydının yerel depolama anahtarı (cihaza özel; BM-69). */
export function yaziOkunanAnahtari(kod: string): string {
  return 'vh-yazi-okunan:' + kod
}

/** Kayıtlı bölüm kimliklerini ayrıştırır; bozuk kayıt ve bilinmeyen kimlik süzülür. */
export function yaziOkunanlariOku(ham: string, gecerli: readonly string[]): string[] {
  try {
    const d: unknown = JSON.parse(ham || '[]')
    return Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string' && gecerli.includes(x)) : []
  } catch {
    return []
  }
}
