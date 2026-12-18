import "dotenv/config";
import fs from "fs";
import path from "path";
import { eq, inArray } from "drizzle-orm";
import { db } from "../db/db.js";
import redis from "../db/redis.js";
import { product } from "../models/product.js";
import { seller } from "../models/seller.js";

const SEED_HISTORY_PATH = path.resolve(".seed-history.json");

type SeedProductInput = {
  name: string;
  description: string;
  price: number;
  stock: number;
  category: string[];
  image: string[];
};

const VARIANTS = [
  { label: "Standard Edition", priceFactor: 1.0 },
  { label: "Pro Edition", priceFactor: 1.25 },
  { label: "Classic Black", priceFactor: 1.05 },
  { label: "Pearl White", priceFactor: 1.05 },
  { label: "Value Pack", priceFactor: 1.4 },
  { label: "Limited Series", priceFactor: 1.15 },
];

const toRealisticInr = (usdOrInr: number, isUsd = true): number => {
  const base = isUsd ? usdOrInr * 85 : usdOrInr;
  const rounded = Math.max(Math.round(base / 50) * 50 - 1, 99);
  return rounded;
};

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const loadFromFile = (filePath: string, limit: number): SeedProductInput[] => {
  const absPath = path.resolve(filePath);
  const raw = fs.readFileSync(absPath, "utf-8");

  if (absPath.endsWith(".json")) {
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : parsed.products || [];
    return arr.slice(0, limit).map((item: any) => ({
      name: String(item.name || item.title || item.product_name || "Product").slice(0, 140),
      description: String(item.description || "").slice(0, 600),
      price: Math.max(Number(item.price || item.discounted_price || item.retail_price || 499), 1),
      stock: Number(item.stock ?? Math.floor(Math.random() * 60) + 5),
      category: Array.isArray(item.category)
        ? item.category
        : [String(item.category || "General")],
      image: Array.isArray(item.image || item.images)
        ? (item.image || item.images).filter(Boolean)
        : item.image
          ? [String(item.image)]
          : [],
    }));
  }

  // CSV parsing
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const nameIdx = idx(["name", "title", "product_name"]);
  const descIdx = idx(["description", "desc", "product_specifications"]);
  const priceIdx = idx(["discounted_price", "price", "retail_price"]);
  const stockIdx = idx(["stock", "quantity"]);
  const catIdx = idx(["category", "product_category_tree", "categories"]);
  const imgIdx = idx(["image", "images", "image_url"]);

  const items: SeedProductInput[] = [];
  for (let i = 1; i < lines.length && items.length < limit; i++) {
    const cols = parseCsvLine(lines[i]!);
    const name = nameIdx >= 0 ? cols[nameIdx] : "";
    if (!name) continue;

    const rawPrice = priceIdx >= 0 ? Number(String(cols[priceIdx]).replace(/[^0-9.]/g, "")) : 499;
    const rawImg = imgIdx >= 0 ? cols[imgIdx] || "" : "";
    const images = rawImg
      .replace(/[\[\]"]/g, "")
      .split(/[|,]/)
      .map((s) => s.trim())
      .filter((s) => s.startsWith("http"));

    const rawCat = catIdx >= 0 ? cols[catIdx] || "General" : "General";
    const categories = rawCat
      .replace(/[\[\]"]/g, "")
      .split(/>>|,|\|/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);

    if (images.length === 0) continue;

    items.push({
      name: name.slice(0, 140),
      description: (descIdx >= 0 ? cols[descIdx] : "")?.slice(0, 600) || "",
      price: rawPrice > 0 ? rawPrice : 499,
      stock: stockIdx >= 0 && Number(cols[stockIdx]) >= 0 ? Number(cols[stockIdx]) : Math.floor(Math.random() * 50) + 10,
      category: categories.length ? categories : ["General"],
      image: images.slice(0, 5),
    });
  }
  return items;
};

const fetchPublicCatalog = async (targetCount: number): Promise<SeedProductInput[]> => {
  console.log("Fetching real products from DummyJSON & FakeStoreAPI...");
  const [dummyRes, fakeRes] = await Promise.all([
    fetch("https://dummyjson.com/products?limit=0").then(
      (r) => r.json() as Promise<{ products?: any[] }>,
    ),
    fetch("https://fakestoreapi.com/products").then(
      (r) => r.json() as Promise<any[]>,
    ),
  ]);

  const baseItems: SeedProductInput[] = [];

  for (const p of dummyRes?.products || []) {
    const imgs: string[] = Array.isArray(p.images) && p.images.length > 0
      ? p.images
      : p.thumbnail
        ? [p.thumbnail]
        : [];
    if (!imgs.length) continue;

    baseItems.push({
      name: p.title,
      description: p.description || "",
      price: toRealisticInr(Number(p.price || 15), true),
      stock: Number(p.stock ?? 25),
      category: [p.category, p.brand].filter(Boolean).map((s: string) => String(s).trim()),
      image: imgs.slice(0, 5),
    });
  }

  for (const p of Array.isArray(fakeRes) ? fakeRes : []) {
    if (!p.image) continue;
    baseItems.push({
      name: p.title,
      description: p.description || "",
      price: toRealisticInr(Number(p.price || 20), true),
      stock: Math.floor(Math.random() * 40) + 10,
      category: p.category ? [String(p.category)] : ["General"],
      image: [p.image],
    });
  }

  if (baseItems.length === 0) {
    throw new Error("Could not fetch products from public APIs");
  }

  const finalItems: SeedProductInput[] = [...baseItems];
  let variantIdx = 0;

  while (finalItems.length < targetCount) {
    const variant = VARIANTS[variantIdx % VARIANTS.length]!;
    for (const base of baseItems) {
      if (finalItems.length >= targetCount) break;
      finalItems.push({
        name: `${base.name} (${variant.label})`,
        description: base.description,
        price: toRealisticInr(base.price * variant.priceFactor, false),
        stock: Math.floor(Math.random() * 60) + 5,
        category: base.category,
        image: base.image,
      });
    }
    variantIdx++;
  }

  return finalItems.slice(0, targetCount);
};

const clearProductRedisCache = async (sellerUserId?: string) => {
  const pageKeys = await redis.keys("products:page:*");
  const keysToDel = [...pageKeys, "products:categories"];
  if (sellerUserId) keysToDel.push(`seller:${sellerUserId}:products`);
  if (keysToDel.length > 0) {
    await redis.del(...keysToDel);
  }
};

const undoSeed = async () => {
  if (!fs.existsSync(SEED_HISTORY_PATH)) {
    console.log("No .seed-history.json found. Nothing to undo.");
    process.exit(0);
  }

  const history = JSON.parse(fs.readFileSync(SEED_HISTORY_PATH, "utf-8")) as {
    ids?: string[];
    sellerUserId?: string;
  };
  const ids = history.ids || [];
  if (ids.length === 0) {
    console.log("No seeded product IDs found.");
    process.exit(0);
  }

  const BATCH = 200;
  let deleted = 0;
  for (let i = 0; i < ids.length; i += BATCH) {
    const chunk = ids.slice(i, i + BATCH);
    await db.delete(product).where(inArray(product.id, chunk));
    deleted += chunk.length;
  }

  await clearProductRedisCache(history.sellerUserId);
  fs.unlinkSync(SEED_HISTORY_PATH);
  console.log(`Reverted! Deleted ${deleted} seeded products.`);
  process.exit(0);
};

const run = async () => {
  const args = process.argv.slice(2);
  if (args.includes("--undo")) {
    await undoSeed();
    return;
  }

  const fileArg = args.find((a) => a.startsWith("--file="))?.split("=")[1];
  const countArg = Number(args.find((a) => a.startsWith("--count="))?.split("=")[1] || 1000);
  const sellerIdArg = args.find((a) => a.startsWith("--sellerId="))?.split("=")[1];

  const sellerRows = sellerIdArg
    ? await db.select().from(seller).where(eq(seller.id, sellerIdArg))
    : await db.select().from(seller).where(eq(seller.isVerified, true)).limit(1);

  const targetSeller = sellerRows[0];
  if (!targetSeller) {
    console.error(
      "No verified seller found in DB. Please approve at least 1 seller in Admin Dashboard first (or pass --sellerId=<id>).",
    );
    process.exit(1);
  }

  const items = fileArg
    ? loadFromFile(fileArg, countArg)
    : await fetchPublicCatalog(countArg);

  console.log(
    `Inserting ${items.length} products for seller "${targetSeller.storeName}"...`,
  );

  const BATCH_SIZE = 100;
  const insertedIds: string[] = [];

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE).map((item) => ({
      name: item.name,
      description: item.description,
      price: item.price,
      stock: item.stock,
      category: item.category,
      image: item.image,
      isActive: true,
      sellerId: targetSeller.id,
      userId: targetSeller.userId,
    }));

    const rows = await db
      .insert(product)
      .values(batch)
      .returning({ id: product.id });
    for (const r of rows) insertedIds.push(r.id);
    console.log(`Inserted ${insertedIds.length}/${items.length} products`);
  }

  fs.writeFileSync(
    SEED_HISTORY_PATH,
    JSON.stringify({ ids: insertedIds, sellerUserId: targetSeller.userId }),
  );

  await clearProductRedisCache(targetSeller.userId);

  console.log(
    `Done! Successfully seeded ${insertedIds.length} products. Run "npm run unseed:products" anytime to revert.`,
  );
  process.exit(0);
};

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
