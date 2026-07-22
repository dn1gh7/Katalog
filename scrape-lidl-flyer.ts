/**
 * scrape-lidl-flyer.ts
 *
 * Downloads every page of a Lidl "Prospekt" (flyer) and extracts product
 * data (name, price, unit price, discount, validity) using the Claude API
 * vision capability.
 *
 * WHY PLAYWRIGHT:
 * The Lidl flyer viewer (lidl.de/l/prospekte/.../view/flyer/page/N) is a
 * JS-rendered single page app — the page image isn't in the initial HTML,
 * it's loaded dynamically. A plain fetch() will only get you an empty shell.
 * Playwright runs a real headless browser so we can wait for the page image
 * to actually load, then intercept the network response for it.
 *
 * HEURISTIC USED TO FIND THE FLYER IMAGE:
 * We listen to every "image" response the page makes while it loads, and
 * assume the flyer scan is the *largest* one (by content-length). This is
 * usually true because logos/icons/nav chrome are all much smaller than a
 * full-page product scan. If this grabs the wrong image on your flyer,
 * open DevTools > Network > Img on the real page, find the correct request,
 * and tighten IMAGE_URL_FILTER below (e.g. a regex matching the CDN path).
 *
 * SETUP:
 *   npm install playwright @anthropic-ai/sdk
 *   npx playwright install chromium
 *   export ANTHROPIC_API_KEY=sk-ant-...
 *   npx tsx scrape-lidl-flyer.ts
 */

import { chromium, type Response as PWResponse } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";

// ---- Config -----------------------------------------------------------

const FLYER_START_URL =
  "https://www.lidl.de/l/prospekte/aktionsprospekt-06-07-2026-11-07-2026-303739/view/flyer/page/1?_ab=1&lf=HHZ";

const OUT_DIR = "./flyer-pages";
const PRODUCTS_OUT_FILE = "./products.json";
const MAX_PAGES = 40; // safety cap; loop stops earlier if a page fails to load
const NETWORK_IDLE_WAIT_MS = 3000; // how long to watch for image responses per page

// Optional: tighten this if the "largest image" heuristic grabs the wrong
// thing on your flyer (e.g. /^https:\/\/flyer-cdn\.lidl\.de\//)
const IMAGE_URL_FILTER: RegExp | null = null;

// ---- Types --------------------------------------------------------------

// Keep this list in sync with whatever category filter/UI you build.
// Adding/removing values here just changes what the model is allowed to pick from.
const CATEGORIES = [
  "obst_gemuese", // fruits & vegetables
  "fleisch_wurst", // meat & sausages
  "fisch", // fish & seafood
  "milchprodukte", // dairy, cheese, eggs
  "brot_backwaren", // bread & baked goods
  "tiefkuehl", // frozen
  "getraenke", // drinks
  "suesswaren_snacks", // sweets & snacks
  "vorratsschrank", // pantry/dry goods
  "pflanzen_garten", // plants & garden
  "haushalt", // household items/cleaning
  "drogerie_kosmetik", // drugstore/cosmetics
  "elektronik", // electronics
  "textilien", // clothing/textiles
  "sonstiges", // catch-all
] as const;

type Category = (typeof CATEGORIES)[number];

interface ExtractedProduct {
  name: string; // name exactly as printed on the flyer
  canonicalName: string; // normalized, lowercase, brand/size/marketing stripped — used to match this product across different flyers for favoriting
  category: Category;
  price: number | null;
  unitPrice: string | null;
  discountPercent: number | null;
  validFrom: string | null;
  validTo: string | null;
  page: number;
}

// ---- Step 1: download rendered flyer pages as images ---------------------

async function downloadFlyerPages(
  startUrl: string,
  outDir: string,
  maxPages: number
): Promise<string[]> {
  await fs.mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const savedFiles: string[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const url = startUrl.replace(/page\/\d+/, `page/${pageNum}`);
    console.log(`\n[page ${pageNum}] loading ${url}`);

    const candidates: { url: string; size: number }[] = [];
    const onResponse = (response: PWResponse) => {
      const req = response.request();
      if (req.resourceType() !== "image") return;
      const respUrl = response.url();
      if (IMAGE_URL_FILTER && !IMAGE_URL_FILTER.test(respUrl)) return;
      const len = parseInt(response.headers()["content-length"] ?? "0", 10);
      candidates.push({ url: respUrl, size: len });
    };
    page.on("response", onResponse);

    let loaded = true;
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
      // give lazy-loaded images time to fire
      await page.waitForTimeout(NETWORK_IDLE_WAIT_MS);
    } catch (err) {
      console.log(`[page ${pageNum}] failed to load (${(err as Error).message}) — assuming end of flyer`);
      loaded = false;
    }
    page.off("response", onResponse);

    if (!loaded) break;

    if (candidates.length === 0) {
      console.log(`[page ${pageNum}] no image responses captured — stopping`);
      break;
    }

    candidates.sort((a, b) => b.size - a.size);
    const best = candidates[0];
    console.log(`[page ${pageNum}] picked image (${best.size} bytes): ${best.url}`);

    const res = await page.request.get(best.url);
    if (!res.ok()) {
      console.log(`[page ${pageNum}] download failed with status ${res.status()} — stopping`);
      break;
    }

    const buffer = await res.body();
    const ext = best.url.match(/\.(jpg|jpeg|png|webp)(\?|$)/i)?.[1] ?? "jpg";
    const filePath = path.join(outDir, `page-${String(pageNum).padStart(2, "0")}.${ext}`);
    await fs.writeFile(filePath, buffer);
    savedFiles.push(filePath);
    console.log(`[page ${pageNum}] saved -> ${filePath}`);
  }

  await browser.close();
  return savedFiles;
}

