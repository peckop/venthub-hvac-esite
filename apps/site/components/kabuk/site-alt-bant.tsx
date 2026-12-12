import type { ReactNode } from 'react'
import { ShellBand } from '../ds/shell/ShellBand'
import { ALT_SUTUNLAR, YASAL, bantAdresi, bantMetni, type BantAyari, type BantBaglantisi } from './bant-menu'
import { CerezTetik } from './cerez-tetik'

const BAGLANTI = 'flex min-h-hedef items-center text-body-small text-text-on-dark-muted no-underline hover:text-text-on-dark'

/**
 * Vitrin alt bilgisi: DS `ShellBand rol="footer"` içine prototip sütunları (sunucu bileşeni). Telefonda çizilmez
 * (prototip: yasal ve yardım bağlantıları tam ekran menüdedir); gizleme CSS ile, sunucu çıktısı tektir.
 * `icerik` verilirse sütunların yerine geçer (`SiteShell altBilgi`).
 */
export function SiteAltBant({ bant, icerik, dil }: { bant: BantAyari; icerik?: ReactNode; dil?: ReactNode }) {
  const m = (anahtar: string) => bantMetni(bant, anahtar)
  const bag = (b: BantBaglantisi) => (
    <li key={b.kimlik}>
      <a href={bantAdresi(bant, b.kimlik)} className={BAGLANTI}>
        {/* "Tüm ürün ağacı →" alt bilgide oksuz yazılır (prototip). */}
        {m(b.anahtar).replace(/\s*→\s*$/, '')}
      </a>
    </li>
  )
  return (
    <div className="hidden md:block">
      <ShellBand rol="footer" logoSrc={bant.logoKoyu} logoHref={bant.adresler?.anasayfa}>
        {icerik ?? (
          <>
            <div className="grid grid-cols-4 gap-card">
              {ALT_SUTUNLAR.map((s) => (
                <div key={s.baslik}>
                  <p className="font-baslik text-body text-text-on-dark">{m(s.baslik)}</p>
                  <ul>{s.baglantilar.map(bag)}</ul>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-grid border-t border-border-hairline pt-stack">
              <ul className="flex flex-wrap items-center gap-grid">
                {YASAL.map(bag)}
                {bant.cerezTercihi ? (
                  <li>
                    <CerezTetik ad={m('f.cerezTercih')} />
                  </li>
                ) : null}
              </ul>
              {dil}
              <span className="text-caption text-text-on-dark-muted">{m('f.telif')}</span>
            </div>
          </>
        )}
      </ShellBand>
    </div>
  )
}
