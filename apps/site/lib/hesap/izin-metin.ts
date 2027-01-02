/**
 * İletişim izni (açık rıza) METİN KANITI (ALT-399): hangi metin, hangi sürüm, hangi dilde gösterildi. SUNUCU modülüdür (`node:crypto`, tam sözlük); hiçbir
 * `'use client'` dosyası bunu içe almaz (INV-YENI-SITE-SOZLUK-3). Rıza satırına yazılan `metin_surumu` ve `metin_hash` değerleri BURADAN gelir, istemciden DEĞİL:
 * sunucu eylemi yolunda tarayıcı hangi metni gördüğünü iddia edemez, sunucu kullanıcının dilindeki sözlükten hesaplar.
 * ⚠DÜRÜST SINIR: bu YALNIZ sunucu eylemi yolu için doğrudur. RPC oturum çerezi (httpOnly değil) ile doğrudan çağrılırsa kullanıcı kendi kaydına sahte sürüm/özet yazabilir;
 * DB onaylı (tür, kaynak, sürüm, özet) listesi tutmaz. AÇIK KALEM: rıza metnini kullanan gönderen uç, özeti bilinen onaylı listeye karşı denetlemelidir.
 * AÇIK KALEM: metin sürümü değişince mevcut "verildi" kayıtları yeniden onay İSTEMEZ (bilinçli: idempotent yazım güncel durumu korur); taslak sürüm onaylı metne geçerken
 * yeniden onay akışı TANIMLANMALIDIR (MEVZUAT kararı).
 *
 * SÜRÜM: metin değişince sürüm DEĞİŞTİRİLİR (özet zaten değişir; sürüm insan okunur etikettir). Dil sürüme eklenir (`.tr`, `.en`): iki dilin metni ayrı kanıttır.
 * ⚠"taslak": rıza cümlesi ve "her e-postada vazgeçme bağlantısı bulunur" taahhüdü hukuki metindir; MEVZUAT onayı (TSR-202 listesine yeni madde, sartname-HB-hesap HB-41 notu)
 * YOK. Onaylanınca sürüm "taslak" etiketinden çıkarılır; önceki taslak kayıtları taslak sürümüyle kalır (kanıt, o gün gösterilen metindir).
 */
import { createHash } from 'node:crypto'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { RIZA_SURUM_EN_COK, type RizaTuru } from './izin'

/** Türün insan okunur sürüm kökü (dil eklenmeden önce). */
export const RIZA_METIN_SURUMLERI: Readonly<Record<RizaTuru, string>> = {
  sepet_hatirlatma: 'sepet-hatirlatma-taslak-1',
}

/**
 * Rıza anında kullanıcıya GÖSTERİLEN metnin sözlük anahtarları (sırayla birleştirilir). Hesabım: onay kutusu cümlesi + alt açıklama (prototip A7, HB-41).
 * Ödeme adımı AYRI TÜR DEĞİLDİR: aynı `sepet_hatirlatma` rızasını `kaynak = 'odeme'` ile yazar (prototip Odeme.dc onay kutusu metni `hs.izin-sepet`; ödeme ekranına
 * BU PR'da bağlanmaz; izin zaten varsa kutu çizilmez, ck.rz-var).
 */
export const RIZA_METIN_ANAHTARLARI = {
  sepet_hatirlatma: ['hs.izin-sepet', 'hs.izin-alt'],
} as const satisfies Record<RizaTuru, readonly string[]>

export interface RizaMetinKaniti {
  metinSurumu: string
  metinOzeti: string
}

/** SHA-256, küçük onaltılık (64 karakter): DB `kullanici_riza_hash_ck` biçimi. */
export function ozetle(metin: string): string {
  return createHash('sha256').update(metin, 'utf8').digest('hex')
}

/**
 * Türün `dil`deki gösterilen metni ve kanıtı. Metin parçalarından biri sözlükte yoksa ya da boşsa `null` (BOŞ metnin özetiyle "rıza" kaydedilmez: fail-closed).
 */
export function rizaMetinKaniti(tur: RizaTuru, dil: Dil): RizaMetinKaniti | null {
  const kaynak = sozluk(dil) as Readonly<Record<string, string | undefined>>
  const parcalar = RIZA_METIN_ANAHTARLARI[tur].map((anahtar) => kaynak[anahtar])
  if (parcalar.some((p) => typeof p !== 'string' || p.trim() === '')) return null
  const metinSurumu = `${RIZA_METIN_SURUMLERI[tur]}.${dil}`
  if (metinSurumu.length > RIZA_SURUM_EN_COK) return null
  return { metinSurumu, metinOzeti: ozetle(parcalar.join('\n')) }
}
