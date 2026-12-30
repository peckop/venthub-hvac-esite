/**
 * Hesapla araç kaydı (TSR-331, şartname HS3-2, HS3-48, HS3-49): TEK liste. Giriş kartları, araç sekmeleri, site haritası ve testler buradan okur;
 * `acik:false` olan satır hiçbir yerde bağlantı olamaz (adres de yazılmaz). Adres metni burada DEĞİL `lib/rota/site-eki.ts` kayıtlarındadır
 * (`adresKimligi` ile okunur, kural 7); bu dosya saf veridir (sözlüğe, rotaya, ağa ulaşmaz).
 *
 * "Hazırlanıyor" satırları (HS3-48) sabit listedir, veri okumaz, başka satır eklenmez. Otopark kat planı (TSR-332) yayına girene dek `acik:false`:
 * 404'e giden bağlantı çıkmaz; TSR-332 PR'ı bayrağı açar ve rota kaydını (`hesapla-otopark`) ekler.
 */
export type IhtiyacKimligi = 'oda' | 'otopark' | 'kapi' | 'isi' | 'end'

/** Yayındaki ve sayfası olan araçlar. */
export type HesaplaAraci = 'fan' | 'perde' | 'jet'

export interface AracKaydi {
  /** Araç kimliği; `acik:true` olanlar `HesaplaAraci`dir. */
  readonly kimlik: string
  readonly ihtiyac: IhtiyacKimligi
  /** Araç adının sözlük anahtarı. */
  readonly ad: string
  /** Satırın ikinci satırının sözlük anahtarı (yalnız açık araçta ve yalnız tanımlıysa). */
  readonly alt?: string
  /** `rotaAdresi('sabit', adresKimligi, dil)` kimliği; "Hazırlanıyor" satırında yok. */
  readonly adresKimligi: string | null
  readonly acik: boolean
}

/** Giriş kartlarının sırası ve her kartın satır sırası örnekteki gibidir (G:79-88). */
export const IHTIYAC_SIRASI: readonly IhtiyacKimligi[] = ['oda', 'otopark', 'kapi', 'isi', 'end']

export const ARAC_KAYITLARI: readonly AracKaydi[] = [
  { kimlik: 'fan', ihtiyac: 'oda', ad: 'ha.arac-fan-sade', adresKimligi: 'hesapla-fan', acik: true },
  { kimlik: 'hrv', ihtiyac: 'oda', ad: 'js.Isı geri kazanım', adresKimligi: null, acik: false },
  { kimlik: 'siginak', ihtiyac: 'oda', ad: 'js.Sığınak', adresKimligi: null, acik: false },
  /* HS3-49: TSR-332 yayına girene dek "Hazırlanıyor"; adres kimliği hazır, rota kaydı yok (kapalı). */
  { kimlik: 'otopark', ihtiyac: 'otopark', ad: 'ha.arac-otopark', alt: 'ha.arac-otopark-alt', adresKimligi: 'hesapla-otopark', acik: false },
  { kimlik: 'jet', ihtiyac: 'otopark', ad: 'jf.baslik', alt: 'ha.giris-jet-alt', adresKimligi: 'hesapla-jet', acik: true },
  { kimlik: 'cokkat', ihtiyac: 'otopark', ad: 'ha.hz-cokkat', adresKimligi: null, acik: false },
  { kimlik: 'perde', ihtiyac: 'kapi', ad: 'hp.baslik', adresKimligi: 'hesapla-perde', acik: true },
  { kimlik: 'isitici', ihtiyac: 'isi', ad: 'ha.hz-isitici', adresKimligi: null, acik: false },
  { kimlik: 'nem', ihtiyac: 'isi', ad: 'ha.hz-nem', adresKimligi: null, acik: false },
  { kimlik: 'davlumbaz', ihtiyac: 'end', ad: 'ha.hz-davlumbaz', adresKimligi: null, acik: false },
]

/** Sekme sırası bugünkü gibidir: Oda için fan, Hava perdesi, Jet fan (HS3-9). */
export const SEKME_SIRASI: readonly HesaplaAraci[] = ['fan', 'perde', 'jet']

type AcikArac = AracKaydi & { readonly kimlik: HesaplaAraci; readonly adresKimligi: string }

/** Sayfası olan araçlar, sekme sırasıyla (sekmeler, site haritası, `generateStaticParams`). */
export const ACIK_ARACLAR: readonly AcikArac[] = SEKME_SIRASI.flatMap((k) =>
  ARAC_KAYITLARI.filter((a): a is AcikArac => a.kimlik === k && a.acik && a.adresKimligi !== null),
)

export function aracKaydi(kimlik: HesaplaAraci): AcikArac {
  const k = ACIK_ARACLAR.find((a) => a.kimlik === kimlik)
  if (k === undefined) throw new Error(`Hesapla aracı kaydı yok: ${kimlik}`)
  return k
}

export function ihtiyacSatirlari(ihtiyac: IhtiyacKimligi): readonly AracKaydi[] {
  return ARAC_KAYITLARI.filter((a) => a.ihtiyac === ihtiyac)
}
