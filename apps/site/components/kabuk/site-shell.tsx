import type { ReactNode } from 'react'
import { AtlaBaglantisi } from './atla-baglantisi'
import { MenuDugmesi } from './menu-dugmesi'
import { KABUK_ANAHTARLARI, kabukMetni, type KabukMetni } from './metin'

export interface SiteShellProps {
  children: ReactNode
  /** Kabuğun erişilebilir adları için sözlük parçası (bkz. metin.ts). Verilmezse anahtarlar görünür. */
  metin?: KabukMetni
  /** Üst çubuğun solu: marka/logo yeri (logo DS varlığından gelir, elle çizilmez). */
  marka?: ReactNode
  /** Ana gezinme içeriği (bağlantı listesi). Kabuk `<nav>` kapsayıcısını ve dar ekran düğmesini sağlar. */
  menu?: ReactNode
  /** Dil seçici yeri (üst çubuğun sağı). */
  dilSecici?: ReactNode
  /** Alt bilgi içeriği. Verilmezse alt bilgi çizilmez. */
  altBilgi?: ReactNode
  /** Sayfanın üstünde duran katmanlar: çerez bandı, sepet çekmecesi (Dalga 1). */
  ekler?: ReactNode
}

/**
 * Vitrin kabuğu (plan §2.4): üst çubuk (marka, gezinme, dil seçici) · sayfa içeriği · alt bilgi. Sunucu bileşeni;
 * etkileşimli tek uç ayrı istemci dosyasındadır (menu-dugmesi.tsx). Kabuk `<main>` ÜRETMEZ: her sayfa kendi
 * `<main id="icerik">` öğesini verir (atla bağlantısı oraya gider); iki `main` landmark'ı erişilebilirlik hatasıdır.
 * `useSearchParams` kullanan uçlar kendi Suspense sınırıyla sarılır, kabuk sayfa kökünü sarmaz (kural 5).
 */
export function SiteShell({ children, metin, marka, menu, dilSecici, altBilgi, ekler }: SiteShellProps) {
  return (
    <div data-kabuk="vitrin" className="flex min-h-screen flex-col bg-surface-page font-sans text-text-body">
      <AtlaBaglantisi metin={metin} />
      <header className="border-b border-border-hairline bg-surface-card">
        <div className="mx-auto flex w-full max-w-icerik flex-wrap items-center gap-grid px-page-mobile py-stack md:flex-nowrap md:px-page">
          {marka ? <div className="flex items-center">{marka}</div> : null}
          {menu ? (
            <MenuDugmesi etiket={kabukMetni(metin, KABUK_ANAHTARLARI.menu)}>
              <nav aria-label={kabukMetni(metin, KABUK_ANAHTARLARI.vitrinGezinme)}>{menu}</nav>
            </MenuDugmesi>
          ) : null}
          {dilSecici ? (
            <div role="group" aria-label={kabukMetni(metin, KABUK_ANAHTARLARI.dilSecici)} className="ml-auto flex items-center">
              {dilSecici}
            </div>
          ) : null}
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
      {altBilgi ? (
        <footer className="border-t border-border-hairline bg-primary-navy text-text-on-dark">
          <div className="mx-auto w-full max-w-icerik px-page-mobile py-block md:px-page">{altBilgi}</div>
        </footer>
      ) : null}
      {ekler}
    </div>
  )
}
