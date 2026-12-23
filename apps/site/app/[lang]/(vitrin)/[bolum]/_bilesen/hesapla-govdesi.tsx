'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { SummaryCard } from '@/components/ds/form/SummaryCard'
import { TextField } from '@/components/ds/form/TextField'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Card } from '@/components/ds/surface/Card'
import { havaDebisi, pozitif, yerSecimi, type HesapVeri } from '@/lib/hesaplayici/hesap'
import { JetKarti, PerdeKarti } from './hesapla-arac'
import { HesaplaBasincKarti } from './hesapla-basinc'
import { metinKur, sorguluAdres, type HesaplaUrun } from './hesapla-ortak'
import { SeriSirada, type SeriSiradaProps } from './seri-sirada'

/**
 * Hesapla sayfası gövdesi (TSR-166, şartname HS-1…HS-98, HS-100, HS-102, HS-129…HS-133; prototip `templates/hesapla/Hesapla.dc.html`).
 * SAF SUNUM: veri okuma, ürün adı/görseli, adres ve rota bağlama çağıranın (ÜRÜN). Hesap `lib/hesaplayici/` (saf); burada yalnız girdi durumu ve gösterim.
 * Dört kart: Hava debisi · Basınç kaybı · Hava perdesi · Jet fan. Varsayılan girdilerle ilk çizimde (sunucu HTML'inde) sonuçlar vardır.
 *
 * İstemci dosyasıdır: sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle (anahtar listesi `HESAPLA_ANAHTARLARI`) gelir.
 * Çizilmeyenler (OPS kararı): hesap yazıları bölümü, `ds.bk-not`, eleman ve hat debisi notları, hız uzun uyarısı; "✓ Eklendi" geri bildirimi.
 */

export interface HesaplaGovdesiProps {
  dil: 'TR' | 'EN'
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  anasayfaHref: string
  /** Sözlük anahtarı → yazı (`HESAPLA_ANAHTARLARI`); eksik anahtar `⟦anahtar⟧` çizilir. */
  metin: Readonly<Record<string, string>>
  /** SectionRail sözcükleri (`tx.e_konumN`, `ds.konum-gizli-seviyeler`, `ds.bolumler`, `ds.diger-n`). */
  serit: Record<string, string>
  /** Model adı, fotoğrafı ve adresi, SKU'ya göre (perde ve jet fan öneri kartları; en çok 45 SKU). Bilinmeyen SKU, SKU olarak yazılır. */
  urunler: Readonly<Record<string, HesaplaUrun>>
  /** "Bu debiyle ürün bul": ürünler kökü adresi; `ihtD=<debi>` eklenir. */
  urunlerHref: string
  /** "Uygun fanları göster": ürün grubu adresi; `ihtD`, `ihtP` eklenir. Süzmeyi okumak Ürün'ün işidir (HS-143); o gelene kadar sorgu etkisizdir. */
  fanHref: string
  /** "Bu hatla teklif iste": teklif formu adresi; `ihtD`, `ihtP` eklenir (alıcı taraf Satış, HS-144). */
  teklifHref: string
  /**
   * Üretici verisi: sunucu tarafı `HESAP_VERISI`'ni (`lib/hesaplayici/veri.ts`) geçirir; JSON dosyası istemci içe alma kapanışına girmez
   * (sözlük sızıntı kapısı JSON çözemez). `null` verilirse öneri kartları "model verisi okunamadı" der (HS-106).
   */
  veri: HesapVeri | null
  /** Sayfa sonu "Sırada ne var" bandı (HS-100, HS-102); yoksa çizilmez. */
  sonraki?: SeriSiradaProps
}

/** `liste-bolumleri.tsx` sözlüğe ulaştığı için (INV-YENI-SITE-SOZLUK-3) sayfa kabı sınıfı burada yinelenir; değeri `SAYFA_KABI_SINIFI` ile aynı. */
const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page'
/**
 * Kap sitenin içerik sınırında durur (`--icerik-max`, 1440; diğer sayfaların `max-w-icerik` kabıyla aynı değer): prototipte Hesapla gövdesinin kendi genişlik
 * sınırı yoktur, kabuğun içerik kabını (yan dolgu + `--icerik-max`) doldurur. Önceki 1200 sınırı 1366'da kabı 1272 yerine 1200'e daraltıp x 40 yerine ~83'e iterdi.
 */
const KAP_STILI: React.CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }
const KART_IZGARASI: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))', gap: 'var(--bosluk-14)', alignItems: 'start' }

