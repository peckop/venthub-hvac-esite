/**
 * Tailwind keyfi değer yasağı (ALT-261 Dalga 0, TSR-104). Cetvel: CLAUDE.md kural 8 ("arbitrary Tailwind değeri yasak,
 * tokens kullan"), docs/standards/gelistirme-kurallari-tam-liste.md madde 10, plan §2.6 ve §5 madde 1
 * (docs/plans/yeni-site-ortak-temel-2026-12-10.md).
 *
 * Yerel kural, yeni bağımlılık YOK. Eski sitedeki `tailwindcss/no-arbitrary-value` (eslint-plugin-tailwindcss 3.18.3)
 * yerine bu kural seçildi: eklenti yeni siteye paket ve kilit değişikliği getirirdi (README: parçalar kilide dokunmaz,
 * paket isteği ALTYAPI'ya gider) ve ekran kırılımı değerini kaçırır. Ölçüldü (11 Aralık 2026, kökten ESLint, aynı dizgi):
 * eklenti `hover:w-[1px]` ve `[mask-type:luminance]` için hata verir, `min-[320px]:flex` ve `max-[600px]:hidden` için
 * VERMEZ (varyant kısmına bakmaz). Bu kural eklentinin gövde denetimini aynen taşır ve o iki açığı kapatır.
 *
 * NE YASAK (hata):
 *  1. Değer: sınıfın gövdesinde köşeli parantez: `w-[92vw]`, `bg-[#fff]`, `text-[14px]/[20px]`, `bg-red/[0.3]`, `!w-[1px]`,
 *     şablon dizgisinde `w-[${x}px]`. Varyant öneki ne olursa olsun (`hover:w-[1px]` da yasak).
 *  2. Arbitrary özellik: gövdenin kendisi köşeli parantez: `[mask-type:luminance]`.
 *  3. Değer taşıyan varyant: ekran kırılımı ve medya sorgusu değeri `min-[320px]:`, `max-[600px]:`, `[@media(...)]:`,
 *     `@[400px]:`. Kırılım `tailwind.config.ts` temasından gelir (eski eklentide bu açık vardı).
 *
 * NE SERBEST (istisna dar ve adlı; yalnız SEÇİCİ varyantlar, değer taşımazlar):
 *  `[&...]:` (ör. `[&>svg]:size-bosluk-16`), `data-[...]:`, `aria-[...]:`, `group-[...]:`, `peer-[...]:`,
 *  `group-data-[...]:`, `peer-aria-[...]:`, `has-[...]:`, `supports-[...]:`. Gövde yine token olmak zorundadır:
 *  `[&>svg]:w-[12px]` gövde değeri yüzünden hata verir. Eski sitede aynı kümedeki varyantlar kullanılıyor (data-[state=open]
 *  vb.) ve eski eklenti de bunlara dokunmaz; yeni DS bileşenleri aynı kalıpla taşınabilsin diye korundu. Bu listeye ekleme
 *  bilinçli bir karardır (burada ve `tailwind-keyfi-deger.test.ts`'te birlikte değişir).
 *
 * KAPSAM (sınıf listesi olduğu anlaşılan yerler; eklentideki kapsamla aynı, yalnız çağrı adları daha az):
 *  - JSX öznitelikleri: `class`, `className`, `classNames`, `...ClassName` (içindeki her dizgi, şablon, koşul, mantıksal
 *    ifade, dizi, nesne anahtarı ve değeri, iç içe çağrı);
 *  - `cn`, `clsx`, `cx`, `classNames`, `classnames`, `twMerge`, `twJoin`, `cva`, `tv`, `ctl` çağrılarının her bağımsız değişkeni.
 *  Bilinen sınır: sınıf dizgisi önce bir değişkene yazılıp sonra `className={degisken}` verilirse kural dizgiyi görmez
 *  (eklenti de görmez); sınıf listesi `className` içinde ya da yukarıdaki çağrılarda yazılır.
 *
 * Satır içi yorumla kapatma YOK: `eslint.config.mjs` `noInlineConfig: true` taşır; yasağı aşmanın yolu değeri token'a bağlamaktır.
 */

/** Ayırıcı `:` ile varyantları böler; köşeli parantez içindeki `:` bölmez (`[&:hover]:flex`, `supports-[display:grid]:grid`). */
function parcala(belirtec) {
  const parcalar = []
  let derinlik = 0
  let bas = 0
  for (let i = 0; i < belirtec.length; i += 1) {
    const harf = belirtec[i]
    if (harf === '[') derinlik += 1
    else if (harf === ']') derinlik = Math.max(0, derinlik - 1)
    else if (harf === ':' && derinlik === 0) {
      parcalar.push(belirtec.slice(bas, i))
      bas = i + 1
    }
  }
  parcalar.push(belirtec.slice(bas))
  return parcalar
}

