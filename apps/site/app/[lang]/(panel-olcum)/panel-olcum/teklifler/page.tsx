import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'
import { TekliflerGovdesi } from '../../../(panel)/panel/teklifler/govde'
import { olcumSorumluAdaylari, olcumSorumluAta } from '@/lib/panel-olcum/teklif-sorumlu-eylem'

/**
 * Panel ölçüm yolu › Teklifler (STS-141): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404). Üretim kapısını (`panelKapisi`),
 * gerçek istemci fabrikasını ve sunucu eylemini (`eylemler.ts`) İÇE ALMAZ: okuma sonucu örnek ham satırların üretimle AYNI çözücüsünden gelir (`olcum-ornek.ts`, kapıdan sonra
 * dinamik içe alınır, üretim paketine girmez); `csvEylemi` verilmez, CSV ve Yeni teklif düğmeleri çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 * `?n=60` (yalnız bu yol; 13..500, ötesi 500'e iner, geçersiz değer yok sayılır) 12 temel kaydı döngüyle üretilmiş kayıtlarla n'e tamamlar (sayfalama ölçümü). `?bos=1` "Henüz teklif yok" hâlini verir; `?zor=1` varsayılan 12 teklifin ardına zor kayıtlar ekler (uzun ad, boş tutar, süresi geçmiş, eksi kâr); `?hz=`, `?tarih=`, `?kaynak=site` üretimdeki gibi çalışır. Görünüm (Tablo/Kart/Pano) adresle açılmaz: prototipte de görünüm tarayıcı deposundan gelir.
 * Prototip ölçümü için örnek veri sorumlu doludur ve `olcum` ayarı (Onay bekliyor "0 / Bekleyen yok"; Benim kayıtlardan sayılır, STS-159 F5) verilir; üretim gövdesi bunları vermez.
 */
export const dynamic = 'force-dynamic'

/** `?sorumlu=yok` (yalnız bu yol): "Sorumlu değiştir" yetkisiz hâli (toplu işlem HİÇ çizilmez, prototip yetkisiz hâli); varsayılan yetkili ve ÖRNEK kişi listesiyle açık (yazmaz, `eylemler.ts`). */
/** `?olcum=yok` (yalnız bu yol): `olcum` ayarı verilmez, gövde gerçek /panel rotası gibi çizilir (Onay bekliyor ve Benim "–"). Varsayılan değişmez. */
const ilkDeger = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

export default async function PanelOlcumTekliflerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { OLCUM_SIMDI, olcumAdedi, olcumOkumasi } = await import('@/lib/panel/teklifler/olcum-ornek')
  const adresSorgusu = await searchParams
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(olcumSorgusu(adresSorgusu).bos, true, olcumSorgusu(adresSorgusu).zor, olcumAdedi(adresSorgusu?.n) ?? undefined)), lang, sorgu: teklifSorgusu(adresSorgusu), simdi: OLCUM_SIMDI, taban: PANEL_OLCUM_KOKU, sorumlu: { degistirebilir: Promise.resolve(ilkDeger(adresSorgusu?.sorumlu) !== 'yok'), adaylariGetir: olcumSorumluAdaylari, ata: olcumSorumluAta }, ...(ilkDeger(adresSorgusu?.olcum) === 'yok' ? {} : { olcum: {} }) })
}
