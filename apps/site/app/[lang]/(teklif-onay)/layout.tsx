import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { CerezBandi, SiteShell } from '@/components/kabuk'
import type { BantAyari } from '@/components/kabuk/bant-menu'
import { bantAyariDilden, cerezMetniDilden, kabukMetniDilden } from '@/components/kabuk/dilden-metin'
import { grupSimgeleriEkle } from '@/components/kabuk/grup-simge'
import { dilMi, dilParams } from '@/lib/dil'
import { menuGruplariYukle } from '@/lib/katalog/menu'
import { rotaAdresi } from '@/lib/rota/cozucu'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
// Kıyas paneli bu kabuktan da açılır (URN-447); istemci dosyası CSS içe alamaz, stil düzenden gelir: /tr/teklif/{no} doğrudan açılıp "Kıyasla"ya basılınca pencere stilsiz kalmaz.
import '../(vitrin)/[bolum]/_bilesen/karsilastir.css'

/**
 * Müşteri teklif onay rota grubu (`/tr/teklif/{no}`, `/en/quote/{no}`). v3 (STS-148, TO3-3, OPS kararı 6): sayfa VİTRİN KABUĞUNUN içindedir:
 * üst bant, menü, kırıntı, alt bilgi ve çerez bandı sitenin geri kalanıyla aynı `SiteShell`'den gelir, yeniden yazılmaz. (STS-92/132'nin
 * kabuksuz, portal başlıklı, yalnız telefon alt bilgili kurgusu ve `data-teklif-onay-zemin` zemini kalktı; prototipin `TeklifOnay` şablonu
 * `SiteShell` içinde çizilir.) Grup adı adrese girmez; adres, dil ve sayfa ayarları (`generateMetadata`, noindex) değişmez.
 * Kabuk kurgusu `(vitrin)/layout.tsx` ile aynıdır (rota grupları arası içe aktarma yok); dil `params`'tan gelir ve doğrulanır (geçersizse 404).
 */
export default async function TeklifOnayDuzeni({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang, mobil } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const dil = lang
  /* Menü okuması düşerse müşteri teklifinden edilmez (sayfa her istekte çizilir, force-dynamic): boş grup listesiyle devam edilir,
     menü düz "Ürünler" bağlantısı olur. Hata ayrıntısı (belirteçli adres dahil) günlüğe yazılmaz. */
  let gruplar: Awaited<ReturnType<typeof menuGruplariYukle>> = []
  try {
    gruplar = await menuGruplariYukle(dil)
  } catch {
    gruplar = []
  }
  const bant: BantAyari = { ...bantAyariDilden(dil), urunGruplari: grupSimgeleriEkle(gruplar) }
  const metin = kabukMetniDilden(dil)
  const cerez = { metin: cerezMetniDilden(dil), politikaHref: bant.adresler?.cerez }
  return (
    <TeklifKabugu
      dil={dil}
      adresler={{
        karsilastir: rotaAdresi('sabit', 'karsilastir', dil) ?? `/${dil}`,
        teklifIste: rotaAdresi('sabit', 'teklif-iste', dil) ?? `/${dil}`,
      }}
    >
      <SiteShell metin={metin} bant={bant} ilkMobil={mobil} ekler={<CerezBandi {...cerez} />}>
        {children}
      </SiteShell>
    </TeklifKabugu>
  )
}
