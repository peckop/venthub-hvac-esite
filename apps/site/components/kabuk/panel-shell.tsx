import type { ReactNode } from 'react'
import { AtlaBaglantisi } from './atla-baglantisi'
import { MenuDugmesi } from './menu-dugmesi'
import { KABUK_ANAHTARLARI, kabukMetni, type KabukMetni } from './metin'
import { PanelModulKabugu, type PanelModul } from './panel-modul'

interface IskeletYuvalari {
  modul?: undefined
  /** Üst çubuğun solu: marka/modül adı yeri. */
  marka?: ReactNode
  /**
   * ERP üst menüsü içeriği. Görünür modül listesi SUNUCUDA hesaplanıp buraya verilir (ERP cetveli kural 4.3);
   * kabuk istemciye tam liste taşımaz, yalnız verileni çizer.
   */
  menu?: ReactNode
  /** Üst çubuğun sağı: komut paleti, bildirim, tema yeri. */
  araclar?: ReactNode
  /** Kırıntı satırı yeri (üst çubuğun altı). */
  kirinti?: ReactNode
}

/** Modül menüsü verilince krom `ModuleShell`dir; iskelet yuvaları (marka, menü, araçlar, kırıntı) çizilmez, verilemez. */
interface ModulYuvalari {
  modul: PanelModul
  marka?: never
  menu?: never
  araclar?: never
  kirinti?: never
}

export type PanelShellProps = {
  children: ReactNode
  /** Kabuğun erişilebilir adları için sözlük parçası (bkz. metin.ts). Verilmezse anahtarlar görünür. */
  metin?: KabukMetni
} & (IskeletYuvalari | ModulYuvalari)

/**
 * Panel kabuğu (ERP, üst menülü; plan §2.4): krom tek yerde: üst menü, araçlar, kırıntı; altında sayfa içeriği.
 * Sunucu bileşeni; etkileşimli uçlar menu-dugmesi.tsx ve (modül menüsü verilince) panel-modul.tsx. Kabuk `<main>` ÜRETMEZ: her panel ekranı kendi
 * `<main id="icerik">` öğesini verir. Oturum ve rol kapısı rota düzenindedir (`panelKapisi`), kabuğa yalnız kapıdan
 * geçen istek ulaşır. Vitrin kabuğuna girmez; iki kabuk yalnız token ve DS bileşenlerini paylaşır.
 */
export function PanelShell({ children, metin, modul, marka, menu, araclar, kirinti }: PanelShellProps) {
  if (modul) {
    return (
      <div data-kabuk="panel" className="flex min-h-screen flex-col bg-surface-page font-sans text-text-body">
        <AtlaBaglantisi metin={metin} />
        <PanelModulKabugu modul={modul}>{children}</PanelModulKabugu>
      </div>
    )
  }
  return (
    <div data-kabuk="panel" className="flex min-h-screen flex-col bg-surface-page font-sans text-text-body">
      <AtlaBaglantisi metin={metin} />
      <header className="border-b border-border-hairline bg-surface-card">
        <div className="flex w-full flex-wrap items-center gap-grid px-page-mobile py-grid md:flex-nowrap md:px-card">
          {marka ? <div className="flex items-center">{marka}</div> : null}
          {menu ? (
            <MenuDugmesi etiket={kabukMetni(metin, KABUK_ANAHTARLARI.menu)}>
              <nav aria-label={kabukMetni(metin, KABUK_ANAHTARLARI.panelGezinme)}>{menu}</nav>
            </MenuDugmesi>
          ) : null}
          {araclar ? (
            <div role="group" aria-label={kabukMetni(metin, KABUK_ANAHTARLARI.panelAraclar)} className="ml-auto flex items-center gap-grid">
              {araclar}
            </div>
          ) : null}
        </div>
        {kirinti ? (
          <nav aria-label={kabukMetni(metin, KABUK_ANAHTARLARI.panelKirinti)} className="border-t border-border-row px-page-mobile py-tight md:px-card">
            {kirinti}
          </nav>
        ) : null}
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  )
}
