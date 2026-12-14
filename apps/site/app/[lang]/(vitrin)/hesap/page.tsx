import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import { HesapSayfasi } from '@/components/hesap/hesap-sayfasi'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { adresleriListele } from '@/lib/hesap/adres'
import { faturaProfilleriniListele } from '@/lib/hesap/fatura-profili'
import { rotaAdresi } from '@/lib/rota'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import {
  adresKaydetEylemi,
  adresSilEylemi,
  adresVarsayilanYapEylemi,
  faturaProfiliKaydetEylemi,
  faturaProfiliSilEylemi,
  faturaProfiliVarsayilanYapEylemi,
} from './eylemler'

/**
 * Hesabım (STS-27): adres defteri ve fatura bilgisi. Rota grubu (vitrin): müşteri sayfasıdır, SiteShell altında; panel grubu
 * rol kapısı ister ve `user` rolü panelsizdir (`lib/yetki`, plan §2.10). Adres: rota tablosunda `hesap` (`/tr/hesap`, `/en/account`;
 * eski `/account/addresses` ve `/account/invoices` bu kökü 308'ler, alt sayfa YOK: bölümler tek sayfadadır, `lib/yonlendirme/harita.ts`).
 *
 * Her istekte çizilir (`force-dynamic`): sayfa oturumlu ve kişiseldir, statik önbelleğe ya da paylaşılan önbelleğe girmemeli.
 * Oturum çerezden okunur (`cookies()` sayfayı zaten dinamik yapar; vitrinin statik render yolu bu sayfaya ait değildir, plan §2.10)
 * ve sayfa noindex'tir (rota tablosu `noindex: true`).
 *
 * Oturum yoksa 404 DEĞİL, giriş yönlendirmeli mesaj (panel kapısından farkı: müşteri sayfasına gelen ziyaretçiye yol gösterilir).
 * Okuma servisleri DI'lıdır (ilk parametre sunucu istemcisi); iki okuma paralel koşar, her bölüm kendi sonucuyla çizilir.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['hs.baslik-giris'], robots: { index: false, follow: false } }
}

export default async function HesapRotasi({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const [adresler, profiller] = await Promise.all([adresleriListele(supabase), faturaProfilleriniListele(supabase)])
  return (
    <HesapSayfasi
      metin={hesapMetniDilden(lang)}
      adresler={adresler}
      profiller={profiller}
      girisHref={rotaAdresi('sabit', 'giris', lang)}
      hesapHref={rotaAdresi('sabit', 'hesap', lang)}
      adresEylemleri={{ kaydet: adresKaydetEylemi, sil: adresSilEylemi, varsayilanYap: adresVarsayilanYapEylemi }}
      faturaEylemleri={{ kaydet: faturaProfiliKaydetEylemi, sil: faturaProfiliSilEylemi, varsayilanYap: faturaProfiliVarsayilanYapEylemi }}
    />
  )
}
