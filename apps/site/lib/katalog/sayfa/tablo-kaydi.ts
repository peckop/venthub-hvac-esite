import type { Dil } from '@/lib/dil'
import { ROTA_TABLOSU, adresCoz, kayitAdresi, type RotaKaydi } from '@/lib/rota'
import { sayfaBolumu } from './bolum'
import { sayfaYolu } from './cozum'
import { sayfaTuruMu, type SayfaTuru } from './tur'

/**
 * `[bolum]/[slug]` adresinin rota tablosundaki kaydı (`sayfaCoz`un veritabanından ÖNCEKİ adımları; ALT-375). Saf ve veritabanısız:
 * proxy bunu bilinmeyen adresi sayfa çizilmeden 404'e çevirmek için kullanır (aksi halde bilinmeyen adresin 404 yanıtı ISR önbelleğine
 * adres başına kalıcı kayıt olarak girer). Kayıt yoksa sayfa DB'ye bakmadan da 404'tür, yani proxy kararı sayfa kararıyla aynıdır.
 */
const KAYIT_DIZINI: ReadonlyMap<string, RotaKaydi> = new Map(ROTA_TABLOSU.map((k) => [`${k.tur}\u0000${k.kimlik}`, k]))

export interface TabloKaydi {
  readonly tur: SayfaTuru
  readonly kimlik: string
  readonly kayit: RotaKaydi
}

/** Bölüm bu dilde geçerli, adres tabloda, çözülen adres istenenle TAM aynı ve tür bu rotanın türlerinden ise kayıt; değilse `null`. */
export function tabloKaydi(dil: Dil, bolum: string, slug: string): TabloKaydi | null {
  if (sayfaBolumu(dil, bolum) === null) return null
  const yol = sayfaYolu(dil, bolum, slug)
  const hedef = adresCoz(yol)
  if (hedef === null || hedef.dil !== dil || !sayfaTuruMu(hedef.tur)) return null
  const kayit = KAYIT_DIZINI.get(`${hedef.tur}\u0000${hedef.kimlik}`)
  if (kayit === undefined || kayitAdresi(kayit, dil) !== yol) return null
  return { tur: hedef.tur, kimlik: hedef.kimlik, kayit }
}
