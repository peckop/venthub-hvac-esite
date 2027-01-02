import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota/cozucu'
import type { DurumMetni } from './yedek-metin'

/**
 * Durum sayfalarının (hata, yükleniyor) kısa metin tablosu, SUNUCUDA sözlükten (DR-14..17, DR-11..12; şartname ALT-370).
 * Bu dosya `i18n/` içe aldığı için bir `'use client'` dosyasından içe alınmaz (INV-YENI-SITE-SOZLUK-3); kök düzen çağırır.
 * `tx.hataB` sözlükte "✗ " ile başlar, prototip kodla siler (Durum.dc.html `hataB`, DR-14).
 */
const SERIT_ANAHTARLARI = ['ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n', 'tx.e_konumN'] as const

export function durumMetniDilden(dil: Dil): DurumMetni {
  const s = sozluk(dil)
  return {
    dil,
    hataBaslik: s['tx.hataB'].replace(/^✗\s*/, ''),
    hataGovde: s['tx.hataM'],
    tekrar: s['tx.tekrar'],
    bildir: s['tx.bildir'],
    hataKodu: s['tx.hataKod'],
    konumHata: s['ds.konum-hata'],
    yukleniyor: s['tx.yukleniyor'],
    konumYukleniyor: s['ds.konum-yuk'],
    anasayfa: s['tx.e_anasayfa'],
    anasayfaAdresi: `/${dil}`,
    destekAdresi: rotaAdresi('sabit', 'destek', dil),
    serit: Object.fromEntries(SERIT_ANAHTARLARI.map((a) => [a, s[a]])),
  }
}
