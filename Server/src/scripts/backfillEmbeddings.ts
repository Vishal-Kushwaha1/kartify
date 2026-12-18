import "dotenv/config";
import { eq, isNull } from "drizzle-orm";
import { db } from "../db/db.js";
import { product } from "../models/product.js";
import { generateProductEmbedding } from "../utils/gemini.js";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const run = async () => {
  const productsToBackfill = await db
    .select({
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category,
    })
    .from(product)
    .where(isNull(product.embedding));

  console.log(`Found ${productsToBackfill.length} products without embeddings.`);

  let success = 0;
  let failed = 0;

  for (const item of productsToBackfill) {
    const embedding = await generateProductEmbedding({
      name: item.name,
      description: item.description,
      category: item.category,
    });

    if (embedding) {
      await db
        .update(product)
        .set({ embedding })
        .where(eq(product.id, item.id));
      success++;
      console.log(`[${success}/${productsToBackfill.length}] Embedded: ${item.name}`);
    } else {
      failed++;
      console.warn(`Failed to embed: ${item.name} (${item.id})`);
    }

    // Gentle pacing to avoid hitting Gemini free-tier RPM limits
    await sleep(200);
  }

  console.log(`Backfill complete. Success: ${success}, Failed: ${failed}`);
  process.exit(0);
};

run().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
