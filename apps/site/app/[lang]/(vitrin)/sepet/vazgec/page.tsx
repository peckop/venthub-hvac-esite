import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { vazgecMetniDilden } from '@/components/sepet/dilden-metin'
import { VazgecSayfasi } from '@/components/sepet/vazgec-sayfasi'
import { sozluk } from '@/i18n'
import { dilMi, dilParams } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * Sepetten vazgeç (STS-78, şartname SV-1..SV-11; bileşen URN-353): `/tr/sepet/vazgec`, `/en/cart/unsubscribe` (EN adres içeride bu klasöre yazılır,
 * `lib/rota/ic-yazim.ts`; rota kaydı `lib/rota/site-eki.ts`, geçici site eki). Sayfa noindex'tir, site haritasında yoktur ve kişiye özel veri taşımaz
 * (statik; `?t=` belirteci tarayıcıda okunur, sunucu görmez).
 *
 * ⛔ RIZA GERİ ÇEKME UCU BAĞLI DEĞİL: `geriCek` VERİLMEZ. Bu yüzden belirteçli istekte durum `henuz`dur ("Henüz açık değil", SV-12), belirteçsizde `yok`tur ("Bağlantı geçersiz" + izni Hesabım › Bilgilerim'den kaldırma yolu);
 * "hatırlatma e-postalarından çıkarıldınız" YAZILMAZ (yanlış beyan; KVKK rıza kaydı). Hatırlatma gönderimi ve veritabanı yazımı da açılmaz. Uç, rıza metni
 * ve sunucu doğrulaması (belirteç ↔ üye) MEVZUAT/ALTYAPI işidir (SV-5, SV-8, SV-9, SV-11); bağlanınca yalnız bu sayfa `geriCek` verir.
 */
export const revalidate = 86400

type Ozellikler = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: Ozellikler): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['svz.baslik'], robots: { index: false, follow: false } }
}

export default async function SepetVazgecRotasi({ params }: Ozellikler) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  return (
    <VazgecSayfasi
      dil={lang}
      metin={vazgecMetniDilden(lang)}
      adresler={{ anasayfa: `/${lang}`, hesap: rotaAdresi('sabit', 'hesap', lang) ?? `/${lang}` }}
    />
  )
}
