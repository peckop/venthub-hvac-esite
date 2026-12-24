/**
 * Hesabım iadeler, SERVİS ayağı (STS-7 PR-2, sözleşme 9; eski ekran: src/views/account/AccountReturnsPage.tsx).
 *
 * NE YAPAR: müşteri kendi iade kayıtlarını listeler ve yeni iade TALEBİ açar. İade DURUMU istemcide YAZILMAZ (kural 11: durum
 * monoton ve yönetici/Edge'den gelir): bu modülde güncelleme, silme ya da durum işlevi YOKTUR; talep yükü `status`, `refund_amount`,
 * `admin_notes` ve zaman damgalarını taşımaz. DB tarafı da kapalıdır: `iade_istemci_kayit_bekcisi` tetiği istemciden status ≠
 * 'requested', yönetici alanları ve her UPDATE'i reddeder (20260927162755_rec355_siparis_kolon_bekcisi.sql); INSERT politikası
 * `user_id = auth.uid()` ve siparişin kullanıcıya ait olmasını şart koşar. DI (kural 2): ilk parametre `supabase`.
 *
 * SÖZLEŞME: seçilen ve yazılan kolonlar ortak şemanın (src/lib/sozlesme/edgeSozlesmeleri.ts, (4) HESABIM) listeleridir ve burada
 * ayrıca yazılıdır (üretim kodu kök src'yi import ETMEZ); bağ testtedir (iade.sozlesme.test.ts). `select('*')` yok; `admin_notes`
 * ve `refund_amount` müşteriye okunmaz.
 *
 * KİMLİK (kural 12): `user_id` oturumdan gelir, listeleme açıkça `user_id` süzgeciyle yapılır. Sipariş seçici (iade açılacak sipariş
 * listesi) sipariş servisinin işidir; bu modül yalnız sipariş KİMLİĞİNİ alır.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Tables, TablesInsert } from '@db/database.types'
import { IADE_ACIKLAMA_UST_SINIRI, iadeAciklamasi, iadeAciklamasiniCoz, iadeGrubu, iadeTalepNo, iadeUrunAdi, iadeUrunSatiri } from './iade-ortak'
import { hata, LISTE_UST_SINIRI, oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const IADE_OKUNAN_KOLONLAR = ['id', 'order_id', 'reason', 'description', 'status', 'created_at'] as const
/** INSERT yükünün anahtarları (user_id oturumdan). Durum ve yönetici alanları YOK. */
export const IADE_YAZILAN_KOLONLAR = ['user_id', 'order_id', 'reason', 'description'] as const

export type HesapIade = Pick<Tables<'venthub_returns'>, (typeof IADE_OKUNAN_KOLONLAR)[number]>

/**
 * İade talebinin girdisi. `kalem_id` ve `miktar` iade tablosuna AYRI kolon olarak yazılmaz (kolonlar ALT-410): servis kalemi okur, adı
 * ve miktarı açıklamanın başına "Ürün: <ad> × <miktar>" satırı olarak yazar (`iade-ortak.ts`). Durum, tutar, yönetici notu ve tenant
 * girdide YOKTUR; fazladan gelen alan yüke girmez.
 */
export interface IadeTalebiGirdisi {
  order_id: string
  reason: string
  description?: string | null
  /** Seçilen sipariş kaleminin kimliği (`venthub_order_items.id`); kalem `order_id` siparişine ait olmalıdır. */
  kalem_id: string
  /** İade edilecek adet: tam sayı, 1 ile kalemin adedi arasında. */
  miktar: number
}

/** Talep açma sonucu: servis birleşimi ya da "bu ürün için açık talep var" (mevcut talebin gösterim numarasıyla; `gecersiz_girdi` DEĞİL). */
export type IadeTalebiSonucu = HesapSonucu<{ iade: HesapIade }> | { tur: 'acik_talep_var'; no: string }

/**
 * Servisin kalem doğrulaması için okuduğu kolonlar (`venthub_order_items`): `siparis.ts` `SIPARIS_KALEM_OKUNAN_KOLONLAR` listesinin ALT KÜMESİ
 * (bağ testi `iade.sozlesme.test.ts`). Fiyat, SKU ve anlık görüntü alanları okunmaz. Dışa AÇILMAZ (modül yüzeyi testle sabit).
 */
const KALEM_OKUNAN_KOLONLAR = ['id', 'order_id', 'product_name', 'quantity'] as const

const SECIM = secim(IADE_OKUNAN_KOLONLAR)
const KALEM_SECIM = secim(KALEM_OKUNAN_KOLONLAR)

/** Kullanıcının iadeleri, en yeni önce. İade yoksa `iadeler` boş dizidir (hata değil). */
export async function iadeleriListele(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ iadeler: HesapIade[] }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  const yanit = await sorgula(
    supabase
      .from('venthub_returns')
      .select(SECIM)
      .eq('user_id', oturum.kullaniciId)
      .order('created_at', { ascending: false })
      .limit(LISTE_UST_SINIRI),
  )
  if (yanit.tur === 'hata') return yanit
  return { tur: 'tamam', iadeler: yanit.data ?? [] }
}

