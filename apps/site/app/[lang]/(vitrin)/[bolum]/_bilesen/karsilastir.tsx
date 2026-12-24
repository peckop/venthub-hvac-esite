import { Suspense } from 'react'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { karsilastirAdresi } from '@/lib/katalog/sayfa/karsilastir'
import { rotaAdresi } from '@/lib/rota'
import { KarsilastirDurumu, KarsilastirUcu, type KarsilastirUcMetin } from './karsilastir-ucu'

/**
 * Karşılaştır sayfası (URN-270, TSR-165; şartname KS-1, KS-5…KS-7, KS-18…KS-21). Statik: `searchParams` sunucuda OKUNMAZ; `?skuler=` ve
 * kıyas deposu yalnız istemci ucunda (`KarsilastirUcu`), kendi `Suspense`'inde okunur (kural 5). Sunum Tasarım'ın `KarsilastirGovdesi`'sidir.
 * Üst veri (noindex) ve statik parametre `[bolum]/page.tsx`'te. Katman kipi (KS-22) kapsam dışı: kapat = geri/kıyas listesi.
 */
export function karsilastirGovdesi(dil: Dil) {
  const s = sozluk(dil)
  const metin: KarsilastirUcMetin = {
    govde: {
      baslikN: s['ds.kars-n-model'],
      baslik: s['t.karsilastirma'],
      alt: s['t.en-cok-4-model-ayni-kategoriden'],
      geriDon: s['t.geri-don'],
      secimiTemizle: s['t.secimi-temizle'],
      yalnizFark: s['ds.kars-yalniz-fark'],
      tumSatir: s['ds.kars-tum-satir'],
      farkYok: s['t.secilen-modellerin-kayitli-degerleri-ayni'],
      birModelDahaSecin: s['t.bir-model-daha-secin'],
      modelSecilmedi: s['t.karsilastirilacak-model-secilmedi'],
      bosMetin: s['t.model-satirlarindaki-kutuyu-isaretleyin-en-cok-4'],
      egriBaslik: s['t.debi-basinc-egrileri'],
      egriNot: s['t.egriler-uretici-verisidir-yalniz-kayitli-egrisi-'],
      egriXAd: s['t.debi-m-h-2'],
      egriYAd: s['t.basinc-pa'],
      anasayfa: s['tx.e_anasayfa'],
      serit: {
        'tx.e_konumN': s['tx.e_konumN'],
        'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
        'ds.bolumler': s['ds.bolumler'],
        'ds.diger-n': s['ds.diger-n'],
      },
    },
    yukleniyor: s['js.Yükleniyor'],
    hata: s['karsilastir.hata'],
    tekrar: s['tx.tekrar'],
    kaldir: s['t.kaldir'],
    seriGit: s['ss.seri-git'],
    oneriBaslik: s['ss.kiyas-oneri'],
    ekle: s['t.teklif-listesine-ekle'],
    listede: s['tx.e_listedeKN'],
    sirada: {
      baslik: s['ss.sirada'],
      basaDon: s['ss.basa-don'],
      ekleTekil: s['ss.listeye-ekle'],
      ekleCogul: s['ss.secilenleri-ekle'],
      altEkle: s['ss.alt-ekle'],
      urunler: s['ss.urunler'],
      altUrunler: s['ss.alt-urunler'],
    },
  }
  const dilB = dil === 'en' ? 'EN' : 'TR'
  const urunlerHref = rotaAdresi('kok', 'urunler', dil) ?? `/${dil}`
  return (
    <Suspense fallback={<KarsilastirDurumu dil={dilB} metin={metin} yukleniyor />}>
      <KarsilastirUcu
        dil={dil}
        metin={metin}
        adres={karsilastirAdresi(dil) ?? `/${dil}`}
        anasayfaHref={`/${dil}`}
        urunlereGit={{ etiket: `${s['t.urun-gruplarina-goz-atin']} →`, href: urunlerHref }}
      />
    </Suspense>
  )
}
