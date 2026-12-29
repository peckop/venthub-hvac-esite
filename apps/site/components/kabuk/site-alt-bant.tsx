import type { ReactNode } from 'react'
import { BasaDon } from '../ds/shell/BasaDon'
import { ShellBand } from '../ds/shell/ShellBand'
import { ALT_SUTUNLAR, YASAL, bantAdresi, bantBaglantilari, bantMetni, type BantAyari, type BantBaglantisi } from './bant-menu'
import { CerezTetik, type CerezTetikGorunumu } from './cerez-tetik'

/** Görünen satır 32 px (prototip); basma alanı görünmez katmanla 44 px (`vurus`). */
const MASAUSTU_BAGLANTI = 'relative flex min-h-bosluk-32 items-center py-bosluk-2 text-text-on-dark-muted no-underline hover:text-text-on-dark'
/* Prototip satır yükseklikleri (SiteShell `lnk` 1.35, sütun başlığı 1.3); token yok, bileşen DS'teki gibi sayı yazar. */
const BAGLANTI_SATIRI = { lineHeight: 1.35 } as const
const BASLIK_SATIRI = { lineHeight: 1.3 } as const
/** Prototip marka açıklaması: küçük gövde yazısı, satır 1,55, en çok 30 karakter. */
const ACIKLAMA_SATIRI = { fontSize: 'var(--size-body-small)', lineHeight: 1.55, maxWidth: '30ch' } as const
/**
 * Telefon alt bilgisi satır yükseklikleri (kabul turu D2, 375): prototipte marka satırı 20,8 px (16 px yazı × 1,3), telif satırı 21,8 px
 * (15 px yazı × 1,45); yeni sitede ikisi de devralınan normal satırdı (20 + 20), alt bilgi toplam 2,6 px kısaydı.
 */
const TELEFON_MARKA_SATIRI = { lineHeight: 1.3 } as const
const TELEFON_TELIF_SATIRI = { lineHeight: 1.45 } as const
/** Prototip `dilEl`: eşit aralıklı yazı, etkin dilde 1 px alt çizgi. */
const DIL_BAGLANTI = 'inline-flex min-h-hedef min-w-hedef items-center justify-center border-b px-bosluk-6 font-mono text-caption font-semibold no-underline'
const DIL_HARF = { letterSpacing: '0.06em' } as const
const TELEFON_BAGLANTI = 'inline-flex min-h-hedef items-center text-text-on-dark underline underline-offset-4'
const vurus = <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-hedef -translate-y-1/2" />

/** Telefonda alt bilgi yuvarlak karttır (prototip); alt boşluk sabit sekme çubuğunun payıdır. */
const TELEFON_KART = 'mx-bosluk-16 mb-bosluk-96 mt-bosluk-32 rounded-kart md:m-0 md:rounded-none'
/** Sabit alt sekme çubuğu OLMAYAN sayfalarda (müşteri teklif onay sayfası, STS-132) alttaki 96 px pay yoktur; prototip sayfa alt dolgusu 14. */
const TELEFON_KART_SEKMESIZ = 'mx-bosluk-16 mb-bosluk-14 mt-bosluk-32 rounded-kart md:m-0 md:rounded-none'

/** S8: telefon ya da e-posta verisi yokken görünen yazı (uydurma numara yazılmaz). */
const DEGER_YOK = '—'

/** Marka adı (özel ad, çevrilmez): logo dosyası verilmediğinde yazıyla. */
const MARKA = 'VentHub'

/**
 * Vitrin alt bilgisi: DS `ShellBand rol="footer"` içinde iki yerleşim (sunucu bileşeni; seçimi CSS yapar, sunucu çıktısı
 * tektir). Telefon (prototip): marka adı, iletişim (yalnız veri varsa), yasal bağlantılar + "Çerez tercihleri", ©.
 * Masaüstü: marka sütunu (logo, tanıtım, TR/EN) + dört sütun, altta yasal satır. `icerik` verilirse ikisinin yerine geçer
 * (`SiteShell altBilgi`). Adresi olmayan bağlantı ve boş sütun çizilmez. Masaüstünde "Başa dön" düğmesi de buradadır.
 */
