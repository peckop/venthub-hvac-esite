/**
 * Yeni site PostCSS (ALT-261 Dalga 0, parça A): Tailwind 3.4 + autoprefixer. Eklentiler ad olarak verilir (Next'in
 * Turbopack'i işlev değil ad ister).
 *
 * Tailwind yapılandırması AÇIK dosya yoluyla verilir (varsayılan arama değil): derleme klasörden ya da kökten
 * `pnpm --filter` ile koşar ve çalışma dizini apps/site'tır; yanlış dizinde varsayılan arama kökteki ESKİ sitenin
 * tailwind.config.js'ini sessizce okurdu, açık yol ise gürültüyle düşer. `import.meta.url` ile yol kurmak çalışmaz:
 * Turbopack bu dosyayı kendi önbellek klasörüne paketleyip koşturur (ölçüldü, 11 Aralık).
 */
const yapilandirma = {
  plugins: {
    tailwindcss: { config: './tailwind.config.ts' },
    autoprefixer: {},
  },
}

export default yapilandirma
