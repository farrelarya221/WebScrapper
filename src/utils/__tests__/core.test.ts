import { describe, expect, it } from "vitest";
import {
  isValidBusinessHeading,
  parseRatingAndReviews,
} from "../../content/selectors";
import {
  SOCIAL_ONLY_DOMAINS,
  classifyWebsite,
  cleanWebsiteUrl,
} from "../classifier";
import {
  appendLeadUnique,
  createLeadId,
  isDuplicateLead,
  isGoogleMapsUrl,
  normalizeMapsUrl,
} from "../dedupe";
import { leadsToCsv, leadsToJson } from "../exporter";
import {
  buildWhatsAppOutreachUrl,
  normalizePhoneToWaLink,
  renderOutreachMessage,
} from "../phone";
import type { BusinessLead } from "../types";

describe("classifier.ts", () => {
  it("mengklasifikasikan string kosong sebagai no_website", () => {
    expect(classifyWebsite("")).toBe("no_website");
    expect(classifyWebsite("   ")).toBe("no_website");
    expect(classifyWebsite(null)).toBe("no_website");
    expect(classifyWebsite(undefined)).toBe("no_website");
  });

  it("mengklasifikasikan seluruh domain sosmed/marketplace dan subdomainnya sebagai social_only", () => {
    for (const domain of SOCIAL_ONLY_DOMAINS) {
      expect(classifyWebsite(`https://${domain}/toko`)).toBe("social_only");
      expect(classifyWebsite(`https://www.${domain}/toko`)).toBe("social_only");
      expect(classifyWebsite(`https://m.${domain}/toko`)).toBe("social_only");
      expect(classifyWebsite(`https://api.${domain}/send`)).toBe("social_only");
      expect(classifyWebsite(`https://sub.${domain}/page`)).toBe("social_only");
    }
  });

  it("membuka Google redirect /url?q= sebelum klasifikasi", () => {
    const redirectUrl =
      "https://www.google.com/url?q=https://www.instagram.com/klinikgigi.jogja/&opi=123";
    expect(cleanWebsiteUrl(redirectUrl)).toBe(
      "https://www.instagram.com/klinikgigi.jogja/",
    );
    expect(classifyWebsite(redirectUrl)).toBe("social_only");
  });

  it("mengklasifikasikan website mandiri sebagai has_website", () => {
    expect(classifyWebsite("https://klinikgigisehat.co.id")).toBe("has_website");
    expect(classifyWebsite("www.kontraktorjogja.com")).toBe("has_website");
    expect(classifyWebsite("https://myinstagramstore.com")).toBe("has_website");
  });
});

describe("phone.ts", () => {
  it("menormalisasi nomor HP Indonesia berbagai format ke wa.me/628...", () => {
    expect(normalizePhoneToWaLink("0812-3456-7890")).toBe(
      "https://wa.me/6281234567890",
    );
    expect(normalizePhoneToWaLink("+62 813 9876 5432")).toBe(
      "https://wa.me/6281398765432",
    );
    expect(normalizePhoneToWaLink("6285712345678")).toBe(
      "https://wa.me/6285712345678",
    );
    expect(normalizePhoneToWaLink("81234567890")).toBe(
      "https://wa.me/6281234567890",
    );
    expect(normalizePhoneToWaLink("(0821) 1122 3344")).toBe(
      "https://wa.me/6282111223344",
    );
  });

  it("mengembalikan string kosong untuk telepon rumah dan nomor tidak valid", () => {
    expect(normalizePhoneToWaLink("(0274) 512345")).toBe("");
    expect(normalizePhoneToWaLink("021-5551234")).toBe("");
    expect(normalizePhoneToWaLink("022 4231234")).toBe("");
    expect(normalizePhoneToWaLink("08123")).toBe("");
    expect(normalizePhoneToWaLink("")).toBe("");
  });

  it("merender template pesan dan URL WhatsApp dengan placeholder {name} dan {category}", () => {
    const template =
      "Halo {name}, apakah butuh website untuk {category}?";
    const msg = renderOutreachMessage(template, {
      name: "Bengkel Maju",
      category: "Bengkel Mobil",
    });
    expect(msg).toBe("Halo Bengkel Maju, apakah butuh website untuk Bengkel Mobil?");

    const url = buildWhatsAppOutreachUrl("https://wa.me/6281234567890", template, {
      name: "Bengkel Maju",
      category: "Bengkel Mobil",
    });
    expect(url).toBe(
      `https://wa.me/6281234567890?text=${encodeURIComponent(msg)}`,
    );
    expect(buildWhatsAppOutreachUrl("", template, { name: "X", category: "Y" })).toBe(
      "",
    );
  });
});

