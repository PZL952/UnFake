import { describe, expect, it } from "vitest";
import { contactLinks, extractProducts, extractShopFacts, parsePrices, visibleText } from "../src/discovery/shopFacts";

// Fictional shop (fixture-*), modelled on a WooCommerce category page.
const BASE = "https://fixture-glunder.example/product-category/kleding/";
const card = (name: string, was: string, now: string, slug: string) => `
<li class="product type-product status-publish instock">
  <a href="/product/${slug}/" class="woocommerce-LoopProduct-link"><img src="/zorbaqet/${slug}.jpg" alt="">
  <h2 class="woocommerce-loop-product__title">${name}</h2>
  <span class="price"><del aria-hidden="true"><span class="woocommerce-Price-amount amount"><bdi><span class="woocommerce-Price-currencySymbol">&euro;</span>${was}</bdi></span></del>
  <ins><span class="woocommerce-Price-amount amount"><bdi><span class="woocommerce-Price-currencySymbol">&euro;</span>${now}</bdi></span></ins></span></a>
</li>`;
const category = `<html><head><title>Sale Fixture Toys Kinderkleding</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":"x"},
{"@type":"Product","name":"Fixture Toys Knuffel Konijn","image":["/img/konijn.jpg"],"offers":{"@type":"Offer","price":"14.95","priceCurrency":"EUR"}}]}</script>
<script>var cart = {"items":[]};</script></head><body>
<ul class="products">${card("Fixture Toys Romper Bloemen", "59,95", "17,95", "romper")}${card("Fixture Toys Knuffel Konijn", "39,95", "14,95", "konijn")}${card("Slaapzak Sterren", "79,00", "24,00", "slaapzak")}</ul>
<footer><a href="/contact/">Contact</a> <a href="/algemene-voorwaarden/">Voorwaarden</a> <a href="https://other.example/impressum">Elders</a> <a href="/">Home</a></footer>
</body></html>`;

describe("products on a page", () => {
  const products = extractProducts(category, BASE, ["Fixture Toys"]);

  it("reads structured data and product cards, without duplicates", () => {
    expect(products.map((p) => p.name)).toEqual(["Fixture Toys Knuffel Konijn", "Fixture Toys Romper Bloemen", "Slaapzak Sterren"]);
    expect(products[0]).toMatchObject({ via: "json-ld", price: 14.95, currency: "EUR", image: "https://fixture-glunder.example/img/konijn.jpg" });
  });

  it("keeps old and new price and computes the discount", () => {
    expect(products[1]).toMatchObject({ price: 17.95, oldPrice: 59.95, discountPct: 70, mentionsBrand: true, url: "https://fixture-glunder.example/product/romper/" });
    expect(products[2]).toMatchObject({ mentionsBrand: false, discountPct: 70 });
  });

  it("parses European and other price formats", () => {
    expect(parsePrices("€ 17,95 en 1.299,00 € en EUR 18 en €24.50")).toEqual([17.95, 1299, 18, 24.5]);
  });
});

describe("nested WooCommerce theme cards", () => {
  const srcset = Array.from({ length: 60 }, (_, i) => `https://fixture-glunder.example/img/x-${i}.webp ${i}w`).join(", ");
  const card = (name: string, price: string, old?: string) =>
    `<div class="product-small col product type-product sale"><div class="col-inner"><div class="product-small box"><a href="/product/${name.length}/"><img data-srcset="${srcset}" alt="${name}"></a></div>
    <div class="box-text"><p class="name product-title"><a href="/product/${name.length}/">${name}</a></p>
    <span class="price">${old ? `<del><span>&euro;</span>${old}</del> <ins><span>&euro;</span>${price}</ins>` : `<span>&euro;</span>${price}`}</span></div></div></div>`;
  const html = `<ul><li class="menu-item menu-item-object-product_cat">Thuis</li></ul>${card("Fixture Brand Boxkleed &#8211; Beige", "28.69", "41.22")}${card("Fixture Brand Speelkleed &#x2013; Wit", "42.68")}`;
  it("reads every card once, past long image attributes, and decodes numeric entities", () => {
    const ps = extractProducts(html, "https://fixture-glunder.example/c/thuis/", ["Fixture Brand"]);
    expect(ps.map((p) => [p.name, p.price, p.oldPrice, p.discountPct, p.mentionsBrand])).toEqual([
      ["Fixture Brand Boxkleed – Beige", 28.69, 41.22, 30, true],
      ["Fixture Brand Speelkleed – Wit", 42.68, undefined, undefined, true],
    ]);
  });
});

describe("shop details", () => {
  it("finds same-site contact and terms links, best first", () => {
    expect(contactLinks(category, BASE)).toEqual(["https://fixture-glunder.example/contact/", "https://fixture-glunder.example/algemene-voorwaarden/"]);
  });

  it("reads KvK, VAT, mail domain, payments and returns, and keeps no addresses", () => {
    const contact = visibleText(`<html><body><script>var x="KvK 99999999"</script>
      <p>Fixture Glunder, KvK-nummer: 12345678, BTW NL001234567B01</p>
      <p>Mail ons: fixture.shop.service@gmail.com of bel +31 6 12345678</p>
      <p>Betalen met iDEAL, PayPal of Bitcoin. Retourneren binnen 14 dagen.</p></body></html>`);
    expect(contact).not.toContain("99999999");
    const f = extractShopFacts([{ url: "https://fixture-glunder.example/contact/", text: contact }]);
    expect(f).toEqual({
      kvk: ["12345678"],
      vat: ["NL001234567B01"],
      emailDomains: ["gmail.com"],
      freeMailContact: true,
      payments: ["iDEAL", "PayPal", "Crypto"],
      returnPolicy: true,
      sources: ["https://fixture-glunder.example/contact/"],
    });
    expect(JSON.stringify(f)).not.toMatch(/fixture\.shop\.service|12345678\b.*6 12/);
  });
});
