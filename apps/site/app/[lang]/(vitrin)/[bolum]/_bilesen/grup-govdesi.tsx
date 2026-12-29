import type { KatalogBaglantisi } from '@/components/ds/content/otoBaglanti'
import { FAQ } from '@/components/ds/content/FAQ'
import type { MobileTreeDugum } from '@/components/ds/navigation/MobileTree'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { grupIcerigi, type GrupIcerigi } from '@/lib/katalog/sayfa/grup'
import { GRUP_YUKLEYICILERI } from '@/lib/katalog/sayfa/grup-yukleyiciler'
import { bulucuPaketi, kosulSatirlari, type GrupBulucuPaketi } from '@/lib/katalog/sayfa/grup-bulucu'
import { bulucuMetni, modelListesiMetni, turBolumuMetni, ustMetni } from '@/lib/katalog/sayfa/grup-metin'
import { kokGruplari, modelSayisiHaritasi } from '@/lib/katalog/sayfa/icerik'
import { kategoriSeviyesi } from '@/lib/katalog/sayfa/kategori-seviye'
import { koleksiyonVerisi, konumYoluVerisi } from '@/lib/katalog/sayfa/yapisal-veri'
import { rotaAdresi } from '@/lib/rota'
import { agacVerisi, KategoriAgacli, type KategoriAgacVerisi } from './kategori-agacli'
import { GrupBulucuTurleri } from './grup-bulucu'
import { GrupIlgili } from './grup-ilgili'
import { GrupModelListesi } from './grup-model-listesi'
import { GrupTablo } from './grup-tablo'
import { GrupTurleri } from './grup-turler'
import { GrupSerit, GrupUst } from './grup-ust'
import { SayfaKabi } from './liste-bolumleri'
import { YapisalVeri } from './yapisal-veri'

/**
 * Ürün grubu sayfası gövdesi (TSR-150, şartname GR-1..75'in URUN payı; prototip `templates/urun-grubu/UrunGrubu.dc.html`). Kategori sayfası
 * türüdür; grup (kök kategori) mu, tür (alt kategori) mi ayrımı `kategoriSeviyesi` ile yapılır, sayfa dosyası yalnız bu iki işlevi çağırır.
 *
 * Sıra (prototip): konum + başlık + tanım · [ürün bulucu] · ürün türleri (Liste / Kart) · [ilgili ürün türleri] · [hangi tür nerede] ·
 * sık sorulan sorular · tüm modeller. Köşeli bölümler koşulludur: ürün bulucu (GR-31..41) ve "Hangi tür nerede kullanılır?" tablosu
 * (GR-54..56) URN-258'den beri `grup-bulucu-veri.ts` taslak verisiyle çizilir (katalogda karşılığı yok; eşleşen iş ≥2 / satır ≥2 değilse
 * bölüm yoktur, uydurma doldurma yok). "İlgili ürün türleri" (GR-52, 53, URN-281) türler bölümünden sonra çizilir; bağlantılar rota tohumundan
 * gelir (`grup-baglanti-tohum.ts`; `katalog_kategori_baglanti` anon okumaya açık değil), bağlantısı olmayan grupta bölüm yoktur.
 */

export interface GrupSayfaVerisi {
  icerik: GrupIcerigi
  agac: KategoriAgacVerisi
  /** Ürün bulucu paketi (URN-258); bulucu yoksa `null`. */
  bulucu: GrupBulucuPaketi | null
  /** Sayfanın kanonik adresi (yapısal verinin `url` ve konum yolu son halkası; URN-349). */
  adres: string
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
  // Süzülemeyen hızlı seçimin hedefi rota tablosundan; çözülemezse ürünler kökü (düğme sessiz kalmaz). Dört hedefin tabloda olduğu testle sabit.
  const yedek = rotaAdresi('kok', 'urunler', dil)
  const bulucu = bulucuPaketi(icerik, await y.bulucuVerisi(), dil, (tur, kimlik) => rotaAdresi(tur, kimlik, dil) ?? yedek)
  return { icerik, agac: await agacVerisi(dil, adres), bulucu, adres }
}

const doldur = (sablon: string, degerler: Record<string, string>): string => Object.entries(degerler).reduce((m, [a, d]) => m.split(`{${a}}`).join(d), sablon)

/**
 * SSS cevaplarındaki katalog adlarının bağlantıları (URN-189 / TSR-308; prototip `FAQ` + `VHKatalog.adBaglanti`): ağaçtaki grup, tür ve seri adları
 * (adres düğümün kendi `href`'inden, elle yazılmaz). Prototipteki gibi en az 4 harfli adlar ve ilk eşleşen kazanır; "Ürünler" kökü ve model düğümü
 * alınmaz (her "ürünler" sözcüğünü bağlardı). Adresi olmayan düğüm bağlanmaz. Bulunulan sayfa FAQ'a `haric` olarak verilir, kendine bağlanmaz.
 */