// ---- Step 2: send each page image to Claude for product extraction -------

const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY from env

function mediaTypeFor(filePath: string): "image/jpeg" | "image/png" | "image/webp" {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

async function extractProductsFromImage(
  filePath: string,
  pageNum: number
): Promise<ExtractedProduct[]> {
  const imageBuffer = await fs.readFile(filePath);
  const base64 = imageBuffer.toString("base64");

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaTypeFor(filePath),
              data: base64,
            },
          },
          {
            type: "text",
            text: `Das ist eine Seite aus einem Lidl-Prospekt. Extrahiere ALLE sichtbaren Produkte.
Antworte NUR mit einem JSON-Array (kein Markdown, kein Fließtext) in diesem Format:

[
  {
    "name": "Produktname exakt wie im Prospekt abgedruckt, inkl. Marke",
    "canonicalName": "normalisierter Name zum Wiedererkennen über mehrere Prospekte hinweg",
    "category": "eine der erlaubten Kategorien",
    "price": 2.99,
    "unitPrice": "1 kg = 4.99 €" oder null,
    "discountPercent": 20 oder null,
    "validFrom": "2026-07-06" oder null,
    "validTo": "2026-07-11" oder null
  }
]

Regeln für "canonicalName":
- Kleinbuchstaben, keine Marke, keine Verpackungsgröße/Menge, keine Werbe-Zusätze ("frisch", "neu", "Aktion").
- Ziel: Dasselbe Produkt soll in unterschiedlichen Prospekten (unterschiedliche Formulierung, Marke oder Packungsgröße) denselben canonicalName ergeben, damit Nutzer es als Favorit wiedererkennen können.
- Beispiel: name "REWE Bio Bananen 1kg-Netz" -> canonicalName "bananen". name "Chiquita Bananen lose" -> canonicalName ebenfalls "bananen".
- Bei Nicht-Lebensmitteln analog: name "Gardena Gartenschlauch 20m" -> canonicalName "gartenschlauch".

Regeln für "category": wähle GENAU einen Wert aus dieser Liste: ${CATEGORIES.join(", ")}.
Nutze "sonstiges" nur, wenn wirklich keine andere Kategorie passt.

Wenn ein Feld nicht erkennbar ist, setze es auf null (außer canonicalName/category, die immer gesetzt werden müssen). Wenn keine Produkte auf der Seite sind, gib [] zurück.`,
          },
        ],
      },
    ],
  });

  const textBlock = message.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") return [];

  const cleaned = textBlock.text.replace(/```json|```/g, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as Omit<ExtractedProduct, "page">[];
    return parsed.map((p) => ({
      ...p,
      category: (CATEGORIES as readonly string[]).includes(p.category)
        ? p.category
        : ("sonstiges" as Category),
      page: pageNum,
    }));
  } catch (err) {
    console.error(`[page ${pageNum}] failed to parse model output as JSON:`, err);
    console.error("Raw output was:", cleaned);
    return [];
  }
}

// ---- Main -----------------------------------------------------------------

async function main() {
  console.log("Step 1: downloading flyer pages via headless browser...");
  const files = await downloadFlyerPages(FLYER_START_URL, OUT_DIR, MAX_PAGES);
  console.log(`\nDownloaded ${files.length} page image(s).`);

  if (files.length === 0) {
    console.log("No pages downloaded — nothing to extract. Check IMAGE_URL_FILTER / selectors.");
    return;
  }

  console.log("\nStep 2: extracting products via Claude vision...");
  const allProducts: ExtractedProduct[] = [];
  for (let i = 0; i < files.length; i++) {
    const pageNum = i + 1;
    console.log(`[page ${pageNum}] extracting...`);
    const products = await extractProductsFromImage(files[i], pageNum);
    console.log(`[page ${pageNum}] found ${products.length} product(s)`);
    allProducts.push(...products);
    // gentle pacing to avoid rate limits
    await new Promise((r) => setTimeout(r, 500));
  }

  await fs.writeFile(PRODUCTS_OUT_FILE, JSON.stringify(allProducts, null, 2), "utf-8");
  console.log(`\nDone. Extracted ${allProducts.length} product(s) total -> ${PRODUCTS_OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