/**
 * İade talebi açar (durum DB varsayılanı 'requested'). Ürün ve miktar yalnız seçilen siparişin kalemiyle sınırlıdır ve SUNUCU TARAFINDA yeniden
 * doğrulanır (istemciye güvenilmez): miktar tam sayı ≥ 1 olmalı ve kalem adedini aşamaz; sipariş oturum sahibinin olmalı (açık `user_id` süzgeci);
 * kalem o siparişe ait olmalı. Biri tutmazsa ağa yazılmaz ve `gecersiz_girdi` döner. Sipariş kimliği, kalem kimliği ya da neden boşsa ağa HİÇ
 * çıkılmaz. Yük yalnız `user_id`, `order_id`, `reason`, `description`; açıklamanın başına "Ürün: <ad> × <miktar>" satırı yazılır (ad kalemden gelir,
 * istemcinin yolladığı ürün adına güvenilmez).
 */
export async function iadeTalebiOlustur(supabase: SupabaseClient<Database>, girdi: IadeTalebiGirdisi): Promise<IadeTalebiSonucu> {
  if (girdi.order_id.trim() === '' || girdi.reason.trim() === '' || girdi.kalem_id.trim() === '') return hata('gecersiz_girdi')
  if (!Number.isInteger(girdi.miktar) || girdi.miktar < 1) return hata('gecersiz_girdi')
  const kullaniciAciklamasi = girdi.description !== undefined && girdi.description !== null ? girdi.description.trim() : ''
  if (kullaniciAciklamasi.length > IADE_ACIKLAMA_UST_SINIRI) return hata('gecersiz_girdi')
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  // Sipariş oturum sahibinin mi? (INSERT politikası da şart koşar; burada açıkça ve ağa yazmadan önce.)
  const siparis = await sorgula(supabase.from('venthub_orders').select('id').eq('id', girdi.order_id).eq('user_id', oturum.kullaniciId).maybeSingle())
  if (siparis.tur === 'hata') return siparis
  if (siparis.data === null) return hata('gecersiz_girdi')
  // Kalem o siparişe ait mi ve adet yeter mi?
  // Sorgu önce değişkene alınır: `sorgula(...)` içinde satır içi kurulunca sonuç tipi `never`e düşüyor (tsc ölçtü).
  const kalemSorgusu = supabase.from('venthub_order_items').select(KALEM_SECIM).eq('id', girdi.kalem_id).eq('order_id', girdi.order_id).maybeSingle()
  const kalem = await sorgula(kalemSorgusu)
  if (kalem.tur === 'hata') return kalem
  if (kalem.data === null) return hata('gecersiz_girdi')
  if (!Number.isInteger(kalem.data.quantity) || girdi.miktar > kalem.data.quantity) return hata('gecersiz_girdi')
  // Aynı sipariş ve aynı ürün için AÇIK talep varsa ikinci talep açılmaz (yanıt kaybolup tekrar basma, çift sekme). Kalem kimliği kolonu yok (ALT-410):
  // eşleme açıklamanın "Ürün: ad × n" satırındaki ADLA yapılır. Açık = requested, approved, in_transit, received (ve bilinmeyen kod: "kalanı Açık");
  // refunded, rejected ve cancelled sonrası yeniden açılabilir. Bu denetim ASIL kapıdır; ekran yalnız düğmeyi kilitler. Not: denetim ile ekleme
  // arasında kilit yoktur (iki eşzamanlı istek ikisi de geçebilir); kesin çözüm DB tarafında kalem kolonu ve kısmi tekil indeks ister (ALT-410).
  const acikSorgusu = supabase.from('venthub_returns').select(SECIM).eq('user_id', oturum.kullaniciId).eq('order_id', girdi.order_id).limit(LISTE_UST_SINIRI)
  const mevcut = await sorgula(acikSorgusu)
  if (mevcut.tur === 'hata') return mevcut
  const ad = iadeUrunAdi(kalem.data.product_name)
  const acik = (mevcut.data ?? []).find((i) => iadeGrubu(i.status) === 'acik' && iadeAciklamasiniCoz(i.description).urun === ad)
  if (acik !== undefined) return { tur: 'acik_talep_var', no: iadeTalepNo(acik.id, acik.created_at) }
  const yuk: TablesInsert<'venthub_returns'> = {
    user_id: oturum.kullaniciId,
    order_id: girdi.order_id,
    reason: girdi.reason,
    description: iadeAciklamasi(iadeUrunSatiri(kalem.data.product_name, girdi.miktar), kullaniciAciklamasi),
  }
  const eklendi = await sorgula(supabase.from('venthub_returns').insert(yuk).select(SECIM).single())
  if (eklendi.tur === 'hata') return eklendi
  if (eklendi.data === null) return hata('veri_hatasi')
  return { tur: 'tamam', iade: eklendi.data }
}
