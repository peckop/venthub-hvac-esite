import type { CSSProperties } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import { Chip } from '@/components/ds/surface/Chip'
import type { Dil } from '@/lib/dil'
import { gunYaz, kurYaz, spreadYaz } from '@/lib/panel/fiyatlar/kur'
import type { FiyatListesi, KurDegeri, KurOkuma, ListeOkuma } from '@/lib/panel/fiyatlar/tipler'
import { sayfaAdresi } from '@/lib/panel/adres'

import type { FiyatMetni } from './metin'

/**
 * Panel › Fiyatlar sayfasının sunucu bölümleri (URN-376; şartname FY-2, FY-3, FY-11 ve fiyat listeleri). Hepsi SALT OKUNUR:
 * yazma gerektiren öğe (yuvarlama seçimi, grup ekle, geri al) çizilir, devre dışıdır ve başlığında "Henüz açık değil" yazar.
 * Üç durum ayrı yazılır: kayıt yok (`pf.g-bos`), okunamadı (`liste.okunamadi`), yetkisiz (`liste.yetkisiz`); hata boş liste gibi gösterilmez.
 */

const SUTUN: CSSProperties ={ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }

interface Ortak {
  metin: FiyatMetni
}

function Durum({ durum, metin }: Ortak & { durum: 'yetkisiz' | 'olculemedi' }) {
  return <p role="alert">{durum === 'yetkisiz' ? metin['liste.yetkisiz'] : metin['liste.okunamadi']}</p>
}

function kaynakEtiketi(k: KurDegeri, metin: FiyatMetni): string {
  return k.kaynak === 'tcmb' ? (metin['pf.tcmb'] ?? '') : k.kaynak === 'elle' ? (metin['pf.elle'] ?? '') : ''
}

