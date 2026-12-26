import { xlsxOku, type XlsxDosyasi, type XlsxOkumaSonucu, type XlsxOkuyucu } from './xlsx-oku'

/**
 * `read-excel-file` (9.3.32, Altyapı onayı) bağlayıcısı. Paket YALNIZ bu işlev çağrılınca dinamik içe alınır (kutu açılınca);
 * ilk sayfa yüklemesine girmez. Dosya kapısı (uzantı, boyut) `xlsxOku` içinde paketten ÖNCE çalışır: reddedilen dosyada import yoktur.
 *
 * Ölçülen paket davranışı (xlsx-gercek.test.ts, gerçek .xlsx baytı):
 *  - `readSheet(dosya)` sayfa verilmezse İLK sayfayı okur; satır = (string | number | boolean | Date | null)[].
 *  - Metin hücresi kırpılır (`trim: true` varsayılan); sayı `number`; tarih biçimli hücre `Date`; formül hücresi önceden hesaplanmış
 *    değerle gelir; boş hücre `null`.
 *  - Bozuk zip ya da parolalı (OLE/CFB) dosyada fırlatır; `xlsxOku` bunu `okunamadi` red sebebine çevirir.
 */
export const paketOkuyucu: XlsxOkuyucu = async (dosya) => {
  const { readSheet } = await import('read-excel-file/browser')
  return readSheet(dosya)
}

/** Gerçek hat: dosya kapısı → paket → ilk sayfa → `IceAktarGirisi`. */
export const xlsxDosyasiniOku = (dosya: XlsxDosyasi): Promise<XlsxOkumaSonucu> => xlsxOku(dosya, paketOkuyucu)
