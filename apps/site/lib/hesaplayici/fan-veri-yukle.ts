import type { Dil } from '@/lib/dil'
import { fanVeriSetiYukle as katalogFanVeriSeti } from '@/lib/katalog/sayfa/hesapla-adaylar-yukle'
import { HESAPLA_YUKLEYICILERI } from '@/lib/katalog/sayfa/hesapla-yukleyiciler'
import { fanUrunBilgileri, type FanUrunOkuyucu } from './fan-urun-bilgi'
import type { FanVeriSeti } from './fan-tipler'

/**
 * Hesapla aracı fan veri yükleyicisi (TSR-311 dilim 2b; şartname HS2-105…HS2-107, HS2-113).
 * `/api/hesapla-sec` ucu veriyi YALNIZ buradan okur: 1.238 modelin listesi (~514 KB) tarayıcıya gitmez, sunucuda okunur ve uç küçük özet döner.
 * Okuma Ürün'ün veri katmanıdır (URN-432, `lib/katalog/sayfa/hesapla-adaylar-yukle.ts`): dil başına tek önbellek girdisi; okuma düşerse fırlatır
 * (uç bunu 503 yapar, sahte ya da gömülü veri YOKTUR).
 */
export type FanVeriYukleyici = (dil: Dil) => Promise<FanVeriSeti>

export const fanVeriSetiYukle: FanVeriYukleyici = (dil) => katalogFanVeriSeti(dil)

/** Öneri satırlarının marka, seri, fotoğraf ve adres okuması (perde ve jet kartlarıyla aynı önbellekli yükleyiciler; yeni sorgu türü yok). */
export const fanUrunBilgisiYukle: FanUrunOkuyucu = (dil, skular) => fanUrunBilgileri(dil, skular, HESAPLA_YUKLEYICILERI)
