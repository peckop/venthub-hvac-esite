import { Button } from '@/components/ds/button'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import type { Dil } from '@/lib/dil'
import { IADE_ADIM_SAYISI, IADE_GRUPLARI, type IadeAdimi, type IadeGrubu } from '@/lib/hesap/iade-ortak'
import type { IadeSatiri } from './iade-servis-ortak'
import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/**
 * "Kayıt Listesi (Gruplu)" tablosu (prototip HesapIadeServis.dc `GrupluTalepTablo`; TSR-255 IS-6..IS-8; STS-157 prototipten yeniden kuruldu): 7 sütun
 * (Gör., Talep No, Ürün, Tür, Açılış, Aşama, Durum), satırlar duruma göre üç gruba bölünür ("Açık talepler (N)", "Çözüldü (N)", "Kapandı (N)"; boş grup
 * yazılmaz). Satır tıklanır; klavye ve ekran okuyucu için Talep No bir düğmedir (seçili satırda `aria-pressed`), görünmez hedef alanı hücrenin tamamıdır.
 * Görünüm tümüyle `hesap.css` `[data-isv-*]` kurallarındadır (masaüstünde sütunlar içeriğe göre dağılır; telefonda satır İKİ KATLIDIR: üst kat Talep No, Tür, Aşama, alt kat ürün adı tam genişlikte;
 * ürünü olmayan kayıtta alt kat çizilmez, "Ürün ve Seri No" başlığı yalnız ekran okuyucuya görünür). "Gör." sütunu yalnız fotoğraflı kayıt varsa vardır
 * (fotoğraf kaynağı yokken boş kare çizilmez). 560 px ve altında Gör., Açılış ve Durum sütunları gizlenir
 * (`data-isv-dar`): prototip yedi sütunu 42 px'e sıkıştırıp birbirine bindirir, bu prototip hatasıdır ve KOPYALANMAZ (OPS kararı); ürün ve aşama önceliklidir.
 */

type M = (anahtar: HesapAnahtari) => string

const ADIM_ANAHTARLARI: Record<IadeAdimi, HesapAnahtari> = { 1: 'isv.a-alindi', 2: 'isv.a-inceleniyor', 3: 'isv.a-sonuclandi' }
const GRUP_ANAHTARLARI: Record<IadeGrubu, HesapAnahtari> = { acik: 'isv.g-acik', cozuldu: 'isv.g-cozuldu', kapandi: 'isv.g-kapandi' }

export function adimAnahtari(adim: IadeAdimi): HesapAnahtari {
  return ADIM_ANAHTARLARI[adim]
}

/** Aşama çubuğu: ince, bugüne kadarki adımlar dolu; son adım tamamdır (yeşil), ara adım "şimdi"dir (lacivert). Ölçüler `hesap.css` `[data-isv-adim-bar]`. */
export function AsamaCubugu({ adim }: { adim: IadeAdimi | null }) {
  return (
    <div aria-hidden="true" data-isv-adim-bar="">
      {Array.from({ length: IADE_ADIM_SAYISI }, (_, i) => {
        const sira = i + 1
        const dolu = adim !== null && sira <= adim
        const tamam = adim !== null && (sira < adim || adim === IADE_ADIM_SAYISI)
        return <span key={sira} data-adim={dolu ? (tamam ? 'tamam' : 'simdi') : 'bos'} />
      })}
    </div>
  )
}

/** Boşluksuz uzun parça (kod, seri no): bu uzunluktan sonrası kendi aralığında kırılabilir; normal sözcük yalnız boşlukta sarılır. */
const UZUN_PARCA = 24

/** Ürün adı: normal sözcükler olduğu gibi (yalnız boşlukta sarılır); yalnız boşluksuz uzun parça `data-isv-kod` içine alınır ve gerekirse kırılır. */
function UrunAdi({ ad }: { ad: string }) {
  return (
    <>
      {ad.split(/(\s+)/).map((parca, i) => (parca.length > UZUN_PARCA ? <span key={i} data-isv-kod="">{parca}</span> : parca))}
    </>
  )
}