export function SiteAltBant({ bant, icerik, dil, sekmeCubugu = true }: { bant: BantAyari; icerik?: ReactNode; dil?: ReactNode; sekmeCubugu?: boolean }) {
  const m = (anahtar: string) => bantMetni(bant, anahtar)
  const anasayfa = bantAdresi(bant, 'anasayfa')
  const yasal = bantBaglantilari(bant, YASAL)
  const tel = bant.iletisim?.tel
  const eposta = bant.iletisim?.eposta
  const whatsapp = bant.iletisim?.whatsapp
  // Prototip (kabul turu A, altbilgi): iletişim satırları YALNIZ telefon yerleşiminde çizilir (1366'da prototipte yok). Değer firma ayarından gelir
  // (uydurulmaz). S8: değer yokken öğe görünür kalır, değer yerine "—" yazılır (bağlantı adı etiket olur: "Telefon"); WhatsApp'ın görünen yazısı
  // prototipte de adıdır. Adres yoksa İletişim sayfasına gider; o da yoksa satır çizilmez.
  const iletisimSayfasi = bantAdresi(bant, 'iletisim')
  const satir = (gorunen: string | undefined, etiket: string, href: string | undefined, yeni: boolean): { ad: string; etiket: string | undefined; href: string; yeni: boolean }[] => {
    const hedef = href ?? iletisimSayfasi
    return hedef ? [{ ad: gorunen ?? DEGER_YOK, etiket: gorunen === undefined ? etiket : undefined, href: hedef, yeni: href !== undefined && yeni }] : []
  }
  const iletisim = [
    ...satir(tel, m('js.Telefon'), tel ? `tel:${tel.replace(/\s/g, '')}` : undefined, false),
    ...satir(eposta, m('js.E-posta'), eposta ? `mailto:${eposta}` : undefined, false),
    ...satir('WhatsApp', 'WhatsApp', whatsapp ? `https://wa.me/${whatsapp}` : undefined, true),
  ]
  /** İletişim bloğu (yalnız telefon yerleşimi). */
  const iletisimBlogu = () =>
    iletisim.length === 0 ? null : (
      <nav aria-label={m('f.iletisim')} data-alt-iletisim="telefon">
        <ul className="flex flex-wrap gap-x-bosluk-16">
          {iletisim.map((b) => (
            <li key={`${b.etiket ?? b.ad}|${b.href}`}>
              <a
                href={b.href}
                className={TELEFON_BAGLANTI}
                {...(b.etiket === undefined ? {} : { 'aria-label': b.etiket })}
                {...(b.yeni ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {b.ad}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    )
  const cerez = (gorunum: CerezTetikGorunumu) =>
    bant.cerezTercihi ? (
      <li className="flex">
        <CerezTetik ad={m('f.cerezTercih')} gorunum={gorunum} />
      </li>
    ) : null
  const sutun = (liste: readonly BantBaglantisi[]) =>
    bantBaglantilari(bant, liste).map((b) => (
      <li key={b.kimlik}>
        <a href={b.href} className={MASAUSTU_BAGLANTI} style={BAGLANTI_SATIRI}>
          {vurus}
          {/* "Tüm ürün ağacı →" alt bilgide oksuz yazılır (prototip). */}
          {b.ad.replace(/\s*→\s*$/, '')}
        </a>
      </li>
    ))
  const marka = bant.logoKoyu ? (
    <img src={bant.logoKoyu} alt={MARKA} width={102} height={28} />
  ) : (
    <span className="font-baslik text-body font-semibold text-text-on-dark">{MARKA}</span>
  )

  return (
    <>
      {/* 0, `undefined` değil: sunucudan istemci bileşenine geçerken `undefined` anahtar düşüyor ve dolgu iki kez uygulanıyor. */}
      <ShellBand rol="footer" style={{ padding: 0 }} className={sekmeCubugu ? TELEFON_KART : TELEFON_KART_SEKMESIZ}>
        {icerik ? (
          <div className="px-bosluk-16 py-bosluk-20 md:px-page md:py-bosluk-34">{icerik}</div>
        ) : (
          <>
            <div data-alt="telefon" className="flex flex-col gap-bosluk-12 px-bosluk-16 py-bosluk-20 md:hidden">
              <p className="font-baslik text-body font-semibold" style={TELEFON_MARKA_SATIRI}>{MARKA}</p>
              {iletisimBlogu()}
              {/* `nav` değil adlı liste: tam ekran menüde de "Yasal" gezinmesi var (landmark adı tekrar etmesin). */}
              <ul aria-label={m('ds.yasal')} className="flex flex-wrap gap-x-bosluk-16">
                {yasal.map((b) => (
                  <li key={b.kimlik}>
                    <a href={b.href} className={TELEFON_BAGLANTI}>
                      {b.ad}
                    </a>
                  </li>
                ))}
                {cerez('telefon')}
              </ul>
              <p className="text-text-on-dark-muted" style={TELEFON_TELIF_SATIRI}>{m('f.telif')}</p>
            </div>
            <div data-alt="masaustu" className="hidden md:block">
              <div className="mx-auto flex w-full max-w-icerik flex-col gap-bosluk-24 px-page py-bosluk-34">
                {/* Prototip (bundle.js 51774, 52238-52248): tablette (768–1179) marka bloğu tam genişlikte üstte, dört bağlantı sütunu tek satır
                    (aralık 24/24); masaüstünde (≥ 1180) marka sütunu dört bağlantı sütunundan 1,4 kat geniştir (prototip 307 / 219), aralık 24/40. */}
                <div className="grid grid-cols-4 gap-x-bosluk-24 gap-y-bosluk-24 masaustu:grid-cols-alt-bant masaustu:gap-x-bosluk-40">
                  <div className="col-span-4 flex flex-col items-start gap-bosluk-12 pr-bosluk-12 masaustu:col-auto">
                    {anasayfa ? (
                      <a href={anasayfa} className="relative flex items-center text-text-on-dark no-underline">
                        {vurus}
                        {marka}
                      </a>
                    ) : (
                      marka
                    )}
                    {/* Prototip: küçük gövde yazısı, satır 1,55, en çok 30 karakter genişliği (3 satır, 69,7 px). */}
                    <p className="text-text-on-dark-muted" style={ACIKLAMA_SATIRI}>
                      {m(bant.kip === 'satis' ? 'f.aciklamaS' : 'f.aciklamaT')}
                    </p>
                    {dil ?? (
                      <div role="group" aria-label={m('js.Dil')} className="-ml-bosluk-6 flex gap-bosluk-4">
                        {(['TR', 'EN'] as const).map((d) => (
                          <a
                            key={d}
                            href={`/${d.toLowerCase()}`}
                            lang={d.toLowerCase()}
                            aria-current={d === bant.dil ? 'true' : undefined}
                            className={`${DIL_BAGLANTI} ${d === bant.dil ? 'border-b-text-on-dark text-text-on-dark' : 'border-b-transparent text-text-on-dark-muted'}`}
                            style={DIL_HARF}
                          >
                            {d}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  {ALT_SUTUNLAR.filter((s) => bantBaglantilari(bant, s.baglantilar).length > 0).map((s) => (
                    <div key={s.baslik} className="flex flex-col gap-bosluk-2">
                      <p className="pb-bosluk-6 font-semibold text-text-on-dark" style={BASLIK_SATIRI}>
                        {m(s.baslik)}
                      </p>
                      <ul className="flex flex-col gap-bosluk-2">{sutun(s.baglantilar)}</ul>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-grid border-t border-surface-dark-inset pt-bosluk-14 text-caption">
                  <ul className="flex flex-wrap items-center gap-x-bosluk-20">
                    {sutun(YASAL)}
                    {cerez('masaustu')}
                  </ul>
                  <span className="text-text-on-dark-muted">{m('f.telif')}</span>
                </div>
                {/* URN-200 (prototip: yasal satırın altında yeni sekmede açılan sosyal bağlantılar): kayıt yoksa HİÇBİR ŞEY çizilmez; bağlantılar `lib/katalog/sosyal` süzgecinden (yalnız https) geçmiştir. */}
                {bant.sosyal && bant.sosyal.length > 0 ? (
                  <nav data-ds-sosyal="" aria-label={m('ds.sosyal')} className="flex flex-wrap items-center gap-x-bosluk-24 gap-y-bosluk-8 text-caption">
                    {bant.sosyal.map((x) => (
                      <a key={x.k + x.href} href={x.href} target="_blank" rel="noopener noreferrer" data-sosyal={x.k} className="text-text-on-dark-muted underline underline-offset-4">
                        {x.ad} {'\u2197'}
                        <span className="sr-only"> ({m('ds.yeni-sekme')})</span>
                      </a>
                    ))}
                  </nav>
                ) : null}
              </div>
            </div>
          </>
        )}
      </ShellBand>
      <div className="hidden md:block">
        <BasaDon metin={bant.metin} />
      </div>
    </>
  )
}
