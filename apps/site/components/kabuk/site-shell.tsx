import type { ReactNode } from 'react'
import { AtlaBaglantisi } from './atla-baglantisi'
import type { BantAyari } from './bant-menu'
import { BantTepsileri } from './bant-tepsiler'
import { BelgePenceresi } from './belge-pencere'
import { GeriArama } from './geri-arama'
import { KabukTost } from './kabuk-tost'
import { MenuDugmesi } from './menu-dugmesi'
import { KABUK_ANAHTARLARI, kabukMetni, type KabukMetni } from './metin'
import { OlcuKoku } from './olcu-koku'
import { SatinAlCubugu, SatinAlSaglayici } from './satin-al-kaydi'
import { SiteAltBant } from './site-alt-bant'
import { SiteUstBant } from './site-ust-bant'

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
  /**
   * Prototip görünümü (TSR-105 Dalga 1): verilirse başlık DS `ShellBand` + telefonda alt sekme çubuğu + tam ekran menü,
   * alt bilgi DS `ShellBand rol="footer"` olur. `marka` ve `menu` yuvaları bu modda kullanılmaz (logo ve menü `bant`tan
   * gelir); `dilSecici` alt bilgi satırında, `altBilgi` verilirse sütunların yerinde çizilir.
   */
  bant?: BantAyari
  /** ALT-375: sunucunun ilk çizimde telefon düzenini bilmesi (telefon varyantı `/trm`); verilmezse masaüstü. */
  ilkMobil?: boolean
}

/**
 * Vitrin kabuğu (plan §2.4): üst çubuk (marka, gezinme, dil seçici) · sayfa içeriği · alt bilgi. Sunucu bileşeni;
 * etkileşimli uçlar ayrı istemci dosyalarındadır (menu-dugmesi.tsx, olcu-koku.tsx). Kabuk `<main>` ÜRETMEZ: her sayfa kendi
 * `<main id="icerik">` öğesini verir (atla bağlantısı oraya gider); iki `main` landmark'ı erişilebilirlik hatasıdır.
 * `useSearchParams` kullanan uçlar kendi Suspense sınırıyla sarılır, kabuk sayfa kökünü sarmaz (kural 5).
 */
export function SiteShell({ children, metin, marka, menu, dilSecici, altBilgi, ekler, bant, ilkMobil }: SiteShellProps) {
  if (bant) {
    return (
      <OlcuKoku ilkMobil={ilkMobil === true}>
        <KabukTost metin={bant.metin}>
        <SatinAlSaglayici>
        <AtlaBaglantisi metin={metin} />
        <SiteUstBant bant={bant} />
        {/* Telefonda sabit alt sekme çubuğunun payı alt bilginin altındadır (site-alt-bant.tsx). */}
        {/* STS-132 (TASARIM ölçümü, Sepet boş 375: alt bilgi üstü +100): prototipte telefonda alt bilgi içeriği İZLER, artan boşluk alt bilginin ALTINDA kalır;
            masaüstünde ikisi de alt bilgiyi pencere dibine yaslar. Bu yüzden büyüme yalnız md ve üstünde (`max-md:flex-none`). */}
        <div className="flex flex-1 flex-col max-md:flex-none">{children}</div>
        <SiteAltBant
          bant={bant}
          icerik={altBilgi}
          dil={
            dilSecici ? (
              <div role="group" aria-label={kabukMetni(metin, KABUK_ANAHTARLARI.dilSecici)} className="flex items-center gap-grid">
                {dilSecici}
              </div>
            ) : undefined
          }
        />
        <SatinAlCubugu metin={bant.metin} />
        <BantTepsileri bant={bant} />
        <GeriArama metin={bant.metin} />
        <BelgePenceresi metin={bant.metin} />
        {ekler}
        </SatinAlSaglayici>
        </KabukTost>
      </OlcuKoku>
    )
  }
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
