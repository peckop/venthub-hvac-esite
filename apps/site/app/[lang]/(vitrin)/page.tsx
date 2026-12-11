/** Vitrin ana sayfası: iskelette boş. İçerik Dalga 1 sayfa kartlarıyla gelir; görünen metin sözlükten (kural 7). */
export default function AnaSayfa() {
  return (
    <main id="icerik">
      {/*
        SABOTAJ (ALT-273, GERİ ALINACAK, birleştirilmez): tarayıcı işinin (`tarayici`, axe) kontrast ihlalini gerçekten
        yakaladığının kanıtı. Düğme görünür; metin ile zemin arası oran ~1.4:1 (WCAG AA 4.5:1 gerekir). Tip, lint ve
        Vitest etkilenmez, yalnız `tarayici` işi kırmızı olmalıdır (`color-contrast`, /tr ve /en).
      */}
      <button
        type="button"
        style={{
          color: 'rgb(204, 204, 204)',
          backgroundColor: 'rgb(238, 238, 238)',
          border: 'none',
          padding: '12px 24px',
          fontSize: '16px',
        }}
      >
        Kontrastsız düğme
      </button>
    </main>
  )
}
