'use server'

import type { YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'
import { panelOlcumKapisi } from './ortam'

/**
 * Panel ÖLÇÜM yolu ürün kartı yazma eylemleri (URN-404): üretimdeki `kaydetUrun` ve `ekleUrun`'un (`(panel)/panel/urunler/[kod]/eylemler.ts`) YAZMAYAN eşleri.
 * Kart istemci bileşeni eylemleri prop olarak ister (düğme çizilir, tıklanabilir); ölçüm yolunda hiçbir şey yazılmaz: üç ölçüm kilidi (`ortam.ts`) ilk işte koşar
 * (dışa açık her işlev bir uç noktadır; üretimde ve yerel olmayan hosttan 404), sonra sabit "kayıt yapılamadı" sonucu döner. Veritabanı yok, ağ yok, üretim yetki kapısı yok.
 */
export async function olcumKaydetUrun(): Promise<YazmaSonucu> {
  await panelOlcumKapisi()
  return { ok: false, hata: { kod: 'kayit-yapilamadi' } }
}

export async function olcumEkleUrun(): Promise<YazmaSonucu> {
  await panelOlcumKapisi()
  return { ok: false, hata: { kod: 'kayit-yapilamadi' } }
}
