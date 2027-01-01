'use client'

import { Component, lazy, Suspense, useState, type ComponentType, type LazyExoticComponent, type MouseEvent, type ReactNode } from 'react'
import { Button } from '../ds/button/Button'
import { Panel } from '../ds/surface/Panel'
import type { BantAyari } from './bant-menu'
import type { KiyasPaneliIcerikProps } from './kiyas-paneli-icerik'

/**
 * Kıyas paneli (URN-327, KP-8…KP-17): kıyas tepsisindeki "Kıyasla" sayfanın ÜSTÜNDE sağdan kayan paneli açar, adres değişmez. Çerçeve DS `Panel`dir
 * (perde, Esc, ✕, Tab tuzağı, kapanınca açan düğmeye dönüş); içerik kıyas sayfasının aynı gövdesidir (`kiyas-paneli-icerik.tsx`) ve ancak panel
 * açılınca yüklenir (`lazy`): kapalıyken sayfanın JS yüküne girmez. Suspense sınırı yalnız bu uçtadır, sayfayı sarmaz (kural 5).
 *
 * Genişlik (KP-9): boşken ve 1 modelde 520 (Tasarım: prototipte kodda 560 yazar, çizilen `--cekmece-gen` 520); 2+ modelde 48 + 160 + model × 220 (2 → 648, 3 → 868, 4 → 1088). Telefonda `Panel` alttan açılır; 2+ modelde alt çubuk
 * YALNIZ "Temizle" + "Kapat" (KP-19; `Panel.eylemler` ikincil düğmeye "Vazgeç" de eklediği için çubuk `altBolum`dadır). Açılışta odak panelin kendisine
 * geçer (prototip), kapanınca "Kıyasla" düğmesine döner (KP-16, yeni sitede bilinçli ayrılış). Panel içindeki her bağlantı paneli kapatır (adres aynı
 * sayfaya gitse de). Parça yüklenemezse hata sınırı iletiyi ve "Yeniden dene"yi çizer; sayfa ayakta kalır.
 */
const parcayiYukle = () => import('./kiyas-paneli-icerik')

export interface KiyasPaneliProps {
  bant: BantAyari
  mobil: boolean
  /** Kıyas listesindeki model sayısı: başlık ve genişlik buradan (liste ve tepsi aynı depodan). */
  adet: number
  /** Esc, perde, ✕ ve alt çubuk "Kapat". Kıyas listesi ve tepsi KORUNUR (KP-17). */
  onKapat: () => void
  /** Listeyi boşaltır ve paneli kapatır (alt çubuk "Temizle"). */
  onTemizle: () => void
}

export const kiyasPaneliGenisligi = (adet: number): number => (adet >= 2 ? 48 + 160 + adet * 220 : 520)

/** Parça yüklenemezse (ağ yok, yeni yayından sonra eski sekme) sayfa hata ekranına düşmesin: panelde kısa ileti. */
class ParcaHataSiniri extends Component<{ children: ReactNode; ileti: string; tekrar: string; onTekrar: () => void }, { hata: boolean }> {
  override state = { hata: false }
  static getDerivedStateFromError(): { hata: boolean } {
    return { hata: true }
  }
  override render(): ReactNode {
    if (!this.state.hata) return this.props.children
    return (
      <div role="alert" className="flex flex-col" style={{ gap: 'var(--bosluk-12)', fontSize: 'var(--size-body-small)' }}>
        <span>{this.props.ileti}</span>
        <div>
          <Button tur="cerceveli" onClick={this.props.onTekrar}>
            {this.props.tekrar}
          </Button>
        </div>
      </div>
    )
  }
}

function PanelIcerigi({ bant, mobil, onKapat }: { bant: BantAyari; mobil: boolean; onKapat: () => void }) {
  const m = bant.metin
  // "Yeniden dene": yeni `lazy` yeni içe aktarma demektir (başarısız söz önbellekte kalmaz); sınır `key` ile sıfırlanır.
  const [deneme, setDeneme] = useState<{ n: number; Icerik: LazyExoticComponent<ComponentType<KiyasPaneliIcerikProps>> }>(() => ({ n: 0, Icerik: lazy(parcayiYukle) }))
  const Icerik = deneme.Icerik
  return (
    <ParcaHataSiniri
      key={deneme.n}
      ileti={m['karsilastir.hata'] ?? ''}
      tekrar={m['tx.tekrar'] ?? ''}
      onTekrar={() => setDeneme((d) => ({ n: d.n + 1, Icerik: lazy(parcayiYukle) }))}
    >
      <Suspense
        fallback={
          <span role="status" style={{ fontSize: 'var(--size-body-small)' }}>
            {m['js.Yükleniyor'] ?? ''}
          </span>
        }
      >
        <Icerik bant={bant} mobil={mobil} onKapat={onKapat} />
      </Suspense>
    </ParcaHataSiniri>
  )
}

export function KiyasPaneli({ bant, mobil, adet, onKapat, onTemizle }: KiyasPaneliProps) {
  const m = bant.metin
  const baslik = adet >= 2 ? (m['ds.kars-n-model'] ?? '').split('{n}').join(String(adet)) : (m['t.karsilastirma'] ?? '')
  // Panel içi bağlantıya basmak HER durumda paneli kapatır (adres bulunulan sayfa olsa da yol değişmez); yeni sekme/pencere istekleri hariç.
  const baglantiTiki = (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    const baglanti = e.target instanceof Element ? e.target.closest('a[href]') : null
    // Büyük çizimin "yeni sekmede aç" bağlantısı sayfadan ayrılmaz: panel açık kalır.
    if (baglanti !== null && baglanti.getAttribute('target') !== '_blank') onKapat()
  }
  return (
    <Panel
      acik
      // Paneldeki debi ve basınç kutusu kaydedilen bir form değildir: kapatırken "yazdıklarınız silinir" sorusu sorulmaz (URN-447).
      sorma
      mobil={mobil}
      genislik={kiyasPaneliGenisligi(adet)}
      baslik={baslik}
      alt={m['t.en-cok-4-model-ayni-kategoriden'] ?? ''}
      metin={m}
      onKapat={onKapat}
      {...(mobil && adet >= 2
        ? {
            altBolum: (
              // K-L3: prototipte (Karsilastir.dc.html:112) iki düğme alt alta, tam genişlik, 48 px (375'te 343x48); DS `Panel` mobil eylem kalıbı da alt alta.
              <div data-kiyas-alt-cubuk="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                <Button tur="cerceveli" tam onClick={onKapat} style={{ minHeight: 'var(--bosluk-48)' }}>
                  {m['js.Kapat'] ?? ''}
                </Button>
                <Button tur="sade" tam onClick={onTemizle} style={{ minHeight: 'var(--bosluk-48)' }}>
                  {m['js.Temizle'] ?? ''}
                </Button>
              </div>
            ),
          }
        : {})}
    >
      <div onClickCapture={baglantiTiki}>
        <PanelIcerigi bant={bant} mobil={mobil} onKapat={onKapat} />
      </div>
    </Panel>
  )
}
