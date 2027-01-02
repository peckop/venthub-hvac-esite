/**
 * Teklif kalemi SEÇİM BAĞLAMI (STS-3; SATIŞ). Müşteri teklif isterken seçim ekranında ne girdiyse (debi, basınç ya da "girilmedi",
 * yöntem, hız kademesi, çalışma noktası, hat, hüküm) kalemle birlikte saklanır; mühendis teklifi bu kayda bakarak kontrol eder.
 * Saklanan yer: `venthub_quote_items.selection_context` (jsonb, NULL = kayıt yok). Cetvel: docs/standards/quote-standard.md §3.2.1.
 *
 * ÜÇ DOĞRULAYICI, TEK ÖRNEK KÜMESİ: bu zod şeması (Next tarafı), Edge doğrulayıcısı (PR-2, Deno, ayrı dosya) ve migration CHECK
 * kısıtı aynı kuralları üç yerde yazar; ayrışmayı örnek dosyası (secim-baglami.ornekler.json) ve bekçiler yakalar:
 *   - bu dosyanın sabitleri ↔ migration CHECK metni: secim-baglami.test.ts (INV-SECIM-BAGLAMI-2);
 *   - örnekler ↔ CHECK dalları: src/__tests__/conformance/secim-baglami.test.ts (INV-SECIM-BAGLAMI-1).
 * ZOD, DB'DEN SIKIDIR: bilinmeyen anahtar, parça kümesi ve parça sayısı yalnız burada denetlenir. CHECK bilerek gevşektir; Edge'in
 * kabul ettiği kayıt DB'den de geçmek zorundadır (aksi hâlde tanısal bir kayıt satış talebini düşürürdü).
 *
 * KAYIT = İSTEMCİ BEYANI: debi, basınç, hüküm ve `kaydedildi` tarayıcıdan gelir; mühendis kontrol aracıdır, kanıt ya da fiyat girdisi
 * değildir. Fiyat otoritesi tekliftir (quote-standard Q3/R5); bu alanlar fiyat taşımaz ve taşıyamaz (şema SIKI).
 *
 * KADEME ADI = KATALOG VERİSİ, KAÇIŞSIZ BASILMAZ: ad fan eğrisi verisinden gelir (kapalı liste kurulamaz); uzunluk ve karakter kümesi
 * sınırlıdır ama ŞABLON GÜVENLİĞİNİN YERİNİ TUTMAZ. Bu kaydı HTML e-postaya ya da PDF şablonuna basan her şablon her değeri kaçışlar
 * (quote-standard §3.2.1). Zod'un kabul ettiği her kayıt DB'den de geçmek zorundadır; bu şart jsonb GİRİŞİ için de geçerlidir
 * (NUL ve eşsiz vekil zod'u geçip jsonb'de düşerdi, bu yüzden zod bunları reddeder).
 *
 * `hat.elemanlar` KAPALI LİSTE: hat parçası kimlikleri DS tablosundan (components/ds/data/basinc.ts `ELEMAN_PA`) TÜRETİLİR, burada
 * kopyalanmaz; DS yeni bir eleman eklerse liste kendiliğinden genişler. `kanal` parça türünü gösterir (kanal kesiti DS'te `tur:'kanal'`).
 * DB CHECK bu listeyi KOPYALAMAZ (DS listesi her değiştiğinde migration gerekmesin); DB yalnız dizi olduğuna ve toplam boyuta bakar.
 */
import { z } from 'zod'

import { ELEMAN_PA } from '../../components/ds/data/basinc'

/** Şema sürümü. Yeni sürüm kendi migration'ını (CHECK) ister; bilinmeyen sürümü Edge de DB de reddeder. */
export const SECIM_BAGLAMI_SURUMU = 1

/** `egri` fan eğrisiyle seçim · `debi` yalnız debi · `maks_debi` en yüksek debiye göre · `girilmedi` müşteri değer girmeden istedi. */
export const SECIM_YONTEMLERI = ['egri', 'debi', 'maks_debi', 'girilmedi'] as const
export type SecimYontemi = (typeof SECIM_YONTEMLERI)[number]

