# syntax=docker/dockerfile:1.7
#
# Yeni site (apps/site, Next 16) imajı — ALT-261 Dalga 0. Canlı imajdan AYRIDIR (kök Dockerfile, yayin-imaji.yml).
# Derleme bağlamı depo KÖKÜ (kilit dosyası ve çalışma alanı kökte); bağlamı bu dosyanın yanındaki
# Dockerfile.dockerignore süzer (BuildKit dosyaya özel süzgeç, kök .dockerignore'un yerine geçer: kök süzgeç apps'i dışlar).
#
# ⚠ DERLEME SUNUCUDA YAPILMAZ: GitHub Actions'ta (.github/workflows/yeni-site-imaj.yml) derlenir, GHCR'a gider,
#   Coolify hazır imajı çeker.
# ⚠ İMAJDA SIR YOK: imaja yalnız halka açık NEXT_PUBLIC_* değerleri girer. Çalışma zamanı sırrı (tazeleme ucunun webhook
#   sırrı) ve NEXT_PUBLIC_* değerleri Coolify ortamında tutulur, derleme argümanı ve imaj katmanı olmaz (OPS-761, 16 Aralık).
#   service_role bu imaja ve bu uygulamaya verilmez.
# ⚠ DİZİNE KAPALI: VENTHUB_YAYIN derleme anında verilmedikçe next.config her yanıta X-Robots-Tag noindex koyar
#   (başlıklar derlemede sabitlenir). Bu Dockerfile onu vermez; açmak geçiş günü (G) işidir.

ARG NODE_SURUMU=24-bookworm-slim

# ── 1) Derleme ────────────────────────────────────────────────────────────────
FROM node:${NODE_SURUMU} AS derleme
ENV NEXT_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN npm install --global pnpm@10.34.10
WORKDIR /uygulama
COPY . .
# Yalnız yeni site ve bağımlılıkları kurulur; kök (eski site) paketleri kurulmaz.
RUN --mount=type=cache,id=pnpm-magaza-site,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --filter @venthub/site --store-dir /pnpm/store

ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
# Belge PDF deposu kökü: halka açık adres (sır değil); istemci paketine gömülür, bu yüzden derleme argümanıdır.
ARG NEXT_PUBLIC_BELGE_PDF_KOKU
# Belge kapak görselleri kökü (BL-24, ALT-367): aynı gerekçe, halka açık medya adresi.
ARG NEXT_PUBLIC_BELGE_KAPAK_KOKU
# Sitenin tam adres kökü (ALT-372): canonical/hreflang tam adres olsun diye `metadataBase`. Önizleme https://yeni.venthub.com.tr,
# alan adı geçişinde yalnız bu değer https://venthub.com.tr olur (kodda alan adı yok). Verilmezse önizleme adresine düşer.
ARG NEXT_PUBLIC_SITE_KOKU
ENV NEXT_PUBLIC_SITE_KOKU=$NEXT_PUBLIC_SITE_KOKU \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_BELGE_PDF_KOKU=$NEXT_PUBLIC_BELGE_PDF_KOKU \
    NEXT_PUBLIC_BELGE_KAPAK_KOKU=$NEXT_PUBLIC_BELGE_KAPAK_KOKU
RUN pnpm --filter @venthub/site build

# ── 2) Çalıştırma ─────────────────────────────────────────────────────────────
FROM node:${NODE_SURUMU} AS calisma
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /uygulama
# curl: Coolify sağlık kontrolü kapsayıcı içinde curl/wget ile koşar; bookworm-slim'de yok (ALT-215 dersi).
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 1001 venthub && useradd --system --uid 1001 --gid venthub venthub
# Çalışma alanında standalone çıktı çalışma alanı kökünü yansıtır: sunucu apps/site/server.js altındadır.
COPY --from=derleme --chown=venthub:venthub /uygulama/apps/site/.next/standalone ./
COPY --from=derleme --chown=venthub:venthub /uygulama/apps/site/.next/static ./apps/site/.next/static
RUN mkdir -p apps/site/.next/cache && chown -R venthub:venthub apps/site/.next
# Yayındaki commit (ALT-317): /api/health yanıtındaki `surum` buradan okunur. Yalnız ÇALIŞMA katmanında ve katmanların en
# sonunda tanımlanır: derleme katmanına girmez, bu yüzden her commit'te `next build` önbelleği ve üstündeki katmanlar
# bozulmaz (değişen yalnız bu üst veri satırıdır). Değer commit özetidir, sır değildir. Verilmezse boş kalır ve uç `surum: null` döner.
ARG GIT_SHA=""
ENV GIT_SHA=${GIT_SHA}
USER venthub
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/site/server.js"]
