import { Suspense } from 'react'
import { belgeSimgesi } from '@/components/ds/varlik/belge/belge-simge'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import { BELGE_TURLERI } from '@/lib/belgeler/suzgec'
import { belgeAyari, belgeIstekAdresi, belgeKartlari, belgeDizini, type BelgeAyari } from '@/lib/belgeler/veri'
import type { Dil } from '@/lib/dil'
import { BelgelerAlani } from './belgeler-alani'
import { BelgelerSorgu } from './belgeler-sorgu'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from './liste-bolumleri'
import { MetinUst } from './metin-ust'

/** İndirme Merkezi alanının gösterdiği sözlük anahtarları (istemciye yalnız bunlar gider). */
const ANAHTARLAR = [
  'ds.belge-ara',
  'ds.belge-ara-ph',
  'ds.belge-ne',
  'ds.belge-talep-kisa',
  't.markalar',
  'ds.belge-suz',
  'ds.belge-n',
  'ds.belge-kaldir',
  'ds.belge-temizle',
  'ds.belge-katalog',
  'ds.belge-iste',
  'ds.belge-incele',
  'ds.belge-tur-bos',
  'ds.belge-tur-bos-m',
  'tx.e_esleYok',
  'ds.belge-yok',
  'ds.belge-goster',
  't.kapat',
  't.vazgec',
  ...BELGE_TURLERI.map((t) => t.ad),
] as const satisfies readonly SozlukAnahtari[]

/**
 * İndirme Merkezi (TSR-156): `/tr/belgeler`, `/en/documents`. Prototip `templates/belgeler/Belgeler.dc.html`, şartname BL-1..BL-49.
 * Başlık, konum ve alt metin sunucuda; süzgeç sütunu, kapak ızgarası ve boş durum istemci ucunda (`BelgelerAlani`). Veri: yükleyici
 * (KATALOG verisi, ÜRÜN yükleyicisi) bağlanana kadar prototipin 42 satırlık örnek dizini (`lib/belgeler/katalog-dizini.json`).
 * PDF kökü tanımlı değilken (`NEXT_PUBLIC_BELGE_PDF_KOKU`) 42 kartın HEPSİ çizilir ve "Belge iste" der; adres uydurulmaz (OPS 22 Aralık).
 * Statik sayfa: `?q=` yalnız `BelgelerSorgu` ucunda, kendi `Suspense`'inde okunur; yedek çıktı süzgeçsiz tüm kartlardır (arama motoru
 * ve JS'siz okur için de 42 kart HTML'dedir). Sayfa dalı ve `generateStaticParams` ÜRÜN'ündür (`[bolum]/page.tsx`).
 */
export function belgelerGovdesi(dil: Dil, secenek: { ham?: unknown; ayar?: BelgeAyari; markaLogolari?: Readonly<Record<string, string>> } = {}) {
  const s = sozluk(dil)
  const metin = Object.fromEntries(ANAHTARLAR.map((a) => [a, s[a]]))
  const simgeler = Object.fromEntries(BELGE_TURLERI.map((t) => [t.simge, belgeSimgesi(t.simge)]))
  const alan = {
    simgeler,
    kartlar: belgeKartlari(secenek.ham === undefined ? belgeDizini() : secenek.ham, dil, secenek.ayar ?? belgeAyari()),
    dil,
    metin,
    istek: belgeIstekAdresi(dil),
    markaLogolari: secenek.markaLogolari,
  }
  return (
    <main id="icerik" data-tur="belgeler" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={{ gap: 'var(--bosluk-24)', color: 'hsl(var(--text-strong))' }} lang={dil}>
        <MetinUst
          baslik={s['ds.belgeler']}
          alt={s['tx.e_belgeNot']}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['ds.belgeler'] }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        <Suspense fallback={<BelgelerAlani {...alan} />}>
          <BelgelerSorgu {...alan} />
        </Suspense>
      </div>
    </main>
  )
}
