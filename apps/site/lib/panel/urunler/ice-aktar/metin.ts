import type { IceAktarDili } from './tipler'

/**
 * Kutunun görünen metni (TR/EN), sabit tablo. `i18n/sozluk/site-ek.ts` bu işin dışındadır; metinleri üretilmiş sözlüğe taşımak
 * ALTYAPI/I18N kararıdır. Yer tutucu tek süslüdür (`{n}`). Prototip metinleri şartnamenin C bölümünden birebir; `*` işaretliler
 * prototipte yoktur (D2 kararlarının gerektirdiği yeni metin).
 */
export const ICE_AKTAR_METIN = {
  tr: {
    baslik: 'Excel ile içe aktar',
    alt: 'Şablondaki sütunlarla bir dosya seçin. Var olan model kodu güncellenir, yeni kod eklenir. Önizlemeden sonra "Uygula" ile işlenir.',
    sablon: 'Şablonu indir',
    dosya: 'Dosya',
    dugme: 'Excel ya da CSV dosyası seç',
    dosyaAc: 'Excel (.xlsx) ya da CSV. Başlık satırı şablondaki gibi olmalı.',
    ozet: '{y} yeni · {g} güncellenecek · {s} yeni seri · {h} hatalı satır',
    uygula: 'Uygula',
    uygulaKapali: 'Henüz açık değil',
    vazgec: 'Değişiklikleri geri al',
    hataSatir: '{s}. satır ({k}): {n}',
    hataDaha: '… ve {n} hatalı satır daha',
    hataIndir: 'Hatalı {n} satırı indir (düzeltip yeniden yükleyin)',
    hdSatir: 'satir_no',
    hdHata: 'hata',
    'hata.kod-yok': 'model kodu boş',
    'hata.kod-tekrar': 'kod dosyada iki kez geçiyor',
    'hata.para': 'para birimi TL, USD ya da EUR olmalı',
    'hata.kdv': 'KDV "dahil" ya da "hariç" olmalı',
    'hata.sitede': 'sitede "evet" ya da "hayır" olmalı',
    'hata.fiyat': 'fiyat okunamadı',
    'hata.ad-yok': 'yeni modelde ad boş',
    'hata.seri-yok': 'yeni modelde seri boş',
    'hata.tur': 'yeni seri için tür bulunamadı',
    'red.uzanti': 'Yalnız .xlsx ve .csv dosyaları kabul edilir.', // *
    'red.bos': 'Dosyada veri satırı yok.', // *
    'red.boyut': 'Dosya {n} MB sınırını aşıyor. Hiçbir satır okunmadı; dosyayı bölüp yeniden yükleyin.', // *
    'red.cokSatir': 'Dosyada {n} satır sınırı aşıldı. Hiçbir satır okunmadı; dosyayı bölüp yeniden yükleyin.', // *
    'red.kapanmamisTirnak': 'Dosyada kapanmamış tırnak var; dosya okunamadı.', // *
    'red.tekrarBaslik': 'Aynı sütun başlığı iki kez geçiyor: {ad}', // *
    'red.kodSutunuYok': 'Başlık satırında model_kodu sütunu yok.', // *
    'uyari.taninmayan-sutun': 'Tanınmayan sütun yok sayıldı: {ad}', // *
    'uyari.teknik-sayi': '{s}. satır ({k}): {ad} sayı değil, bu değer atlandı', // *
    'uyari.teslim-sayi': '{s}. satır ({k}): teslim_gun sayı değil, bu değer atlandı', // *
    'uyari.yazilmayan-sutun': '"{ad}" sütunu henüz yazılmıyor; dosyada dolu olsa da bu sütundaki değerler uygulanmaz', // *
    'sinirli.not': '{n} satır UnoPIM modelidir: yalnız durum, teklif modu ve KDV oranı güncellenir', // *
  },
  en: {
    baslik: 'Import from Excel',
    alt: 'Choose a file with the template columns. Existing codes are updated, new codes are added. Applied after preview.',
    sablon: 'Download template',
    dosya: 'File',
    dugme: 'Choose Excel or CSV file',
    dosyaAc: 'Excel (.xlsx) or CSV. The header row must match the template.',
    ozet: '{y} new · {g} to update · {s} new series · {h} rows with errors',
    uygula: 'Apply',
    uygulaKapali: 'Not available yet',
    vazgec: 'Undo changes',
    hataSatir: 'Row {s} ({k}): {n}',
    hataDaha: '… and {n} more',
    hataIndir: 'Download {n} rows with errors (fix and upload again)',
    hdSatir: 'row_no',
    hdHata: 'error',
    'hata.kod-yok': 'model code empty',
    'hata.kod-tekrar': 'code appears twice',
    'hata.para': 'currency must be TRY, USD or EUR',
    'hata.kdv': 'VAT must be incl. or excl.',
    'hata.sitede': 'on site must be yes or no',
    'hata.fiyat': 'price unreadable',
    'hata.ad-yok': 'new model has no name',
    'hata.seri-yok': 'new model has no series',
    'hata.tur': 'type not found for new series',
    'red.uzanti': 'Only .xlsx and .csv files are accepted.',
    'red.bos': 'The file has no data rows.',
    'red.boyut': 'The file exceeds the {n} MB limit. No rows were read; split the file and upload again.',
    'red.cokSatir': 'The file exceeds the limit of {n} rows. No rows were read; split the file and upload again.',
    'red.kapanmamisTirnak': 'The file has an unclosed quote and could not be read.',
    'red.tekrarBaslik': 'The same column header appears twice: {ad}',
    'red.kodSutunuYok': 'The header row has no model_kodu column.',
    'uyari.taninmayan-sutun': 'Unrecognized column ignored: {ad}',
    'uyari.teknik-sayi': 'Row {s} ({k}): {ad} is not a number, this value was skipped',
    'uyari.teslim-sayi': 'Row {s} ({k}): teslim_gun is not a number, this value was skipped',
    'uyari.yazilmayan-sutun': 'The "{ad}" column is not written yet; its values are not applied even if filled in the file',
    'sinirli.not': '{n} rows are UnoPIM models: only status, quote mode and VAT rate are updated',
  },
} as const satisfies Record<IceAktarDili, Record<string, string>>

export type IceAktarMetinAnahtari = keyof (typeof ICE_AKTAR_METIN)['tr']

export function metinYaz(dil: IceAktarDili, anahtar: IceAktarMetinAnahtari, degerler: Readonly<Record<string, string | number>> = {}): string {
  const sablon: string = ICE_AKTAR_METIN[dil][anahtar]
  return sablon.replace(/\{(\w+)\}/g, (parca, ad: string) => {
    const d = degerler[ad]
    return d === undefined ? parca : String(d)
  })
}
