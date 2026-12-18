import "dotenv/config";
import crypto from "crypto";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/db.js";
import redis from "../db/redis.js";
import { account } from "../models/account.js";
import { address } from "../models/address.js";
import { discount } from "../models/discount.js";
import { order } from "../models/order.js";
import { orderItem } from "../models/orderItem.js";
import { payment } from "../models/payment.js";
import { product } from "../models/product.js";
import { review } from "../models/review.js";
import { seller } from "../models/seller.js";
import { shipment } from "../models/shipment.js";
import { supportTicket } from "../models/supportTicket.js";
import { user } from "../models/user.js";
import { userActivity } from "../models/userActivity.js";
import { wishlist } from "../models/wishlist.js";

const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan",
  "Krishna", "Ishaan", "Shaurya", "Atharva", "Kabir", "Rohan", "Karan",
  "Ananya", "Diya", "Saanvi", "Aadhya", "Pari", "Myra", "Meera", "Riya",
  "Priya", "Neha", "Pooja", "Kavya", "Sneha", "Nisha", "Tanvi",
];

const LAST_NAMES = [
  "Sharma", "Verma", "Gupta", "Singh", "Patel", "Kumar", "Joshi", "Mehta",
  "Malhotra", "Kapoor", "Nair", "Reddy", "Iyer", "Rao", "Desai", "Agarwal",
  "Chauhan", "Bansal", "Mishra", "Yadav",
];

const CITIES = [
  { city: "Mumbai", state: "Maharashtra", pin: "400001", lat: "19.0760000", lng: "72.8777000" },
  { city: "New Delhi", state: "Delhi", pin: "110001", lat: "28.6139000", lng: "77.2090000" },
  { city: "Bengaluru", state: "Karnataka", pin: "560001", lat: "12.9716000", lng: "77.5946000" },
  { city: "Hyderabad", state: "Telangana", pin: "500001", lat: "17.3850000", lng: "78.4867000" },
  { city: "Pune", state: "Maharashtra", pin: "411001", lat: "18.5204000", lng: "73.8567000" },
  { city: "Jaipur", state: "Rajasthan", pin: "302001", lat: "26.9124000", lng: "75.7873000" },
  { city: "Lucknow", state: "Uttar Pradesh", pin: "226001", lat: "26.8467000", lng: "80.9462000" },
  { city: "Ahmedabad", state: "Gujarat", pin: "380001", lat: "23.0225000", lng: "72.5714000" },
];

const STORE_TEMPLATES = [
  { name: "TechBazaar India", desc: "Authentic gadgets, laptops, and smart accessories.", loc: "Bengaluru, Karnataka" },
  { name: "UrbanThreads Studio", desc: "Contemporary fashion, footwear, and lifestyle wear.", loc: "Mumbai, Maharashtra" },
  { name: "HomeCraft Living", desc: "Modern furniture, kitchenware, and home decor.", loc: "Jaipur, Rajasthan" },
  { name: "Aura Beauty & Care", desc: "Curated skincare, fragrances, and grooming essentials.", loc: "New Delhi, Delhi" },
  { name: "SparkElectronics Hub", desc: "Audio gear, smartwatches, and mobile accessories.", loc: "Hyderabad, Telangana" },
  { name: "VogueVault Retail", desc: "Premium bags, sunglasses, and luxury accessories.", loc: "Pune, Maharashtra" },
  { name: "FreshMart Direct", desc: "Everyday essentials and pantry staples delivered fast.", loc: "Ahmedabad, Gujarat" },
  { name: "Apex Sports & Fit", desc: "Fitness equipment, running gear, and activewear.", loc: "Chandigarh, Punjab" },
  { name: "LuxeTimepieces Co.", desc: "Classic and smart watches for every occasion.", loc: "Kolkata, West Bengal" },
  { name: "Zenith Lifestyle", desc: "Minimalist everyday carry and desk essentials.", loc: "Chennai, Tamil Nadu" },
  { name: "NovaMart Express", desc: "Value electronics and daily appliances.", loc: "Noida, Uttar Pradesh" },
  { name: "DesiWeave Collective", desc: "Handcrafted apparel and ethnic accessories.", loc: "Varanasi, Uttar Pradesh" },
  { name: "PixelGear Store", desc: "Camera accessories, peripherals, and gaming gear.", loc: "Gurugram, Haryana" },
  { name: "BloomSkin Studio", desc: "Botanical skincare and wellness products.", loc: "Kochi, Kerala" },
  { name: "MetroKicks India", desc: "Sneakers, casual shoes, and sports footwear.", loc: "Mumbai, Maharashtra" },
  { name: "CozyNest Decor", desc: "Warm lighting, cushions, and interior accents.", loc: "Indore, Madhya Pradesh" },
  { name: "PrimeOffice Supplies", desc: "Ergonomic desk setups and stationery.", loc: "Pune, Maharashtra" },
  { name: "GlowUp Cosmetics", desc: "Makeup, serums, and beauty tools.", loc: "New Delhi, Delhi" },
  { name: "SoundWave Audio", desc: "Wireless earbuds, speakers, and headphones.", loc: "Bengaluru, Karnataka" },
  { name: "SwiftCart Traders", desc: "Multi-category everyday essentials.", loc: "Surat, Gujarat" },
];

