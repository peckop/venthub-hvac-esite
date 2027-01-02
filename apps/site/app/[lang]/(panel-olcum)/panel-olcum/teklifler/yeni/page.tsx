import { notFound } from 'next/navigation'

import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { YeniTeklif } from '@/components/panel/teklifler/yeni-teklif'
import { dilMi } from '@/lib/dil'
import { olcumYeniTaslakAc, olcumYeniTaslakGuncelle, olcumYeniTaslakSurumu, olcumYeniUrunAra, olcumYeniYerleri, olcumYeniYetkilileri } from '@/lib/panel-olcum/teklif-yeni-eylem'
import { PANEL_OLCUM_KOKU, sayfaAdresi, tabanAdresi } from '@/lib/panel/adres'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'

/**
 * Panel ölçüm yolu › Yeni teklif (STS-169): üretim sayfasının AYNI bileşeni (`YeniTeklif`), sabit örnek veriyle. Kapı ilk iş (üretimde 404). Üretim kapısını, gerçek istemci fabrikasını ve
 * sunucu eylemini (`eylemler.ts`) İÇE ALMAZ; örnek veri kapıdan sonra dinamik içe alınır (üretim paketine girmez). Okuma zincirleri (ürün arama, yetkili, yer) örnek eylemlerle çalışır;
 * taslak açma verilmez (Kaydet devre dışı, hiçbir yazma çağrısı yok). `?kar=yok`: maliyet yetkisiz çağıran (Kâr özeti çizilmez); `?satis=1`: yönetici olmayan çağıran (sorumlu yalnız kendisi).
 */
export const dynamic = 'force-dynamic'

const ilk = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

export default async function PanelOlcumYeniTeklifSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { ORNEK_ACILAN_TASLAK, ORNEK_VERI } = await import('@/lib/panel-olcum/teklif-yeni-ornek')
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const arama = await searchParams
  const veri = { ...ORNEK_VERI, kullanici: { ...ORNEK_VERI.kullanici, yonetici: ilk(arama?.satis) !== '1', maliyetYetkisi: ilk(arama?.kar) !== 'yok' } }
  return <YeniTeklif metin={yeniTeklifMetniDilden(lang)} veri={veri} {...(ilk(arama?.id) === undefined ? {} : { acilis: ORNEK_ACILAN_TASLAK })} eylemler={{ urunAra: olcumYeniUrunAra, yetkilileri: olcumYeniYetkilileri, yerleri: olcumYeniYerleri, ...(ilk(arama?.kayit) === '1' ? { taslakAc: olcumYeniTaslakAc, taslakGuncelle: olcumYeniTaslakGuncelle, taslakSurumu: olcumYeniTaslakSurumu } : {}) }} listeAdresi={`${tabanAdresi(PANEL_OLCUM_KOKU, lang)}/teklifler`} cariAdresi={sayfaAdresi(lang, 'cariler', PANEL_OLCUM_KOKU)} simgeler={panelSimgeleri()} yerel={lang === 'tr' ? 'tr-TR' : 'en-US'} />
}
