/* Structured data (schema.org JSON-LD) for search engines, built from config.js.
   Used by app.js at runtime (per language) and by tools/build-seo.js to bake a
   static English copy into index.html for crawlers that don't run JavaScript. */
window.buildLd = function buildLd(S, t, pageUrl) {
  const URL = S.seo.url || pageUrl;
  const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  const ORDER = Object.keys(DAYS);
  const to24 = (s) => { const m = /(\d{1,2}):(\d{2})\s*(am|pm)/i.exec(s); if (!m) return null; let h = +m[1] % 12; if (/pm/i.test(m[3])) h += 12; return `${String(h).padStart(2, "0")}:${m[2]}`; };
  const hours = (S.contact.hours || []).map(([d, h]) => {
    const dm = /^(\w{3})\w*\s*[–-]\s*(\w{3})/i.exec(d.en || ""), times = (h.en || "").split(/[–-]/);
    if (!dm || times.length < 2) return null;
    const a = ORDER.indexOf(dm[1].toLowerCase()), b = ORDER.indexOf(dm[2].toLowerCase());
    const opens = to24(times[0]), closes = to24(times[1]);
    if (a < 0 || b < 0 || !opens || !closes) return null;
    return { "@type": "OpeningHoursSpecification", dayOfWeek: ORDER.slice(a, b + 1).map((k) => DAYS[k]), opens, closes };
  }).filter(Boolean);
  const cities = (S.contact.serviceArea.en || "").split("·").map((c) => c.trim()).filter(Boolean);
  const business = {
    "@type": "HomeAndConstructionBusiness", "@id": URL + "#business",
    name: t(S.business.name), url: URL, image: URL + "og-image.jpg", logo: URL + "og-image.jpg",
    description: t(S.seo.description), slogan: t(S.business.tagline),
    telephone: S.contact.phoneLink, email: S.contact.email || undefined,
    priceRange: "$$", currenciesAccepted: "CAD", foundingDate: String(S.business.founded),
    address: { "@type": "PostalAddress", addressLocality: "Toronto", addressRegion: "ON", addressCountry: "CA" },
    areaServed: cities.map((name) => ({ "@type": "City", name })),
    openingHoursSpecification: hours,
    knowsLanguage: ["en", "zh"],
    sameAs: [S.contact.instagram, S.contact.facebook].filter(Boolean),
    hasOfferCatalog: {
      "@type": "OfferCatalog", name: t(S.seo.title),
      itemListElement: S.services.map((s) => ({
        "@type": "Offer",
        itemOffered: { "@type": "Service", name: t(s.name), description: t(s.blurb), serviceType: "Real estate sign installation", areaServed: "Greater Toronto Area" },
        priceSpecification: { "@type": "PriceSpecification", price: s.price, minPrice: s.price, priceCurrency: "CAD" },
      })),
    },
  };
  return {
    "@context": "https://schema.org",
    "@graph": [
      business,
      { "@type": "WebSite", "@id": URL + "#website", url: URL, name: t(S.business.name), inLanguage: ["en", "zh-Hans"], publisher: { "@id": URL + "#business" } },
      { "@type": "FAQPage", "@id": URL + "#faq", mainEntity: S.faq.map((f) => ({ "@type": "Question", name: t(f.q), acceptedAnswer: { "@type": "Answer", text: t(f.a) } })) },
    ],
  };
};
