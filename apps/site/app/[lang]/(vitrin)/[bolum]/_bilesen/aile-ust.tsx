'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { TermText, type TermTextTerim } from '@/components/ds/content/TermText'
import { PageCover } from '@/components/ds/cover/PageCover'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import { AdMetni } from '@/components/ds/data/AdMetni'
import { ayracBagla, olcuBagla } from '@/components/ds/data/olcu'
import { modelleriAcVeGit } from './seri-olaylar'

/**
 * Seri ailesi (üst aile) sayfasının kapağı (URN-312, AL-14..26; prototip `Aile.dc.html` aile kipi, satır 21 ve 157-159). İstemci ucu yalnız
 * küçük resim durumu ve kaydırmalar için: ana fotoğraf en sessiz serinin, küçük resim her alt serinin; küçük resme basmak YALNIZ büyük fotoğrafı
 * değiştirir (seri AÇMAZ; canlı prototipte tıklanarak doğrulandı, AL B-2). Başlıkta üst etiket ("Vortice · Lineo serisi · 4 ürün"; "4" seri sayısıdır,
 * B-1), aile adı ve iddia; gövdede aile cümlesi, sayaçlar, düğmeler ve seri kartları. İddia, aile cümlesi, sayaç ve "Fan performansı ↓" /
 * "Katalog modu" yalnız verisi varken çizilir: boş `<p>`, "—" ya da devre dışı uydurma düğme yok (B-14).
 */

export interface AileUstSeri {
  ad: string
  /** Kapak kartının alt satırı: "200–2.590 m³/h · 37,9 dB(A)"; yoksa `null`. */
  kisa: string | null
  /** B-8: makale varsa `#seri-<id>` çapası, yoksa doğrudan seri sayfası (ölü çapa üretilmez). */
  href: string
  /** Kart görseli (prototip `imgK`, 64×52): serinin fotoğrafı; yoksa görselsiz kart. */
  foto?: { src: string }
}

export interface AileUstProps {
  dil: 'tr' | 'en'
  etiket: string
  ad: string
  iddia: string | null
  tanim: string | null
  fotolar: Array<{ src: string; ad: string; alt: string }>
  /** Açılışta seçili küçük resim (ana fotoğraf); fotoğraf yoksa -1. */
  anaIndis: number
  /** Değeri boş sayaç çizilmez (URN-339 madde 9; prototip `heroSay`: her sayaç yalnız veri varsa eklenir); hiçbiri dolu değilse ızgara da çizilmez. */
  sayaclar: Array<{ e: string; v: string | null }>
  seriler: AileUstSeri[]
  modellerDugmesi: string
  performansDugmesi: string | null
  katalogDugmesi: string | null
  /** Katalog modu girişi ve görüntüleyicisi (URN-324): gövde hazırlar; `null` = çizilmez, verilmezse `katalogDugmesi`'nin eski devre dışı düğmesi. */
  katalogKipi?: React.ReactNode
  /** Terim kutuları (TSR-217, prototip `Aile.dc.html:193`): sunucu bileşeni `terimListesi(dil, sözlük['ds.rehberde-oku'])` ile üretip geçirir. */
  terimler?: TermTextTerim[]
  metin: Record<string, string>
}