/** Serbest seçici varyantlar (dosya başındaki liste). Tam eşleşme: `[&` ile açılan ve `]` ile biten ya da adlı önek. */
const SECICI_VARYANTLARI = [
  /^\[&.*\]$/s,
  /^(?:(?:group|peer)-)?(?:data|aria)-\[.*\](?:\/[\w-]+)?$/s,
  /^(?:group|peer)-\[.*\](?:\/[\w-]+)?$/s,
  /^has-\[.*\]$/s,
  /^supports-\[.*\]$/s,
]

/**
 * Bir sınıf listesi dizgisindeki ihlaller. Saf işlevdir (ESLint'ten bağımsız sınanır).
 * @param {string} metin boşlukla ayrılmış sınıf listesi
 * @returns {{ belirtec: string, tur: 'deger' | 'varyant' }[]}
 */
export function ihlaller(metin) {
  const sonuc = []
  for (const belirtec of metin.split(/\s+/)) {
    if (!belirtec.includes('[')) continue
    const parcalar = parcala(belirtec)
    const govde = parcalar[parcalar.length - 1] ?? ''
    if (/\[.*\]/s.test(govde)) {
      sonuc.push({ belirtec, tur: 'deger' })
      continue
    }
    const degerTasiyanVaryant = parcalar
      .slice(0, -1)
      .some((varyant) => varyant.includes('[') && !SECICI_VARYANTLARI.some((serbest) => serbest.test(varyant)))
    if (degerTasiyanVaryant) sonuc.push({ belirtec, tur: 'varyant' })
  }
  return sonuc
}

/** Şablon dizgisinin düz metni; `${...}` yerine NUL konur ki `w-[${x}px]` gibi parçalanmış değer de köşeli çift olarak görünsün. */
function sablonMetni(sablon) {
  return sablon.quasis.map((parca) => parca.value.raw).join('\u0000')
}

const OZNITELIKLER = String.raw`^(?:class|className|classNames|[A-Za-z]+ClassName)$`
const CAGRILAR = String.raw`^(?:cn|clsx|cx|classNames|classnames|twMerge|twJoin|cva|tv|ctl)$`
/** Sınıf listesi taşıyan yer: bu seçicinin altındaki her dizgi ve şablon denetlenir (iç içe de; tek düğüm bir kez ziyaret edilir). */
const SINIF_BAGLAMI = `:matches(JSXAttribute[name.name=/${OZNITELIKLER}/], CallExpression[callee.name=/${CAGRILAR}/])`

/** @type {import('eslint').Rule.RuleModule} */
export const tailwindKeyfiDeger = {
  meta: {
    type: 'problem',
    docs: { description: 'Tailwind sınıflarında köşeli parantezli keyfi değer ve değer taşıyan varyant yasak (kural 8).' },
    schema: [],
    messages: {
      keyfiDeger:
        "Tailwind keyfi değeri yasak: '{{belirtec}}'. Değeri token'a bağla (tailwind.config.ts temasındaki ad); yoksa değer emri Tasarım'a gider (kural 8, plan §2.6).",
      degerTasiyanVaryant:
        "Tailwind keyfi varyantı değer taşıyor: '{{belirtec}}'. Ekran kırılımı ve medya sorgusu tailwind.config.ts temasından gelir; yalnız seçici varyantları (data-, aria-, group-, peer-, has-, supports-, [&...]) serbesttir.",
    },
  },
  create(context) {
    const denetle = (dugum, metin) => {
      for (const { belirtec, tur } of ihlaller(metin)) {
        context.report({
          node: dugum,
          messageId: tur === 'deger' ? 'keyfiDeger' : 'degerTasiyanVaryant',
          data: { belirtec: belirtec.replace(/\u0000/g, '${…}') },
        })
      }
    }
    return {
      [`${SINIF_BAGLAMI} Literal`](dugum) {
        if (typeof dugum.value === 'string') denetle(dugum, dugum.value)
      },
      [`${SINIF_BAGLAMI} TemplateLiteral`](dugum) {
        denetle(dugum, sablonMetni(dugum))
      },
    }
  },
}

/** `eslint.config.mjs` içindeki eklenti adı `venthub`; kural `venthub/tailwind-keyfi-deger`. */
export const yerelEklenti = {
  meta: { name: 'venthub-yerel' },
  rules: { 'tailwind-keyfi-deger': tailwindKeyfiDeger },
}
