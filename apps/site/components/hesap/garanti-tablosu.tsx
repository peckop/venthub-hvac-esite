import { Button } from '@/components/ds/button'
import type { Dil } from '@/lib/dil'

import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/**
 * "Garantili ürünlerim" tablosu ve boş durum varyantları (STS-58, IS-13, HT-23; prototip `HesapIadeServis.dc` GarantiliUrunlerim: `grBos`/`grBosYazi`/`grL`).
 *  - Dolu: Cihaz (ad · SKU) · Seri no · Sevk tarihi · Garanti bitişi · Kalan ("N gün" ya da "Doldu"; 60 günden azsa kırmızı vurgu) · "Servis talebi aç".
 *    Satırlar garanti bitişine göre artan sıralanır (prototip). Seri yoksa "–".
 *  - Boş: üç yazı varyantı (prototip `grBosYazi`): hesap müşteri kaydıyla eşleşmedi, eşleşti ama sevk edilmiş seri numaralı cihaz yok, oturumsuz.
 *
 * Garantinin veri kaynağı (satış ve stok kaydı: kesilmiş irsaliye ürünleri, seri, garanti bitişi) gelince bağlanır: bugün üretimde satır VERİLMEZ, bu yüzden
 * ekran hep boş durumdadır ve hiçbir tarih ya da cihaz uydurulmaz. Bileşen yalnız verilen satırı çizer.
 */

export interface GarantiSatiri {
  id: string
  ad: string
  sku: string
  seri: string | null
  /** Sevk tarihi (ISO). */
  sevk: string
  /** Garanti bitişi (YYYY-MM-DD). */
  bitis: string
}

/** Boş durum varyantı (prototip `grBosYazi`): `cari-yok` = hesap müşteri kaydıyla eşleşmedi; `bos` = eşleşti ama cihaz yok; `giris-yok` = oturumsuz. */
export type GarantiBosDurumu = 'cari-yok' | 'bos' | 'giris-yok'

/** Prototipteki eşik: bundan az gün kalan satır kırmızı vurgulanır (`k < 60`). */
export const GARANTI_UYARI_GUN = 60

const BOS_ANAHTAR: Record<GarantiBosDurumu, HesapAnahtari> = {
  'cari-yok': 'isv.gr-bos-cari',
  bos: 'isv.gr-bos',
  'giris-yok': 'isv.bos-giris',
}

/** Boş durum yazısının sözlük anahtarı. */
export function garantiBosAnahtari(durum: GarantiBosDurumu): HesapAnahtari {
  return BOS_ANAHTAR[durum]
}

/** Bugünden bitişe tam gün sayısı (prototip `gunFark`); bozuk tarihte `null`. Negatif = doldu. */
export function garantiKalanGun(bitis: string, bugun: string): number | null {
  const b = Date.parse(`${bitis}T00:00:00Z`)
  const t = Date.parse(`${bugun}T00:00:00Z`)
  if (Number.isNaN(b) || Number.isNaN(t)) return null
  return Math.round((b - t) / 86_400_000)
}

/** Bugünün Türkiye takvim günü (YYYY-MM-DD). */
export function bugunTarihi(an: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(an)
}

const HUCRE = { padding: 'var(--bosluk-4)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-body-small)', textAlign: 'left', verticalAlign: 'middle' } as const
const BASLIK = { padding: 'var(--bosluk-4)', background: 'hsl(var(--surface-subtle))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--text-strong))', textAlign: 'left', whiteSpace: 'nowrap' } as const

export function GarantiTablosu({
  m,
  dil,
  satirlar,
  bosDurum,
  bugun,
  onServis,
}: {
  m: (anahtar: HesapAnahtari) => string
  dil: Dil
  satirlar: readonly GarantiSatiri[]
  bosDurum: GarantiBosDurumu
  bugun: string
  /** "Servis talebi aç": servis panelini açar. */
  onServis: () => void
}) {
  if (satirlar.length === 0) {
    return <p style={{ margin: 0, padding: 'var(--bosluk-16) var(--bosluk-12)', fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{m(garantiBosAnahtari(bosDurum))}</p>
  }
  const sirali = satirlar.slice().sort((a, b) => a.bitis.localeCompare(b.bitis))
  return (
    <div style={{ overflowX: 'auto', minWidth: 0 }}>
      <table aria-label={m('isv.gr-liste')} style={{ width: '100%', borderCollapse: 'collapse', minWidth: 0 }}>
        <thead>
          <tr>
            <th scope="col" style={BASLIK}>{m('isv.gr-cihaz')}</th>
            <th scope="col" style={BASLIK}>{m('isv.gr-seri')}</th>
            <th scope="col" style={BASLIK}>{m('isv.gr-sevk')}</th>
            <th scope="col" style={BASLIK}>{m('isv.gr-bitis')}</th>
            <th scope="col" style={{ ...BASLIK, textAlign: 'right' }}>{m('isv.gr-kalan')}</th>
            <th scope="col" style={BASLIK}>
              <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{m('isv.gr-servis')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sirali.map((s) => {
            const kalan = garantiKalanGun(s.bitis, bugun)
            const az = kalan !== null && kalan < GARANTI_UYARI_GUN
            return (
              <tr key={s.id}>
                <td style={HUCRE}>
                  <strong>{s.ad}</strong>
                  {` · ${s.sku}`}
                </td>
                <td style={HUCRE}>{s.seri ?? '–'}</td>
                <td style={HUCRE}>{siparisTarihi(s.sevk, dil)}</td>
                <td style={HUCRE}>{siparisTarihi(`${s.bitis}T00:00:00Z`, dil)}</td>
                <td data-garanti-kalan={az ? 'az' : 'tamam'} style={{ ...HUCRE, textAlign: 'right', fontWeight: 700, color: az ? 'hsl(var(--durum-kirmizi))' : 'hsl(var(--accent-air-green))' }}>
                  {kalan === null ? '–' : kalan >= 0 ? m('isv.gr-gun').replace('{n}', String(kalan)) : m('isv.gr-doldu')}
                </td>
                <td style={HUCRE}>
                  <Button tur="ana" type="button" onClick={onServis}>
                    {m('isv.gr-servis')}
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
