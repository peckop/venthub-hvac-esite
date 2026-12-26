import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { googleEylemi, kayitEylemi } from '../_eylem-baglama'
import { googleAcikMi } from '../_oturum-isaretleri'
import { authMetni, sonrakiDeger } from '../_bilesen/auth-metin'
import { TekKartKabugu } from '../_bilesen/auth-parcalar'
import { GoogleDugmesi, GoogleKapaliDugmesi, KayitFormu } from '../_bilesen/giris-formlari'
import '../auth.css'

/**
 * Kayıt (STS-57; şartname GS-39..GS-47, bölüm B). `/tr/auth/register`, `/en/auth/register`. Ortalı tek kart: ad soyad, e-posta, şifre
 * (kural listesi sunucu kuralını söyler, yalnız alan odaktayken ya da yazılırken açılır), KVKK onay kutusu ve aydınlatma bağlantısı, "Hesap aç",
 * "Giriş yap · Kayıt ol" bölmeli seçici, "Hesap isteğe bağlıdır" cümlesi ve "Sipariş ya da talep takibi →" bağlantısı (STS-64, OPS kararı 23 Aralık:
 * prototipteki bütün parçalar). KVKK kutusu STS-57'de MEVZUAT metni gelmediği için konmamıştı; karar gereği şimdi HER durumda çizilir ve metni
 * prototipin bugünkü metnidir (tek anahtar `auth.kvkk-onay`, OPS-829'da değişebilir). Takip ve bayi kipleri çizilmez. Her istekte çizilir, noindex.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['hs.kayit'], robots: { index: false, follow: false } }
}

export default async function KayitRotasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<{ next?: string | string[] }>
}) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = (await searchParams) ?? {}
  const m = authMetni(lang)
  const next = sonrakiDeger(sorgu.next)
  return (
    <TekKartKabugu m={m} kirinti={[{ ad: m['tx.e_anasayfa'], href: `/${lang}` }, { ad: m['hs.baslik'] }]} etiket={m['hs.kayit']}>
      <KayitFormu
        m={m}
        eylem={kayitEylemi}
        adresler={{
          giris: rotaAdresi('sabit', 'giris', lang),
          // "Sipariş ya da talep takibi →" için ayrı rota kimliği yok (adres.json `sabit`): Hesabım'a gider (oturumsuzsa girişe yönlendirir).
          takip: rotaAdresi('sabit', 'hesap', lang),
          kvkk: rotaAdresi('sabit', 'yasal-kvkk', lang),
        }}
        google={googleAcikMi() ? <GoogleDugmesi m={m} eylem={googleEylemi} next={next} /> : <GoogleKapaliDugmesi m={m} />}
      />
    </TekKartKabugu>
  )
}