export function IadeListesi({
  m,
  dil,
  satirlar,
  seciliId,
  onSec,
}: {
  m: M
  dil: Dil
  satirlar: readonly IadeSatiri[]
  seciliId: string | null
  onSec: (id: string) => void
}) {
  // "Gör." sütunu yalnız en az bir kaydın fotoğrafı varsa çizilir: fotoğraf kaynağı yokken sütun ve içindeki boş beyaz kare ÇİZİLMEZ.
  const fotoVar = satirlar.some((s) => Boolean(s.foto))
  const sutunSayisi = fotoVar ? 7 : 6
  return (
    <table aria-label={m('isv.liste-aria')} data-isv-tablo="" data-isv-iki-kat="">
      <thead>
        <tr>
          {fotoVar ? (
            <th scope="col" data-isv-sag="" data-isv-dar="">
              {m('isv.c-gor')}
            </th>
          ) : null}
          <th scope="col" data-isv-h-no="">
            {m('isv.c-no')}
          </th>
          <th scope="col" data-isv-urun-baslik="">
            {m('isv.c-urun')}
          </th>
          <th scope="col">{m('isv.c-tur')}</th>
          <th scope="col" data-isv-dar="">
            {m('isv.c-acilis')}
          </th>
          <th scope="col">{m('isv.c-asama')}</th>
          <th scope="col" data-isv-dar="">
            {m('isv.c-durum')}
          </th>
        </tr>
      </thead>
      {IADE_GRUPLARI.map((grup) => {
        const kayitlar = satirlar.filter((s) => s.grup === grup)
        if (kayitlar.length === 0) return null
        return (
          <tbody key={grup} data-grup={grup}>
            <tr>
              <th scope="rowgroup" colSpan={sutunSayisi}>
                {`${m(GRUP_ANAHTARLARI[grup])} (${kayitlar.length})`}
              </th>
            </tr>
            {kayitlar.map((s) => {
              const secili = s.id === seciliId
              return (
                <tr key={s.id} data-isv-satir="" data-secili={secili ? 'true' : undefined} onClick={() => onSec(s.id)}>
                  {fotoVar ? (
                    <td data-isv-sag="" data-isv-dar="">
                      {s.foto ? <PhotoStage src={s.foto} alt="" boy="satir" genislik="var(--bosluk-32)" yukseklik="var(--bosluk-32)" kose="var(--radius-kucuk)" data-isv-gorsel="" /> : null}
                    </td>
                  ) : null}
                  <td data-isv-hucre-hedef="" data-isv-h-no="">
                    {/* DS Button, `ikon` türü: görünümü çağıran verir (düz kalın metin, hesap.css `[data-isv-hedef]`); klavye ve ekran okuyucu için gerçek düğme. */}
                    <Button tur="ikon" data-isv-hedef="" aria-pressed={secili}>
                      {s.no}
                    </Button>
                  </td>
                  <td data-isv-urun-hucre="" data-isv-urunsuz={s.urun === null ? '' : undefined}>
                    <strong>{s.urun === null ? '–' : <UrunAdi ad={s.urun} />}</strong>
                  </td>
                  <td>
                    <span data-isv-tur="iade">{m('isv.t-iade')}</span>
                  </td>
                  <td data-isv-dar="">{siparisTarihi(s.tarih, dil)}</td>
                  <td>
                    <div data-isv-asama="">
                      <AsamaCubugu adim={s.adim} />
                      <span data-isv-adim-ad="">{s.adim === null ? '–' : `${s.adim}/${IADE_ADIM_SAYISI} ${m(adimAnahtari(s.adim))}`}</span>
                    </div>
                  </td>
                  <td data-isv-dar="">{s.durumAnahtari === null ? '–' : m(s.durumAnahtari as HesapAnahtari)}</td>
                </tr>
              )
            })}
          </tbody>
        )
      })}
    </table>
  )
}
