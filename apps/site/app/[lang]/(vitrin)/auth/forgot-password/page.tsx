import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { sifremiUnuttumEylemi } from '../_eylem-baglama'
import { authMetni, MARKA_LOGOSU } from '../_bilesen/auth-metin'
import { IkiSutunKabugu } from '../_bilesen/auth-parcalar'
import { SifremiUnuttumFormu } from '../_bilesen/giris-formlari'
import '../auth.css'

/**
 * Şifremi unuttum (STS-57; ALT-371 düzeltme 6, K6). `/tr/auth/forgot-password`, `/en/auth/forgot-password`: e-posta formu, her zaman aynı
 * ileti, e-posta ekranda yankılanmaz. Giriş ile aynı iki sütunlu çerçeve; marka sütununda şifre yenileme adımları, 1. adım (bağlantı) etkin.
 * Her istekte çizilir, noindex.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['gr.unuttum'], robots: { index: false, follow: false } }
}

export default async function SifremiUnuttumRotasi({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const m = authMetni(lang)
  const giris = rotaAdresi('sabit', 'giris', lang)
  return (
    <IkiSutunKabugu
      m={m}
      logoSrc={MARKA_LOGOSU}
      adimlar={[
        { baslik: m['sy.a1-b'], aciklama: m['sy.a1-a'] },
        { baslik: m['sy.a2-b'], aciklama: m['sy.a2-a'] },
        { baslik: m['sy.a3-b'], aciklama: m['sy.a3-a'] },
      ]}
      aktif={0}
      kirinti={[{ ad: m['tx.e_anasayfa'], href: `/${lang}` }, { ad: m['gr.baslik'], href: giris }, { ad: m['gr.unuttum'] }]}
      etiket={m['gr.unuttum']}
    >
      <SifremiUnuttumFormu m={m} eylem={sifremiUnuttumEylemi} adresler={{ giris }} />
    </IkiSutunKabugu>
  )
}
