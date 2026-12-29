'use server'

import type { YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'
import type { SeriYazmaSonucu } from '@/lib/panel/urunler/yeni-seri-tipleri'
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

/**
 * "+ Yeni seri" ölçüm eşi (URN-409 eki, yalnız `?yeniseri=1`): HİÇBİR YERE YAZMAZ, sahte kimlikle `ekle` döner (Kaydet'ten sonra blok kapanır, açılan seri seçili kalır). Gerçek eylem
 * (`(panel)/panel/urunler/[kod]/eylemler.ts` `seriEkle`) ölçüm yoluna bağlanmaz. Girdi okunamazsa ad "Yeni seri" olur; yeni marka adı verildiyse `marka_islem` ekle, değilse secili.
 */
export async function olcumSeriEkle(girdi: unknown): Promise<SeriYazmaSonucu> {
  await panelOlcumKapisi()
  const nesne: Record<string, unknown> = typeof girdi === 'object' && girdi !== null ? Object.fromEntries(Object.entries(girdi)) : {}
  const ham = typeof nesne.ad_tr === 'string' ? nesne.ad_tr.trim() : ''
  const yeniMarka = typeof nesne.marka_ad === 'string' && nesne.marka_ad.trim() !== ''
  return {
    ok: true,
    islem: 'ekle',
    id: '00000000-0000-4000-8000-0000000000c1',
    kod: 'olcum-yeni-seri',
    ad: ham === '' ? 'Yeni seri' : ham,
    kategoriId: typeof nesne.kategori_id === 'string' ? nesne.kategori_id : '00000000-0000-4000-8000-0000000000a1',
    durum: 'taslak',
    guncelleme: '2026-12-29T00:00:00.000000+00:00',
    markaId: '00000000-0000-4000-8000-0000000000b1',
    markaIslem: yeniMarka ? 'ekle' : 'secili',
  }
}
