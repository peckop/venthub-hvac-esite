import { z } from 'zod'
import adresTohumu from '@/lib/rota/tohum/adres.json'

/**
 * Ürün grubunun "ilgili ürün türleri" bağlantıları (TSR-150, GR-52/53; prototip `katalog-grup-2026-11-02.json` `baglanti`, rota tohumunda
 * `kategori[<grup kodu>].baglanti`). Bağlantı, başka grubun altında duran türün kodudur ve model sayısına katılmaz. Kaynak şimdilik
 * tohum dosyasıdır (`katalog_kategori_baglanti` tablosu anon okumaya açık değil; DB okuması yok): bugün yalnız konut grubunun iki bağlantısı
 * vardır (tek oda ısı geri kazanım, nem alma). Tablo okunur hâle gelince `GrupYukleyicileri.baglantilar` o okumaya bağlanır, bu dosya kalkar.
 */
const sema = z.record(z.string(), z.object({ baglanti: z.array(z.string()).optional() }))

const KATEGORILER = sema.parse(adresTohumu.kategori)

/** Grup kodunun bağlantılı tür kodları, tohum sırasıyla; kayıt ya da bağlantı yoksa boş liste. */
export function grupBaglantilari(grupKodu: string): readonly string[] {
  return KATEGORILER[grupKodu]?.baglanti ?? []
}