const SHOP_IMAGES = [
  "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1528698827591-e19ccd7bc23d?w=800&auto=format&fit=crop",
];

const VARIANTS = [
  { label: "Standard Edition", factor: 1.0 },
  { label: "Pro Edition", factor: 1.25 },
  { label: "Classic Black", factor: 1.05 },
  { label: "Pearl White", factor: 1.05 },
  { label: "Midnight Blue", factor: 1.08 },
  { label: "Value Pack", factor: 1.35 },
  { label: "Limited Series", factor: 1.18 },
  { label: "2026 Edition", factor: 1.12 },
  { label: "Essential Combo", factor: 1.3 },
  { label: "Studio Finish", factor: 1.15 },
];

const REVIEW_COMMENTS = [
  { rating: 5, comment: "Excellent quality and super fast delivery. Totally worth the price!" },
  { rating: 5, comment: "Looks even better in person. Build quality is top notch." },
  { rating: 4, comment: "Very good product for daily use. Packaging was neat and secure." },
  { rating: 4, comment: "Value for money. Works smoothly as described in the listing." },
  { rating: 5, comment: "Loved it! Would definitely recommend to friends and family." },
  { rating: 4, comment: "Good performance and finish. Delivery took 3 days." },
  { rating: 3, comment: "Decent product for the price, meets basic expectations." },
  { rating: 5, comment: "Genuine product and great seller support. 5 stars!" },
  { rating: 4, comment: "Nice design and sturdy material. Happy with the purchase." },
  { rating: 5, comment: "Best in this price segment on Kartify!" },
];

const EMAIL_DOMAINS = ["gmail.com", "outlook.com", "yahoo.in"];

const toInr = (usd: number, factor = 1) =>
  Math.max(Math.round((usd * 85 * factor) / 50) * 50 - 1, 99);

