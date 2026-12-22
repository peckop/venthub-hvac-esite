import { FAQ } from '@/components/ds/content/FAQ'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { grupIcerigi, type GrupIcerigi } from '@/lib/katalog/sayfa/grup'
import { GRUP_YUKLEYICILERI } from '@/lib/katalog/sayfa/grup-yukleyiciler'
import { modelListesiMetni, turBolumuMetni, ustMetni } from '@/lib/katalog/sayfa/grup-metin'
import { kokGruplari, modelSayisiHaritasi } from '@/lib/katalog/sayfa/icerik'
import { kategoriSeviyesi } from '@/lib/katalog/sayfa/kategori-seviye'
import { rotaAdresi } from '@/lib/rota'
import { agacVerisi, KategoriAgacli, type KategoriAgacVerisi } from './kategori-agacli'
import { GrupModelListesi } from './grup-model-listesi'
import { GrupTurleri } from './grup-turler'
import { GrupUst } from './grup-ust'
import { SayfaKabi } from './liste-bolumleri'

/**
 * Ürün grubu sayfası gövdesi (TSR-150, şartname GR-1..75'in URUN payı; prototip `templates/urun-grubu/UrunGrubu.dc.html`). Kategori sayfası
 * türüdür; grup (kök kategori) mu, tür (alt kategori) mi ayrımı `kategoriSeviyesi` ile yapılır, sayfa dosyası yalnız bu iki işlevi çağırır.
 *
 * Sıra (prototip): konum + başlık + tanım · [ürün bulucu] · ürün türleri (Liste / Kart) · [ilgili ürün türleri] · [hangi tür nerede] ·
 * sık sorulan sorular · tüm modeller. Köşeli bölümler bu dilimde YOKTUR: bulucu, koşul tablosu ve ara kademe başlıkları katalogda karşılığı
 * olmayan düzenleme verisine dayanır; "ilgili ürün türleri" (`katalog_kategori_baglanti`) için okuma yoktur (rapor: ORTAK DOSYA İSTEĞİ).
 * Kapsanmayan bölümün yeri boş bırakılır, uydurma veriyle doldurulmaz.
 *
 * Ertelenenler (GR kabul ölçümü, 21 Aralık): ürün bulucu (GR-31..41) ve "Hangi tür nerede kullanılır?" tablosu (GR-54..56): ertelendi,
 * Recep kararı; fark sayılmaz. "İlgili ürün türleri" (GR-52, 53) için `katalog_kategori_baglanti` okuması gerekir; yeni okuma bu
 * dilimin dışındadır, okuma yükleyicisi eklenince bölüm `GrupTurleri`nden sonra çizilir.
 */

export interface GrupSayfaVerisi {
  icerik: GrupIcerigi
  agac: KategoriAgacVerisi
}

/**
 * Adres bir ürün grubunun adresiyse sayfa verisi, değilse `null` (çağıran tür ya da genel kategori gövdesine düşer). Okumalar ürünler
 * kökü ve seri/model listesiyle ortak önbellekli yükleyicilerdir; okuma hatası fırlatılır (sayfa önbelleğe girmez).
 */
export async function grupSayfaVerisi(dil: Dil, slug: string, adres: string): Promise<GrupSayfaVerisi | null> {
  const y = GRUP_YUKLEYICILERI
  const [agac, sayimlar, seriler, markalar] = await Promise.all([y.kategoriAgaci(), y.modelSayilari(), y.seriler(), y.markalar()])
  if (kategoriSeviyesi(kokGruplari(agac, dil, modelSayisiHaritasi(sayimlar), seriler, markalar), adres) !== 'grup') return null
  const icerik = await grupIcerigi(slug, dil, y)
  if (icerik === null) return null
  return { icerik, agac: await agacVerisi(dil, adres) }
}

const doldur = (sablon: string, degerler: Record<string, string>): string => Object.entries(degerler).reduce((m, [a, d]) => m.split(`{${a}}`).join(d), sablon)

export function GrupGovdesi({ dil, veri }: { dil: Dil; veri: GrupSayfaVerisi }) {
  const { icerik: g, agac } = veri
  const s = sozluk(dil)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const altSatir = doldur(s['ds.n-tur-model'], { t: g.turSayisi.toLocaleString(yerel), n: g.modelSayisi.toLocaleString(yerel) })
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerAdi = s['tx.e_urunler']
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const modelMetni = modelListesiMetni(dil)
  const sutunlar = g.sutunlar.map((kod) => modelMetni[`kol.${kod}`] ?? '')
  return (
    <SayfaKabi tur="kategori">
      {/* GR-20 (TSR-154): ürün grubunda ağaç kayıtsız ziyaretçide AÇIK başlar (prototip 1366: ağaç 260, içerik 980, 4 sütun); daraltma cihazda saklanır */}
      <KategoriAgacli dil={dil} veri={agac} ilkDar={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
          <GrupUst
            dil={dil}
            ad={g.ad}
            altSatir={altSatir}
            tanim={g.tanim}
            {...(g.kapakFoto === undefined ? {} : { kapakFoto: g.kapakFoto })}
            konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: urunlerAdi, ...urunlerBag }, { ad: g.ad }]}
            geri={{ ad: urunlerAdi, ...urunlerBag }}
            metin={ustMetni(dil)}
          />
          <GrupTurleri dil={dil} baslik={s['ds.urun-turleri']} turler={g.turler} metin={turBolumuMetni(dil)} />
          {g.sss.length === 0 ? null : (
            <section id="k-sss" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
              <FAQ baslik={s['ds.sss-b']} sorular={g.sss} tekAcik dil={dil === 'tr' ? 'TR' : 'EN'} />
            </section>
          )}
          <GrupModelListesi
            dil={dil}
            baslik={s['t.tum-modeller-2']}
            modeller={g.modeller}
            sutunlar={sutunlar}
            turAdlari={g.turAdlari}
            turBasligi={s['ds.urun-turu']}
            markaBasligi={s['tx.e_marka']}
            metin={modelMetni}
          />
        </div>
      </KategoriAgacli>
    </SayfaKabi>
  )
}
