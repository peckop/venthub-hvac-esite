'use client'

import React from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { ApplicationTile } from '@/components/ds/home/ApplicationTile'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { UA_SAYFA_KABI_SINIFI, uaMetinKur, uaSayi } from './uygulama-alanlari-ortak'

/**
 * Uygulama alanları liste sayfası gövdesi (TSR-168, şartname UA-22…UA-43, UA-44…UA-59; prototip `templates/uygulama-alanlari/UygulamaAlanlari.dc.html`).
 * SAF SUNUM: veri okuma (mahal, bölüm, seri sayımı), adres (`rotaAdresi('uygulama', kod, dil)`), üst veri ve rota bağlama çağıranın (ÜRÜN).
 *
 * İstemci dosyasıdır (ölçü bağlamı `OlcuBaglam` okunur): sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle
 * (anahtarlar `UA_LISTE_ANAHTARLARI`) gelir. Karo sırası çağıranın verdiği sırayladır (prototipte J sırası; bina ve mekân ayrı gruplanmaz, başlık yok).
 *
 * UA-39 (OPS hükmü 22 Aralık: çalışan prototip esas): prototip telefonda karoyu masaüstü boyunda çizer (`mobil` göndermez); karo da öyle:
 * telefonda da simge kutusu 72, `min-height` 96 (eski "mobil satır" farkı kaldırıldı). Yan boşluk: sitenin mevcut sayfa kabı (`px-bosluk-16`), yeni değer yok.
 * Çizilmeyenler: teklif, sepet, fiyat (UA-38); boş değerde sayı satırı ve alt satır (K7).
 */

export interface UygulamaAlaniKaro {
  /** Mahal kodu (anahtar ve test kancası). */
  kimlik: string
  ad: string
  /** Mekânın bölüm adları, parça sırasıyla ve tekrarsız (serisi olmayan bölüm adı çağıran tarafından düşürülür). Alt satır " · " ile birleşir. */
  bolumler?: readonly string[]
  /** Tekil seri sayısı. İkisi de verilirse sayı satırı çizilir, biri eksikse çizilmez. */
  seriSayisi?: number
  /** O serilerin model toplamı. */
  modelSayisi?: number
  /** Simge adresi (`alanSimgesi(ilkParcaAlanKimligi)`); yoksa kutu çizilmez. */
  simge?: string | null
  /** Rota tablosundan adres (`rotaAdresi('uygulama', kod, dil)`); Sığınak için çağıranın seçtiği adres (UA-16, UA-148). */
  href: string
}

export interface UygulamaAlanlariGovdesiProps {
  dil: 'TR' | 'EN'
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  anasayfaHref: string
  /** Sözlük anahtarı → yazı (`UA_LISTE_ANAHTARLARI`); eksik anahtar `⟦anahtar⟧` çizilir. */
  metin: Readonly<Record<string, string>>
  /** SectionRail sözcükleri (`UA_SERIT_ANAHTARLARI`). */
  serit: Record<string, string>
  karolar: readonly UygulamaAlaniKaro[]
}

const KAP_STILI: React.CSSProperties = { width: '100%', minWidth: 0, margin: '0 auto' }
const IZGARA_STILI: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,320px),1fr))', gap: 'var(--bosluk-10)', alignItems: 'stretch' }

export function UygulamaAlanlariGovdesi({ dil, mobil: mobilProp, anasayfaHref, metin, serit, karolar }: UygulamaAlanlariGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const A = React.useMemo(() => uaMetinKur(metin), [metin])
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('ds.uygulama-alanlari') }]
  return (
    <main id="icerik" data-tur="uygulama-alanlari" className={UA_SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="mx-auto flex w-full max-w-icerik flex-col" style={{ gap: 'var(--bosluk-20)' }}>
        {/* 375'te +9 px üst boşluk (kabul turu A): telefonda şerit çizilmez (bölümsüz, geri yok) ama sarmalayıcı sütun boşluğunu tüketiyordu. */}
        {mobil ? null : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <SectionRail mobil={mobil} metin={serit} konum={konum} bolumler={[]} />
          </div>
        )}
        <div data-vh-ual="" data-mob={mobil ? '1' : '0'} lang={dil.toLowerCase()} className="flex flex-col" style={{ gap: 'var(--bosluk-20)', color: 'hsl(var(--text-strong))' }}>
          <section data-screen-label="Uygulama alanları" style={{ ...KAP_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)' }}>
            <PageTitle mobil={mobil} baslik={A('ds.uygulama-alanlari')} alt={A('ds.ua-liste-alt')} />
            <div style={IZGARA_STILI}>
              {karolar.map((k) => {
                const alt = (k.bolumler ?? []).filter(Boolean).join(' · ')
                // Boş kutu çizilmez (K7): seri ve model yoksa sayı satırı yok. EN tekil: yalnız 1 seri ve 1 model iken ayrı anahtar ("1 series · 1 model", kural 4).
                const sayi = k.seriSayisi !== undefined && k.modelSayisi !== undefined && k.seriSayisi > 0 && k.modelSayisi > 0
                  ? k.seriSayisi === 1 && k.modelSayisi === 1
                    ? A('ua.n-model-n-seri-1')
                    : A('ds.n-model-n-seri', { s: uaSayi(k.seriSayisi, dil), n: uaSayi(k.modelSayisi, dil) })
                  : undefined
                return <ApplicationTile key={k.kimlik} ad={k.ad} alt={alt || undefined} sayi={sayi} ikon={k.simge} href={k.href} mobil={false} /* UA-39 (OPS hükmü 22 Aralık: prototip esas): prototip telefonda da masaüstü karosu çizer (simge 72, karo ≥ 96) */ style={{ width: '100%', height: '100%' }} />
              })}
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