const run = async () => {
  const TARGET_USERS = 100;
  const TARGET_PRODUCTS = 2040;
  const now = new Date();

  console.log("1/7 Seeding 100 realistic users...");
  const userRecords = Array.from({ length: TARGET_USERS }, (_, i) => {
    const first = FIRST_NAMES[i % FIRST_NAMES.length]!;
    const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length]!;
    const domain = EMAIL_DOMAINS[i % EMAIL_DOMAINS.length]!;
    const suffix = String(i + 1).padStart(2, "0");
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${suffix}@${domain}`;

    return {
      id: `seed_user_${suffix}_${crypto.randomBytes(3).toString("hex")}`,
      name: `${first} ${last}`,
      email,
      emailVerified: true,
      phone: `98100${String(10000 + i).slice(-5)}`,
      role: (i < 10 ? "seller" : "user") as "user" | "seller" | "admin",
      isActive: i < 95, // 95 active, 5 blocked for admin realism
      createdAt: now,
      updatedAt: now,
    };
  });

  const insertedUsers = await db
    .insert(user)
    .values(userRecords)
    .onConflictDoNothing()
    .returning();

  const allUsers =
    insertedUsers.length >= 20
      ? insertedUsers
      : await db.select().from(user).limit(120);

  if (allUsers.length < 20) {
    throw new Error("Need at least 20 users to seed sellers.");
  }

  const SELLER_PASSWORD = "Seller@1234";
  const USER_PASSWORD = "User@1234";
  const [hashedSellerPassword, hashedUserPassword] = await Promise.all([
    hashPassword(SELLER_PASSWORD),
    hashPassword(USER_PASSWORD),
  ]);

  const sellerIdSet = new Set(userRecords.slice(0, 20).map((u) => u.id));
  const accountRecords = insertedUsers.map((u) => ({
    id: `acc_${crypto.randomBytes(6).toString("hex")}`,
    userId: u.id,
    accountId: u.id,
    providerId: "credential",
    password: sellerIdSet.has(u.id) ? hashedSellerPassword : hashedUserPassword,
    createdAt: now,
    updatedAt: now,
  }));
  if (accountRecords.length > 0) {
    await db.insert(account).values(accountRecords).onConflictDoNothing();
  }

  console.log(`   -> ${allUsers.length} users available.`);

  console.log("2/7 Seeding 20 sellers (10 verified + 10 unverified)...");
  const sellerCandidates = allUsers.slice(0, 20);
  const sellerRecords = sellerCandidates.map((u, idx) => {
    const tpl = STORE_TEMPLATES[idx % STORE_TEMPLATES.length]!;
    const isVerified = idx < 10;
    const code = String(idx + 1).padStart(2, "0");
    return {
      storeName: tpl.name,
      storeDescription: tpl.desc,
      storeLocation: tpl.loc,
      isActive: true,
      isVerified,
      panNumber: `ABCDE12${code}F`,
      aadharNumber: `4512890123${code}`,
      gstNumber: `27ABCDE12${code}F1Z5`,
      gstCertificate: SHOP_IMAGES[idx % SHOP_IMAGES.length]!,
      shopImage: SHOP_IMAGES[idx % SHOP_IMAGES.length]!,
      userId: u.id,
    };
  });

  // Ensure first 10 users have role = "seller"
  for (let i = 0; i < 10; i++) {
    await db
      .update(user)
      .set({ role: "seller" })
      .where(eq(user.id, sellerCandidates[i]!.id));
  }

  await db.insert(seller).values(sellerRecords).onConflictDoNothing();
  const verifiedSellers = await db
    .select()
    .from(seller)
    .where(eq(seller.isVerified, true));

  console.log(`   -> ${verifiedSellers.length} verified sellers ready.`);

  console.log("3/7 Fetching real catalog & seeding 2000+ products...");
  const [dummyRes, fakeRes] = await Promise.all([
    fetch("https://dummyjson.com/products?limit=0").then(
      (r) => r.json() as Promise<{ products?: any[] }>,
    ),
    fetch("https://fakestoreapi.com/products").then(
      (r) => r.json() as Promise<any[]>,
    ),
  ]);

  const baseCatalog: Array<{
    name: string;
    description: string;
    baseUsd: number;
    stock: number;
    category: string[];
    image: string[];
  }> = [];

  for (const p of dummyRes?.products || []) {
    const imgs: string[] =
      Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : p.thumbnail
          ? [p.thumbnail]
          : [];
    if (!imgs.length) continue;
    baseCatalog.push({
      name: p.title,
      description: p.description || "",
      baseUsd: Number(p.price || 15),
      stock: Number(p.stock ?? 30),
      category: [p.category, p.brand].filter(Boolean).map(String),
      image: imgs.slice(0, 5),
    });
  }

  for (const p of Array.isArray(fakeRes) ? fakeRes : []) {
    if (!p.image) continue;
    baseCatalog.push({
      name: p.title,
      description: p.description || "",
      baseUsd: Number(p.price || 20),
      stock: Math.floor(Math.random() * 50) + 10,
      category: p.category ? [String(p.category)] : ["General"],
      image: [p.image],
    });
  }

  const productRows: Array<typeof product.$inferInsert> = [];
  let variantRound = 0;

  while (productRows.length < TARGET_PRODUCTS) {
    const v = VARIANTS[variantRound % VARIANTS.length]!;
    for (let i = 0; i < baseCatalog.length && productRows.length < TARGET_PRODUCTS; i++) {
      const base = baseCatalog[i]!;
      const chosenSeller =
        verifiedSellers[productRows.length % verifiedSellers.length]!;
      const isBase = variantRound === 0;

      productRows.push({
        name: isBase ? base.name : `${base.name} (${v.label})`,
        description: base.description,
        price: toInr(base.baseUsd, isBase ? 1 : v.factor),
        stock: Math.floor(Math.random() * 75) + 5,
        category: base.category,
        image: base.image,
        isActive: true,
        sellerId: chosenSeller.id,
        userId: chosenSeller.userId,
      });
    }
    variantRound++;
  }

  const insertedProducts: Array<{ id: string; price: number }> = [];
  for (let i = 0; i < productRows.length; i += 200) {
    const rows = await db
      .insert(product)
      .values(productRows.slice(i, i + 200))
      .returning({ id: product.id, price: product.price });
    insertedProducts.push(...rows);
    console.log(`   -> Inserted ${insertedProducts.length}/${productRows.length} products`);
  }

  const buyers = allUsers.slice(20); // remaining 80 users as buyers

  console.log("4/7 Seeding 5-10 reviews per product...");
  const reviewRows: Array<typeof review.$inferInsert> = [];
  for (let idx = 0; idx < insertedProducts.length; idx++) {
    const prod = insertedProducts[idx]!;
    const reviewCount = 5 + (idx % 6); // 5 to 10 reviews per product
    for (let j = 0; j < reviewCount; j++) {
      const sample = REVIEW_COMMENTS[(idx + j) % REVIEW_COMMENTS.length]!;
      const reviewer = buyers[(idx + j) % buyers.length]!;
      reviewRows.push({
        rating: sample.rating,
        comment: sample.comment,
        productId: prod.id,
        userId: reviewer.id,
      });
    }
  }

  for (let i = 0; i < reviewRows.length; i += 500) {
    await db.insert(review).values(reviewRows.slice(i, i + 500));
    if ((i + 500) % 2500 === 0 || i + 500 >= reviewRows.length) {
      console.log(
        `   -> Inserted ${Math.min(i + 500, reviewRows.length)}/${reviewRows.length} reviews`,
      );
    }
  }

  console.log("5/7 Seeding buyer addresses & discount coupons...");
  const addressRows: Array<typeof address.$inferInsert> = buyers.map((b, i) => {
    const c = CITIES[i % CITIES.length]!;
    return {
      name: i % 2 === 0 ? "Home" : "Office",
      recipientName: b.name,
      phone: b.phone || "9876543210",
      address: `${10 + i}, MG Road, Sector ${(i % 15) + 1}`,
      city: c.city,
      state: c.state,
      postalCode: c.pin,
      country: "India",
      latitude: c.lat,
      longitude: c.lng,
      isDefault: true,
      userId: b.id,
    };
  });

  const insertedAddresses = await db
    .insert(address)
    .values(addressRows)
    .returning({ id: address.id, userId: address.userId });

  await db
    .insert(discount)
    .values([
      {
        code: "KARTIFY15",
        description: "15% off on orders above ₹500",
        discountType: "percentage",
        value: 15,
        minOrderAmount: "500.00",
        isActive: true,
      },
      {
        code: "FLAT100",
        description: "Flat ₹100 off on orders above ₹300",
        discountType: "flat",
        value: 100,
        minOrderAmount: "300.00",
        isActive: true,
      },
      {
        code: "WELCOME20",
        description: "20% off on orders above ₹1000",
        discountType: "percentage",
        value: 20,
        minOrderAmount: "1000.00",
        isActive: true,
      },
      {
        code: "MEGA500",
        description: "Flat ₹500 off on orders above ₹3000",
        discountType: "flat",
        value: 500,
        minOrderAmount: "3000.00",
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  console.log("6/7 Seeding orders, payments, shipments, wishlists, activity & support...");
  const ORDER_STATUSES = [
    "delivered",
    "delivered",
    "shipped",
    "in_transit",
    "processing",
    "confirmed",
    "pending",
    "cancelled",
  ] as const;
  const PROVIDERS = ["razorpay", "stripe", "cash"] as const;

  const addrByUser = new Map<string, string>();
  for (const a of insertedAddresses) {
    if (a.userId) addrByUser.set(a.userId, a.id);
  }

  for (let i = 0; i < 120; i++) {
    const buyer = buyers[i % buyers.length]!;
    const addrId = addrByUser.get(buyer.id);
    if (!addrId) continue;

    const prod1 = insertedProducts[(i * 7) % insertedProducts.length]!;
    const prod2 = insertedProducts[(i * 13 + 1) % insertedProducts.length]!;
    const status = ORDER_STATUSES[i % ORDER_STATUSES.length]!;
    const provider = PROVIDERS[i % PROVIDERS.length]!;
    const total = Number(((prod1.price + prod2.price) * 1.18).toFixed(2));

    const [createdOrder] = await db
      .insert(order)
      .values({
        status,
        totalAmount: String(total),
        addressId: addrId,
        userId: buyer.id,
      })
      .returning();

    if (!createdOrder) continue;

    await db.insert(orderItem).values([
      {
        orderId: createdOrder.id,
        productId: prod1.id,
        quantity: 1,
        price: String(prod1.price),
      },
      {
        orderId: createdOrder.id,
        productId: prod2.id,
        quantity: 1,
        price: String(prod2.price),
      },
    ]);

    await db.insert(payment).values({
      provider,
      providerPaymentId: `${provider.toUpperCase()}-${createdOrder.id.slice(0, 8)}`,
      amount: String(total),
      currency: "INR",
      status: status === "cancelled" ? "failed" : status === "pending" ? "pending" : "success",
      orderId: createdOrder.id,
      userId: buyer.id,
    });

    if (status !== "pending" && status !== "cancelled") {
      const tracking = `KRT-${createdOrder.id.slice(0, 8).toUpperCase()}-${1000 + i}`;
      const shipStatus =
        status === "delivered"
          ? "delivered"
          : status === "in_transit"
            ? "in_transit"
            : status === "shipped"
              ? "shipped"
              : "processing";

      await db.insert(shipment).values({
        trackingNumber: tracking,
        status: shipStatus,
        orderId: createdOrder.id,
        shippedAt: shipStatus === "shipped" || shipStatus === "in_transit" || shipStatus === "delivered" ? now : null,
        deliveredAt: shipStatus === "delivered" ? now : null,
      });

      await db
        .update(order)
        .set({ shipmentId: tracking })
        .where(eq(order.id, createdOrder.id));
    }
  }

  // Activity + Wishlists + Support Tickets
  const activityRows: Array<typeof userActivity.$inferInsert> = [];
  const wishlistRows: Array<typeof wishlist.$inferInsert> = [];
  for (let i = 0; i < 240; i++) {
    const b = buyers[i % buyers.length]!;
    const p = insertedProducts[(i * 11) % insertedProducts.length]!;
    activityRows.push({
      userId: b.id,
      productId: p.id,
      actionType: i % 5 === 0 ? "cart" : i % 3 === 0 ? "wishlist" : "view",
    });
    if (i < 100) {
      wishlistRows.push({ userId: b.id, productId: p.id });
    }
  }
  await db.insert(userActivity).values(activityRows);
  await db.insert(wishlist).values(wishlistRows);

  await db.insert(supportTicket).values([
    {
      userId: buyers[0]!.id,
      role: "user",
      subject: "Delay in shipment delivery",
      category: "order",
      message: "My order has been in transit for 3 days, please share an update.",
      status: "open",
    },
    {
      userId: buyers[1]!.id,
      role: "user",
      subject: "Coupon code question",
      category: "payment",
      message: "Can I use WELCOME20 on electronics items?",
      status: "resolved",
      adminReply: "Yes! WELCOME20 works on all categories for orders above ₹1,000.",
    },
    {
      userId: sellerCandidates[0]!.id,
      role: "seller",
      subject: "Payout schedule inquiry",
      category: "account",
      message: "When are weekly seller settlements processed?",
      status: "in_progress",
      adminReply: "Settlements are processed every Wednesday for delivered orders.",
    },
  ]);

  console.log("7/7 Clearing Redis caches...");
  const patterns = [
    "products:page:*",
    "products:search:*",
    "seller:*",
    "recommendation:*",
  ];
  for (const pat of patterns) {
    const keys = await redis.keys(pat);
    if (keys.length > 0) await redis.del(...keys);
  }
  await redis.del("products:categories");

  console.log(
    `\nFull Showcase Seed Complete!\n- Users: ${allUsers.length}\n- Sellers: 20 (10 verified, 10 pending)\n- Products: ${insertedProducts.length}\n- Reviews: ${reviewRows.length}\n- Orders: ~120\n\nSample Verified Seller Logins (Password: ${SELLER_PASSWORD}):\n${sellerCandidates
      .slice(0, 3)
      .map((u) => `  - ${u.name}: ${u.email}`)
      .join("\n")}\n\nSample Buyer Logins (Password: ${USER_PASSWORD}):\n${buyers
      .slice(0, 3)
      .map((u) => `  - ${u.name}: ${u.email}`)
      .join("\n")}`,
  );
  process.exit(0);
};

run().catch((err) => {
  console.error("Full showcase seed failed:", err);
  process.exit(1);
});