/** Sitede fiyat gösterimi bölümü: yuvarlama (devre dışı) + kur kartı (en yeni USD ve EUR kuru, tarih ve bayatlık uyarısı). */
export function KurBolumu({ kur, metin, dil }: Ortak & { kur: KurOkuma; dil: Dil }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  return (
    <section style={SUTUN} aria-label={metin['pf.kurallar']}>
      <SectionHeading baslik={metin['pf.kurallar']} />
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
          <div role="group" aria-label={metin['pf.yuvarla']} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
            <b>{metin['pf.yuvarla']}</b>
            {(['pf.y-yok', 'pf.y-tam', 'pf.y-90', 'pf.y-99'] as const).map((a) => (
              <Chip key={a} disabled title={HAD}>
                {metin[a]}
              </Chip>
            ))}
          </div>
          {kur.durum === 'tamam' ? (
            kur.kurlar.length === 0 ? (
              <p data-kur-yok="">{metin['pf.g-bos']}</p>
            ) : (
              <ul aria-label={metin['pf.kur-kaynak']} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-16) var(--bosluk-32)', margin: 0, padding: 0, listStyle: 'none' }}>
                {kur.kurlar.map((k) => {
                  const bayatMetni = (metin['pf.kur-bayat'] ?? '').split('{n}').join(String(k.gunFarki))
                  return (
                    <li key={k.para} data-kur={k.para} data-bayat={k.bayat ? '' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
                      <b>{(metin['pf.kur'] ?? '').split('{p}').join(k.para)}</b>
                      <span>{[kurYaz(k.kur, k.taban, dil), spreadYaz(k.spreadYuzde, dil)].filter((x): x is string => x !== null).join(' ')}</span>
                      <span>{[kaynakEtiketi(k, metin), `${metin['tk.kur-tarih'] ?? ''}: ${gunYaz(k.gun, dil)}`].filter((x) => x !== '').join(' · ')}</span>
                      {k.bayat && bayatMetni !== '' ? (
                        <Badge sinif="tehlike" role="alert">
                          {bayatMetni}
                        </Badge>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )
          ) : (
            <Durum durum={kur.durum} metin={metin} />
          )}
          <p style={{ margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-12)' }}>
            <span>{metin['pf.kur-git']}</span>
            <a href={sayfaAdresi(dil, 'mu-ayarlar')}>{metin['mua.git']}</a>
          </p>
        </div>
      </Card>
    </section>
  )
}

const DURUM_ANAHTARI: Readonly<Record<string, string>> = { yayinda: 'ic.d-yayinda', taslak: 'ic.d-taslak', arsiv: 'pu.d-arsiv' }

function gecerlilik(l: FiyatListesi, metin: FiyatMetni, dil: Dil): string {
  if (l.gecerliBas === null && l.gecerliBit === null) return '—'
  const bas = l.gecerliBas === null ? '—' : gunYaz(l.gecerliBas, dil)
  const bit = l.gecerliBit === null ? (metin['se.bitis-yok'] ?? '') : gunYaz(l.gecerliBit, dil)
  return `${bas} – ${bit}`
}

/** Fiyat listeleri: `katalog_fiyat_listesi` başlıkları. Tutar yok; para birimi kodu veriden olduğu gibi. */
export function ListelerBolumu({ listeler, metin, dil }: Ortak & { listeler: ListeOkuma; dil: Dil }) {
  return (
    <section style={SUTUN} aria-label={metin['hb.fl']}>
      <SectionHeading baslik={metin['hb.fl']} />
      {listeler.durum !== 'tamam' ? (
        <Durum durum={listeler.durum} metin={metin} />
      ) : listeler.listeler.length === 0 ? (
        <p data-liste-yok="">{metin['pf.g-bos']}</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'start' }}>
          <thead>
            <tr>
              {(['ds.kod', 'ca.grup', 'pf.para', 'tk.a-gecerlilik', 'pu.durum', 'st.c-kaynak'] as const).map((a) => (
                <th key={a} scope="col" style={{ textAlign: 'start' }}>
                  {metin[a]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {listeler.listeler.map((l) => (
              <tr key={l.id} data-liste={l.kod}>
                <th scope="row" style={{ textAlign: 'start' }}>
                  {l.kod}
                </th>
                <td>{l.segment ?? '—'}</td>
                <td>{l.paraBirimi}</td>
                <td>{gecerlilik(l, metin, dil)}</td>
                <td>{[l.aktif ? metin['st.r-aktif'] : metin['ca.pasif'], Object.hasOwn(DURUM_ANAHTARI, l.durum) ? metin[DURUM_ANAHTARI[l.durum] ?? ''] : l.durum].filter((x) => x !== undefined && x !== '').join(' · ')}</td>
                <td>{l.kaynak ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Müşteri grupları (FY-3): grup kaydı için tablo yok (şartname E-6); bölüm açıklamasıyla yerinde, "Grup ekle" devre dışı. */
export function GruplarBolumu({ metin }: Ortak) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  return (
    <section style={SUTUN} aria-label={metin['pf.gruplar']}>
      <SectionHeading baslik={metin['pf.gruplar']} />
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <p style={{ margin: 0 }}>{metin['pf.grup-alt']}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
            <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
              {metin['pf.grup-ekle']}
            </Button>
            <span>{HAD}</span>
          </div>
        </div>
      </Card>
    </section>
  )
}

/** Değişiklik geçmişi (FY-11): geçmiş kaydı için tablo yok (şartname E-7); "Henüz kayıt yok" DEMEZ (kayıt var olabilir, okunamıyor): "Henüz açık değil". */
export function GecmisBolumu({ metin }: Ortak) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  return (
    <section style={SUTUN} aria-label={metin['pf.gecmis']}>
      <SectionHeading baslik={metin['pf.gecmis']} />
      <p style={{ margin: 0 }}>{metin['pf.gecmis-alt']}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['pf.geri-al']}
        </Button>
        <span>{HAD}</span>
      </div>
    </section>
  )
}