export function katalogBaglantilari(dugumler: readonly MobileTreeDugum[]): KatalogBaglantisi[] {
  const goruldu = new Set<string>()
  const cikti: KatalogBaglantisi[] = []
  const gez = (liste: readonly MobileTreeDugum[]) => {
    for (const d of liste) {
      const ad = d.ad.trim()
      const anahtar = ad.toLocaleLowerCase('tr')
      if (d.href !== undefined && d.seviye !== 'urunler' && d.seviye !== 'model' && ad.length >= 4 && !goruldu.has(anahtar)) {
        goruldu.add(anahtar)
        cikti.push({ id: d.id, ad, href: d.href })
      }
      if (d.cocuklar !== undefined) gez(d.cocuklar)
    }
  }
  gez(dugumler)
  return cikti
}

export function GrupGovdesi({ dil, veri }: { dil: Dil; veri: GrupSayfaVerisi }) {
  const { icerik: g, agac, bulucu } = veri
  const s = sozluk(dil)
  const bulucuMetin = bulucu === null ? {} : bulucuMetni(dil)
  const tablo = kosulSatirlari(g, bulucu, bulucuMetin)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  // GR-67: alt kategorisi olmayan grupta (Jet, Duman, Korozyon: seriler doğrudan gruba bağlı) tür sayısı 0'dır; "0 ürün türü" yazılmaz.
  const altSatir =
    g.turSayisi > 0
      ? doldur(s['ds.n-tur-model'], { t: g.turSayisi.toLocaleString(yerel), n: g.modelSayisi.toLocaleString(yerel) })
      : doldur(s[g.modelSayisi === 1 ? 'ds.n-model-1' : 'ds.n-model'], { n: g.modelSayisi.toLocaleString(yerel) })
  const urunler = rotaAdresi('kok', 'urunler', dil)
  const urunlerAdi = s['tx.e_urunler']
  const urunlerBag = urunler === null ? {} : { href: urunler }
  const modelMetni = modelListesiMetni(dil)
  const sutunlar = g.sutunlar.map((kod) => modelMetni[`kol.${kod}`] ?? '')
  const konum = [{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: urunlerAdi, ...urunlerBag }, { ad: g.ad }]
  return (
    <SayfaKabi tur="kategori">
      <YapisalVeri
        dugumler={[
          koleksiyonVerisi({ ad: g.ad, adres: veri.adres, ...(g.tanim === null ? {} : { aciklama: g.tanim }), ogeler: g.turler.map((t) => ({ ad: t.ad, ...(t.href === undefined ? {} : { adres: t.href }) })) }),
          konumYoluVerisi(konum, veri.adres),
        ]}
      />
      {/* GR-17/18/24 (kabul turu D3): kırıntı satırı ağacın ÜSTÜNDE ve sayfa içeriği kadar geniştir (prototip x=40; önceden içerik sütunundaydı, x=332) ve
          ağaç başlığı h1 hizasında başlar. Yapışkan şeridin üst kutusu sayfa sütunudur (TSR-182). */}
      <GrupSerit
        ad={g.ad}
        konum={konum}
        geri={{ ad: urunlerAdi, ...urunlerBag }}
        metin={ustMetni(dil)}
      />
      {/* GR-20 (TSR-154): ürün grubunda ağaç kayıtsız ziyaretçide AÇIK başlar (prototip 1366: ağaç 260, içerik 980, 4 sütun); daraltma cihazda saklanır */}
      <KategoriAgacli dil={dil} veri={agac} ilkDar={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', minWidth: 0 }}>
          <GrupUst
            dil={dil}
            ad={g.ad}
            altSatir={altSatir}
            tanim={g.tanim}
            {...(g.kapakFoto === undefined ? {} : { kapakFoto: g.kapakFoto })}
            metin={ustMetni(dil)}
          />
          {bulucu === null ? (
            <GrupTurleri dil={dil} baslik={s['ds.urun-turleri']} turler={g.turler} metin={turBolumuMetni(dil)} />
          ) : (
            <GrupBulucuTurleri dil={dil} paket={bulucu} bulucuMetin={bulucuMetin} turBaslik={s['ds.urun-turleri']} turler={g.turler} turMetin={turBolumuMetni(dil)} />
          )}
          <GrupIlgili dil={dil} baslik={s['ds.grup-baglanti-b']} alt={s['ds.grup-baglanti-alt']} turler={g.ilgili} metin={turBolumuMetni(dil)} />
          {tablo.length === 0 ? null : (
            <GrupTablo
              dil={dil}
              baslik={s['ds.grup-tablo-b']}
              sutunlar={{ ne: s['ds.grup-tablo-ne'], nerede: s['ds.grup-tablo-nerede'], nereye: s['ds.grup-tablo-nereye'] }}
              satirlar={tablo}
            />
          )}
          {g.sss.length === 0 ? null : (
            <section id="k-sss" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
              <FAQ baslik={s['ds.sss-b']} sorular={g.sss} tekAcik dil={dil === 'tr' ? 'TR' : 'EN'} baglantilar={katalogBaglantilari(agac.dugumler)} haric={agac.bulunulan} />
            </section>
          )}
          <GrupModelListesi
            dil={dil}
            baslik={s['t.tum-modeller-2']}
            modeller={g.modeller}
            sutunlar={sutunlar}
            turAdlari={g.turAdlari}
            turKodlari={Object.fromEntries(g.turler.map((t) => [t.id, t.kod]))}
            turBasligi={s['ds.urun-turu']}
            markaBasligi={s['tx.e_marka']}
            metin={modelMetni}
          />
        </div>
      </KategoriAgacli>
    </SayfaKabi>
  )
}
