'use client'

import { useRouter } from 'next/navigation'
import { useState, type CSSProperties } from 'react'
import { ALT_CUBUK_USTU, FloatingNav } from '@/components/ds/navigation/FloatingNav'

/**
 * AR-34: telefonda Filtrele düğmesinin alt kenarı. Kabuk alt yığının (alt sekme ya da satın alma çubuğu + kıyas tepsisi) yüksekliğini kökte
 * `--alt-yigin` (px) olarak yazar; düğme yığının 12 px üstünde durur. Alt çubuğun ortasındaki Teklif düğmesi çubuktan taşar, bu yüzden DS'in
 * alt çubuk üstü (`ALT_CUBUK_USTU`, 96) alt sınırdır: değişken yokken ya da yalnız alt çubuk varken konum eskisi gibi kalır.
 */
const ALT_YIGIN_USTU = `max(${ALT_CUBUK_USTU}px, calc(var(--alt-yigin, 0px) + var(--bosluk-12)))`
import { Chip } from '@/components/ds/surface/Chip'
import { Panel } from '@/components/ds/surface/Panel'

/**
 * Arama süzgeci (URN-203 AR-10..13, AR-34, AR-35): ürün türü ve marka çipleri + Temizle. Her çipin adresi sunucuda hesaplanır (`?q` korunur,
 * `tur`/`marka` yazılır, sayfa 1'e döner); tıklama yalnız o adrese gider, süzme sunucuda yapılır (liste ve sayaç sayfa yenilenince değişir).
 * Seçili çip `aria-pressed` + "✓" (DS `Chip`), sayısı 0 olan seçili olmayan çip `disabled`. Bir grupta 2'den az çip varsa panel çizilmez.
 *
 * İki yüzey, tek veri: `md` ve üstü satır içi panel (AR-10); `md` altı prototipteki gibi yüzen "Filtrele" düğmesi (`FloatingNav`, alt çubuğun
 * ve Teklif düğmesinin üstünde) ve alttan açılan `Panel` (AR-34/35: çip seçimi anında uygular, "Sonuçları göster (N)" kapatır).
 * Yüzey seçimi CSS ile yapılır (`hidden md:flex` / `md:hidden`): sunucu çıktısı iki yüzeyi de taşır, pencere genişliği için istemci ölçümü yok.
 */

export interface SuzgecCipi {
  deger: string
  ad: string
  sayi: number
  secili: boolean
  /** Bu çipe basınca gidilecek adres (seçiliyse seçimi kaldıran adres). */
  href: string
}

// AR-10: kap 1366'da prototiple aynı boyda: dolgu 16/18, başlık 17/600 (satır 1,3), her grup "etiket üstte, çipler altta" (aralık 8), gruplar arası 12.
const KUTU: CSSProperties = {
  flexDirection: 'column',
  gap: 'var(--bosluk-12)',
  padding: 'var(--bosluk-16) var(--bosluk-18)',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--bosluk-16)',
}
const GRUP: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }
const CIPLER: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }
const BASLIK_SATIRI: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }
/* URN-410: prototipte (Arama.dc satır 11) satır yüksekliği yazılı değil ("normal": 17 px başlık 21,7, 14 px etiket 17,5); 1,3 kapı 1,7 px uzatıyordu. */
const ETIKET: CSSProperties = { fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))' }
const SAYI: CSSProperties = { fontWeight: 400, fontVariantNumeric: 'tabular-nums' }
// AR-11: masaüstü Temizle düğmesi 98×48 (çip 77×36 idi): boy `--dugme-boy`, yan dolgu 24 (yazı 49 + 48 ≈ 97).
const TEMIZLE: CSSProperties = { height: 'var(--dugme-boy)', padding: '0 var(--bosluk-24)' }

export function FiltrePaneli({
  turler,
  markalar,
  temizleAdresi,
  sonucSayisi,
  metin,
}: {
  turler: readonly SuzgecCipi[]
  markalar: readonly SuzgecCipi[]
  /** Seçim varsa Temizle'nin adresi (yalnız `?q` kalır); yoksa `null` ve düğme çizilmez (AR-11). */
  temizleAdresi: string | null
  /** Geçerli sonuç sayısı (telefonda "Sonuçları göster (N)"). */
  sonucSayisi: number
  metin: Record<string, string>
}) {
  const yonlendirici = useRouter()
  const [acik, setAcik] = useState(false)
  // AR-10: panel yalnız bir grupta ≥2 çip varken anlamlıdır.
  if (turler.length < 2 && markalar.length < 2) return null
  const git = (href: string) => () => yonlendirici.push(href, { scroll: false })
  const secimSayisi = [...turler, ...markalar].filter((c) => c.secili).length
  const grup = (ad: string, cipler: readonly SuzgecCipi[]) =>
    cipler.length < 2 ? null : (
      <div role="group" aria-label={ad} style={GRUP}>
        <span style={ETIKET}>{ad}</span>
        <div style={CIPLER}>
          {cipler.map((c) => (
            <Chip key={c.deger} secili={c.secili} disabled={c.sayi === 0 && !c.secili} onClick={git(c.href)}>
              {c.ad} <span style={SAYI}>{c.sayi}</span>
            </Chip>
          ))}
        </div>
      </div>
    )
  return (
    <>
      <div role="group" aria-label={metin['ds.filtrele']} className="hidden md:flex" style={KUTU} data-arama-filtre="">
        <div style={BASLIK_SATIRI}>
          {/* Prototip `Arama.dc` (satır 18, 84): grup etiketi span; başlık ağacına h2 eklenmez. */}
          <span style={{ fontSize: 'var(--size-editorial)', fontWeight: 600 }}>{metin['ds.filtrele']}</span>
          {temizleAdresi === null ? null : (
            <Chip onClick={git(temizleAdresi)} style={TEMIZLE} data-arama-temizle="">
              {metin['t.temizle']}
            </Chip>
          )}
        </div>
        {grup(metin['ds.urun-turu'] ?? '', turler)}
        {grup(metin['t.marka'] ?? '', markalar)}
      </div>

      {/* `contents`: kap kutu üretmez; içindeki yüzen düğme ve panel konumludur, yüksekliği 0 olan kap sayfa sütununun 24 px aralığını boşuna eklemesin (AR, Tasarım 23 Aralık: kart y176). */}
      <div className="contents md:hidden" data-arama-filtre-mobil="">
        <FloatingNav onFiltrele={() => setAcik(true)} filtreSayisi={secimSayisi} metin={{ 'ds.filtrele': metin['ds.filtrele'] ?? null }} style={{ bottom: ALT_YIGIN_USTU }} />
        <Panel
          acik={acik}
          mobil
          sorma
          baslik={metin['ds.filtrele']}
          onKapat={() => setAcik(false)}
          metin={{ 't.kapat': metin['t.kapat'] ?? null, 't.vazgec': metin['t.vazgec'] ?? null }}
          eylemler={{
            ana: { ad: `${metin['t.sonuclari-goster'] ?? ''} (${sonucSayisi})`, onClick: () => setAcik(false) },
            ...(temizleAdresi === null ? {} : { ikincil: { ad: metin['t.temizle'] ?? '', onClick: git(temizleAdresi) } }),
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
            {grup(metin['ds.urun-turu'] ?? '', turler)}
            {grup(metin['t.marka'] ?? '', markalar)}
          </div>
        </Panel>
      </div>
    </>
  )
}