export function HesaplaGovdesi({ dil, mobil: mobilProp, anasayfaHref, metin, serit, urunler, urunlerHref, fanHref, teklifHref, veri, sonraki }: HesaplaGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const A = React.useMemo(() => metinKur(metin), [metin])
  const yer = yerSecimi(dil)
  const [alan, setAlan] = React.useState('20')
  const [yuk, setYuk] = React.useState('2.7')
  const [deg, setDeg] = React.useState('6')
  const { V, Q } = havaDebisi(alan, yuk, deg)
  /* HS-20: değer boş değilse ve sıfırdan büyük bir sayı değilse alanın altında hata */
  const hata = (deger: string, etiket: string): string | false =>
    deger.trim() !== '' && pozitif(deger) === null ? A('ds.hesapla-sifir', { alan: etiket.replace(/[?:]\s*$/, '') }) : false
  const etAlan = A('ds.hesapla-alan'), etYuk = A('ds.hesapla-yukseklik'), etDeg = A('ds.hesapla-degisim')
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('t.hesapla') }]
  return (
    <main id="icerik" data-tur="hesapla" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-20)' }}>
        {/* Şerit ile başlık arası prototipte `--kapak-ust` (içerik kabının üst dolgusu: masaüstü 20, telefon 10; SiteShell `data-vh-icerik`); sütun aralığı 20 kaldığı
            için telefonda fark geri alınır (SeriSerit ile aynı hesap). Altta "Sırada ne var?" bandına giden aralık masaüstünde 56 (sütun aralığı 20 + 36; prototipte bölüm
            üstü 3258, blok sonu 3202, URN-336 ölçümü); telefonda prototip değeri ölçülmediğinden 20 kalır. */}
        <div data-hesapla-serit="" style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--bosluk-20))' }}>
          <SectionRail mobil={mobil} metin={serit} konum={konum} bolumler={[]} />
        </div>
        <div data-vh-hesapla="" data-screen-label="Hesapla" lang={dil.toLowerCase()} className="flex flex-col" style={{ ...KAP_STILI, gap: 'var(--sayfa-ara)', color: 'hsl(var(--text-strong))' }}>
          <PageTitle mobil={mobil} baslik={A('t.hesapla')} alt={A('ds.hesapla-alt')} style={{ width: '100%' }} />
          <div style={KART_IZGARASI}>
            <Card>
              <PageTitle kart seviye={2} baslik={A('ds.hesapla-debi')} alt={A('ds.hesapla-debi-alt')} />
              <TextField etiket={etAlan} birim="m²" sayisal deger={alan} onDeger={setAlan} kaydirici={{ min: 5, max: 300, adim: 1 }} hata={hata(alan, etAlan)} />
              <TextField etiket={etYuk} birim="m" sayisal deger={yuk} onDeger={setYuk} kaydirici={{ min: 2, max: 6, adim: 0.1 }} hata={hata(yuk, etYuk)} />
              <TextField etiket={etDeg} birim="1/h" sayisal deger={deg} onDeger={setDeg} kaydirici={{ min: 1, max: 20, adim: 1 }} hata={hata(deg, etDeg)} />
              <SummaryCard
                dil={dil}
                ozet={{
                  baslik: A('ds.hesapla-sonuc'),
                  satirlar: [
                    { ad: A('ds.hesapla-hacim'), deger: V ? V.toLocaleString(yer, { maximumFractionDigits: 1 }) + ' m³' : '–' },
                    { ad: A('t.debi'), deger: Q ? Q.toLocaleString(yer) + ' m³/h' : '–' },
                  ],
                }}
              />
              <Button tur="cerceveli" tam disabled={!Q} href={sorguluAdres(urunlerHref, { ihtD: Q ? String(Q) : undefined })}>{A('ds.hesapla-bu-debiyle')}</Button>
            </Card>
          </div>
          <HesaplaBasincKarti A={A} dil={dil} Q={Q} fanHref={fanHref} teklifHref={teklifHref} />
          <div data-hesap-arac="" style={KART_IZGARASI}>
            <PerdeKarti A={A} dil={dil} veri={veri} urunler={urunler} />
            <JetKarti A={A} dil={dil} veri={veri} urunler={urunler} />
          </div>
        </div>
        {sonraki === undefined ? null : (
          <div style={mobil ? KAP_STILI : { ...KAP_STILI, marginTop: 'var(--bosluk-36)' }}>
            <SeriSirada {...sonraki} />
          </div>
        )}
      </div>
    </main>
  )
}