/** `fanEgrisi.hukum()` çıktıları: buyuk (r > 1,3) · yeter · sinirda · yetmez · yok (kesişim yok). Testle DS fonksiyonuna bağlı. */
export const SECIM_HUKUMLERI = ['buyuk', 'yeter', 'sinirda', 'yetmez', 'yok'] as const
export type SecimHukmu = (typeof SECIM_HUKUMLERI)[number]

/** Hız kademesi adı: kısa dizge (serbest metin kapısı). Alt sınır 1: boş dize anlamsızdır, boşluk `null` ile yazılır. */
export const KADEME_EN_UZUN = 40

/**
 * Kademe adında YASAK HTML-özel karakterler: `<` `>` `&` `"` `'` ve ters tırnak. Migration CHECK'teki sınıfın başıyla AYNI küme
 * (test SQL metninden okuyup karşılaştırır). Kademe adı katalogdaki fan eğrisi verisinden gelir (`fanEgrisi.ts` `k.ad`): KAPALI LİSTE
 * KURULAMAZ, bu yüzden uzunluk (40) ve karakter kümesi sınırlıdır.
 */
export const KADEME_HTML_OZEL_KARAKTERLER = '<>&"\'`'

/**
 * Kademe adında yasak karakter kalıbı: HTML-özel altısı + kontrol karakterleri (`\p{Cc}`: U+0000-U+001F ve U+007F-U+009F, NUL dahil)
 * + EŞSİZ VEKİL (`\p{Cs}`; `u` bayrağıyla yalnız eşleşmemiş yarım vekil bu sınıfa düşer, geçerli çift tek kod noktasıdır).
 * DB CHECK'in sınıfı bunun alt kümesidir (HTML-özel + U+0001-U+001F + U+007F-U+009F); NUL ve eşsiz vekil jsonb GİRİŞİNDE zaten düşer
 * ("unsupported Unicode escape sequence", "invalid input syntax for type json"), kısıta ulaşmaz. Zod bunları da reddeder: aksi hâlde
 * Edge-geçerli sayılan kayıt PostgREST'te kalem INSERT'ini düşürür ve ticari talep kaybolur. Kural: zod reddettiği ⊇ DB reddettiği.
 */
