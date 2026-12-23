import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { sifreYenileEylemi } from '../_eylem-baglama'
import { KURTARMA_UCU_BAGLI, kurtarmaIsaretiVarMi } from '../_oturum-isaretleri'
import { authMetni, MARKA_LOGOSU } from '../_bilesen/auth-metin'
import { SifreYenileAkisi } from '../_bilesen/sifre-yenile-akisi'
import '../auth.css'

/**
 * Şifre yenile (STS-57; şartname GS-52..GS-64, bölüm C). `/tr/auth/reset-password`, `/en/auth/reset-password`. Hâl sunucuda
 * `kurtarmaIsaretiVarMi()` ile seçilir: işaret yoksa "bağlantının süresi dolmuş" hâli çizilir ve form HİÇ çizilmez; işaret varsa form,
 * gönderim sonucu `basari`/`suresi` ile değişir. Her istekte çizilir (çerez okur), noindex.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['sy.baslik'], robots: { index: false, follow: false } }
}

export default async function SifreYenileRotasi({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const formAcik = KURTARMA_UCU_BAGLI ? await kurtarmaIsaretiVarMi() : false
  return (
    <SifreYenileAkisi
      m={authMetni(lang)}
      eylem={sifreYenileEylemi}
      formAcik={formAcik}
      ucBagli={KURTARMA_UCU_BAGLI}
      logoSrc={MARKA_LOGOSU}
      adresler={{
        anasayfa: `/${lang}`,
        giris: rotaAdresi('sabit', 'giris', lang),
        unuttum: rotaAdresi('sabit', 'sifremi-unuttum', lang),
        destek: rotaAdresi('sabit', 'destek', lang),
      }}
    />
  )
}