describe("exporter.ts", () => {
  const sampleLead: BusinessLead = {
    id: "place:0x1:0x2",
    name: 'Klinik "Sehat", Yogyakarta',
    category: "Klinik Gigi",
    rating: null,
    reviewCount: Number.NaN,
    phone: "(0274) 512345",
    waLink: "",
    address: "Jl. Kaliurang Km 5, Sleman\nDIY",
    website: "",
    websiteStatus: "no_website",
    mapsUrl: "https://www.google.com/maps/place/Klinik+Sehat",
    scrapedAt: "2026-12-14T12:00:00.000Z",
  };

  it("menghasilkan CSV dengan UTF-8 BOM, kolom lengkap, dan bebas NaN/undefined", () => {
    const csv = leadsToCsv([sampleLead]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).not.toContain("NaN");
    expect(csv).not.toContain("undefined");

    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe(
      "name,category,rating,reviewCount,phone,waLink,address,website,websiteStatus,mapsUrl",
    );
    expect(lines[1]).toContain('"Klinik ""Sehat"", Yogyakarta"');
    expect(lines[1]).toContain('"Jl. Kaliurang Km 5, Sleman DIY"');
    expect(lines[1]).toContain(",0,");
  });

  it("menghasilkan JSON terformat rapi", () => {
    const json = leadsToJson([sampleLead]);
    const parsed = JSON.parse(json) as BusinessLead[];
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe('Klinik "Sehat", Yogyakarta');
  });
});

describe("dedupe.ts", () => {
  const baseLead: BusinessLead = {
    id: createLeadId(
      "https://www.google.com/maps/place/A/@-7.7,110.3/data=!4m6!3m5!1s0x2e7a:0x99?authuser=0",
      "Kopi Nusantara",
      "Jl. Malioboro No. 10, Yogyakarta",
    ),
    name: "Kopi Nusantara",
    category: "Kedai Kopi",
    rating: 4.6,
    reviewCount: 120,
    phone: "081234567890",
    waLink: "https://wa.me/6281234567890",
    address: "Jl. Malioboro No. 10, Yogyakarta",
    website: "",
    websiteStatus: "no_website",
    mapsUrl:
      "https://www.google.com/maps/place/Kopi+Nusantara/@-7.7,110.3/data=!4m6!3m5!1s0x2e7a:0x99",
    scrapedAt: "2026-12-14T12:00:00.000Z",
  };

  it("menormalisasi URL Maps dengan membuang query parameter", () => {
    expect(
      normalizeMapsUrl(
        "https://www.google.com/maps/place/Toko+A/@-7.7,110.3?hl=id&entry=ttu",
      ),
    ).toBe("https://www.google.com/maps/place/Toko+A/@-7.7,110.3");
  });

  it("mendeteksi duplikat dari iklan/sponsored berdasarkan pasangan nama + alamat", () => {
    const sponsoredCopy: BusinessLead = {
      ...baseLead,
      id: "place:0xdifferent:0x123",
      mapsUrl: "https://www.google.com/maps/place/Kopi+Nusantara/sponsored",
      name: "  kopi   nusantara ",
      address: "Jl. Malioboro No. 10, Yogyakarta",
    };
    expect(isDuplicateLead([baseLead], sponsoredCopy)).toBe(true);
    expect(appendLeadUnique([baseLead], sponsoredCopy)).toHaveLength(1);
  });

  it("mendeteksi URL Google Maps yang valid", () => {
    expect(isGoogleMapsUrl("https://www.google.com/maps/search/klinik")).toBe(true);
    expect(isGoogleMapsUrl("https://maps.google.com/?q=jogja")).toBe(true);
    expect(isGoogleMapsUrl("https://www.google.com/search?q=klinik")).toBe(false);
    expect(isGoogleMapsUrl("https://example.com")).toBe(false);
    expect(isGoogleMapsUrl(undefined)).toBe(false);
  });
});

describe("selectors.ts - parseRatingAndReviews", () => {
  it("mem-parsing format bahasa Indonesia (koma desimal & titik ribuan)", () => {
    expect(
      parseRatingAndReviews("4,8 (1.234)", ["4,8 bintang", "1.234 ulasan"]),
    ).toEqual({ rating: 4.8, reviewCount: 1234 });
  });

  it("mem-parsing format bahasa Inggris (titik desimal & koma ribuan)", () => {
    expect(
      parseRatingAndReviews("4.7 (2,560)", ["4.7 stars", "2,560 reviews"]),
    ).toEqual({ rating: 4.7, reviewCount: 2560 });
  });

  it("menangani bisnis tanpa ulasan tanpa menghasilkan NaN", () => {
    expect(parseRatingAndReviews("", [])).toEqual({
      rating: null,
      reviewCount: 0,
    });
    expect(parseRatingAndReviews("Belum ada ulasan", [])).toEqual({
      rating: null,
      reviewCount: 0,
    });
  });

  it("mengabaikan heading daftar umum seperti Hasil / Results", () => {
    expect(isValidBusinessHeading("Hasil")).toBe(false);
    expect(isValidBusinessHeading("Results")).toBe(false);
    expect(isValidBusinessHeading("")).toBe(false);
    expect(isValidBusinessHeading("Klinik Gigi Kanina Maguwo")).toBe(true);
  });
});