export const KADEME_YASAKLI_KARAKTER_KALIBI = /[<>&"'`\p{Cc}\p{Cs}]/u

/** Bir hatta en çok parça. Recep'in hat tablosunda hat başına on civarı parça var; 32 bol paydır ve boyut sınırının çok altında kalır. */
export const HAT_EN_COK_PARCA = 32

/**
 * DB CHECK sınırı: `octet_length(selection_context::text) <= 4096`, yani jsonb'nin METİN hâli (`", "` ve `": "` ayraçlı, sayılar tam
 * ondalık açılmış: `5e-324` 326 karakter). Şemayı geçen hiçbir kayıt buna takılamaz; en kötü kaydın boyutunu test yeniden hesaplar.
 */
export const KAYIT_BAYT_SINIRI = 4096

/**
 * ISO-8601 zaman damgası: `2026-12-14T11:13:08.123Z` ya da `2026-12-14T14:13:08+03:00` (saniye kesri en çok 6 hane).
 * Migration CHECK'teki `~` kalıbıyla KARAKTER KARAKTER aynıdır (test ölçer). Takvim geçerliliğine (30 Şubat) bakmaz: tanısal damgadır.
 */
export const KAYDEDILDI_KALIBI =
  /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

type ElemanKimligi = keyof typeof ELEMAN_PA

/** Hat parçası kimlikleri: `kanal` + DS `ELEMAN_PA` anahtarları (menfez, panjur, f7Filtre, ...). */
export const HAT_PARCA_KIMLIKLERI = ['kanal', ...(Object.keys(ELEMAN_PA) as ElemanKimligi[])] as const
export type HatParcaKimligi = (typeof HAT_PARCA_KIMLIKLERI)[number]

/**
 * Seçim bağlamı kaydı (sürüm 1). Her anahtar ZORUNLUDUR; boşluk açıkça `null` yazılır (kayıt tek biçimde saklanır).
 * Nesneler SIKIDIR: bilinmeyen anahtar reddedilir.
 *
 * Yöntem tutarlılığı:
 *  - egri: debiM3h ve basincPa dolu; calismaNoktasi dolu YA DA (calismaNoktasi boş VE hukum 'yok': eğri sistem eğrisini kesmedi);
 *  - debi, maks_debi: debiM3h dolu (ikisi de debiye dayanır), basincPa boş;
 *  - girilmedi: debiM3h, basincPa, calismaNoktasi, hat, hukum boş.
 */
export const secimBaglamiSemasi = z
  .strictObject({
    surum: z.literal(SECIM_BAGLAMI_SURUMU),
    yontem: z.enum(SECIM_YONTEMLERI),
    /** Debi, m³/h; sıfırdan büyük. */
    debiM3h: z.number().gt(0).nullable(),
    /** Basınç kaybı, Pa; sıfır dahil. */
    basincPa: z.number().gte(0).nullable(),
    /** 1-40 karakter; HTML-özel karakter, kontrol karakteri ve eşsiz vekil içermez (bkz. `KADEME_YASAKLI_KARAKTER_KALIBI`). */
    kademe: z
      .string()
      .min(1)
      .max(KADEME_EN_UZUN)
      .refine((ad) => !KADEME_YASAKLI_KARAKTER_KALIBI.test(ad), { message: 'yasakli-karakter' })
      .nullable(),
    /** Fan eğrisi ile sistem eğrisinin kesişimi: debi q (m³/h) ve basınç p (Pa). */
    calismaNoktasi: z.strictObject({ q: z.number(), p: z.number() }).nullable(),
    hat: z
      .strictObject({
        elemanlar: z.array(z.enum(HAT_PARCA_KIMLIKLERI)).max(HAT_EN_COK_PARCA),
        /** Hat kaybına eklenen emniyet payı, yüzde (DS `hatKaybi` emniyet = 0,15 → 15). */
        emniyetYuzde: z.number(),
      })
      .nullable(),
    hukum: z.enum(SECIM_HUKUMLERI).nullable(),
    kaydedildi: z.string().regex(KAYDEDILDI_KALIBI),
  })
  .superRefine((kayit, ctx) => {
    const tutarsiz = (alan: string, kural: string) => ctx.addIssue({ code: 'custom', path: [alan], message: `tutarsiz:${kural}` })
    switch (kayit.yontem) {
      case 'egri':
        if (kayit.debiM3h === null) tutarsiz('debiM3h', 'egri-debi-dolu')
        if (kayit.basincPa === null) tutarsiz('basincPa', 'egri-basinc-dolu')
        if (kayit.calismaNoktasi === null && kayit.hukum !== 'yok') tutarsiz('hukum', 'egri-kesisimsiz-hukum-yok')
        break
      case 'debi':
      case 'maks_debi':
        // İkisi de debiye dayanan seçimdir: debi dolu, basınç boş (debisiz kayıt 'girilmedi' olurdu).
        if (kayit.debiM3h === null) tutarsiz('debiM3h', `${kayit.yontem}-debi-dolu`)
        if (kayit.basincPa !== null) tutarsiz('basincPa', `${kayit.yontem}-basinc-bos`)
        break
      case 'girilmedi':
        if (kayit.debiM3h !== null) tutarsiz('debiM3h', 'girilmedi-bos')
        if (kayit.basincPa !== null) tutarsiz('basincPa', 'girilmedi-bos')
        if (kayit.calismaNoktasi !== null) tutarsiz('calismaNoktasi', 'girilmedi-bos')
        if (kayit.hat !== null) tutarsiz('hat', 'girilmedi-bos')
        if (kayit.hukum !== null) tutarsiz('hukum', 'girilmedi-bos')
        break
    }
  })

export type SecimBaglami = z.infer<typeof secimBaglamiSemasi>