export function AileUst({ dil, etiket, ad, iddia, tanim, fotolar, anaIndis, sayaclar, seriler, modellerDugmesi, performansDugmesi, katalogDugmesi, katalogKipi, terimler, metin }: AileUstProps) {
  const mobil = React.useContext(OlcuBaglam)
  const dilKodu = dil === 'tr' ? 'TR' : 'EN'
  const doluSayaclar = sayaclar.flatMap((d) => (d.v === null || d.v.trim() === '' ? [] : [{ e: d.e, v: d.v }]))
  const [secili, setSecili] = React.useState(Math.max(0, anaIndis))
  const foto = fotolar[secili] ?? fotolar[0]
  const baslikIcerik = (
    <>
      <span style={{ display: 'block', fontSize: 'var(--size-caption)', fontWeight: 'var(--weight-overline)', color: 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', letterSpacing: 0, marginBottom: 'var(--bosluk-14)' }}>{etiket}</span>
      <span style={{ display: 'block', color: 'hsl(var(--primary-navy))', overflowWrap: 'anywhere' }}>{ad}</span>
      {iddia === null ? null : (
        <span data-aile-iddia="" style={{ display: 'block', marginTop: 'var(--bosluk-14)', fontWeight: 'var(--weight-baslik)', fontSize: 'var(--size-h2)', lineHeight: 1.2, letterSpacing: '-0.01em', color: 'hsl(var(--text-strong))' }}>
          {iddia}
        </span>
      )}
    </>
  )
  return (
    // Kapak + seri kartları TEK kap: sayfa akışının bölüm boşluğu (`--sayfa-ara`, 56) kapakla kartlar arasına girmez; kartlar kapaktan 16 px aşağıdadır (URN-370, prototip Aile.dc.html:21).
    <div data-aile-ust="" style={{ minWidth: 0 }}>
    <PageCover
      kutulu
      fotoCerceve={false}
      fotoBoy="seri"
      fotoTaraf="sag"
      baslikIcerik={baslikIcerik}
      {...(foto === undefined ? {} : { foto: { src: foto.src, alt: foto.alt } })}
      {...(fotolar.length > 1 ? { kucukler: { gorseller: fotolar.map((f) => f.src), secili, onSec: setSecili, adlar: fotolar.map((f) => f.alt) } } : {})}
      mobil={mobil}
      metin={metin}
      dil={dilKodu}
    >
      {/* URN-410 ek: prototip boş açıklamada da boş `<p>`yi akışta tutar (yükseklik 0, kapak sütun boşluğu 14 ayrı sayılır; CA ES 375 kapak -14). Boş paragraf yerine yüksekliksiz, erişilebilirlik ağacında görünmeyen bir yer tutucu aynı boşluğu verir. */}
      {tanim === null ? (
        <span aria-hidden="true" data-tanim-yok="" style={{ display: 'block', height: 0 }} />
      ) : (
        <p style={{ margin: 0, fontSize: 'var(--size-editorial)', lineHeight: 'var(--lh-editorial)', color: 'hsl(var(--text-strong))', maxWidth: '52ch', textWrap: 'pretty' }}>
          <TermText metin={tanim} dil={dilKodu} as="span" {...(terimler === undefined ? {} : { terimler })} />
        </p>
      )}
      {doluSayaclar.length === 0 ? null : (
        <div data-seri-sayilar="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-14)' /* URN-426b (2): kutu tabanı kolon-mini−6 (768 ve 375 düzeni), alt sınırı içerik (min-content); değer, kutudan en çok bosluk-12 taşar (bosluk-14 aralıkta kalır, çakışma yok); sığmayan seri ikinci satıra iner. Prototip 1366'da tek satır 60,1 px */ }}>
          {doluSayaclar.map((d) => (
            <div key={d.e} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', borderTop: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', paddingTop: 'var(--bosluk-8)', flex: '1 1 calc(var(--kolon-mini) - var(--bosluk-6))' }}>
              <b style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 'var(--size-h2)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', marginRight: 'calc(-1 * var(--bosluk-12))' }}>{d.v}</b>
              <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{d.e}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-10)' }}>
        {performansDugmesi === null ? null : (
          <Button
            tur="cerceveli"
            href="#k-performans"
            onClick={(e) => {
              e.preventDefault()
              bolumeKaydir('k-performans')
            }}
          >
            {performansDugmesi}
          </Button>
        )}
        <Button tur="cerceveli" onClick={() => modelleriAcVeGit(() => bolumeKaydir('k-modeller'))}>
          {modellerDugmesi}
        </Button>
        {/* Katalog modu (AL-23): tam sayfa görüntüleyici katalog sayfa görsellerine bağlıdır (KTL-213); o gelene kadar düğme devre dışıdır, yalnız ailenin içeriğinde katalog modu varsa çizilir. */}
        {/* URN-324: `katalogKipi` verilmişse (gövde, zemin görselleri hazırken) etkin giriş + görüntüleyici; `null` = çizilmez. Verilmemişse eski devre dışı düğme. */}
        {katalogKipi !== undefined ? (
          katalogKipi
        ) : katalogDugmesi === null ? null : (
          <Button tur="cerceveli" disabled>
            {katalogDugmesi}
          </Button>
        )}
      </div>
    </PageCover>
      {/* Seri bağlantı kartları (TSR-235, prototip Aile.dc.html:21): kapağın ALTINDA, kapaktan 16 px aşağıda; kart = küçük görsel (64×52) + ad + kısa metin + "↓" yuvarlağı, tek satırda 76 px, aralık 14. */}
      {seriler.length === 0 ? null : (
        <ul data-aile-seri-kartlari="" style={{ listStyle: 'none', padding: 0, margin: 'var(--bosluk-16) 0 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-dar)), 1fr))', gap: 'var(--bosluk-14)', position: 'relative' }}>
          {seriler.map((s) => (
            <li key={s.href} style={{ display: 'flex', minWidth: 0 }}>
              <a
                href={s.href}
                style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-14)', flex: 1, minWidth: 0, minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-12) var(--bosluk-16)', boxSizing: 'border-box', borderRadius: 'var(--bosluk-14)', background: 'hsl(var(--surface-card))', boxShadow: 'var(--shadow-kart-hover)', color: 'hsl(var(--text-strong))', textDecoration: 'none', fontFamily: 'var(--font-sans)' }}
              >
                {s.foto === undefined ? null : <MedyaImg src={s.foto.src} alt="" style={{ width: 64, height: 52, objectFit: 'contain', flex: 'none' }} />}
                <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                  <AdMetni as="b" ad={s.ad} style={{ fontSize: 'var(--size-body)' }} />
                  {s.kisa === null ? null : <small style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{olcuBagla(ayracBagla(s.kisa)) /* URN-422 (8, 17): ölçü+birim ve ayraç bağlı */}</small>}
                </span>
                <span aria-hidden="true" style={{ width: 34, height: 34, flex: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', color: 'hsl(var(--primary-navy))' }}>↓</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
