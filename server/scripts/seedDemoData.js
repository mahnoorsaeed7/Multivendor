import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import User from "../models/User.js";
import Product, { normalizeCategory } from "../models/Product.js";

const sellersData = [
  {
    googleId: "seed_seller_aethelgard",
    email: "aethelgard@example.com",
    name: "Aethelgard Weapons",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Aethelgard Weapons" },
    rating: 4.8,
    reviewCount: 120,
    origin: "Solitude",
    biography: "Masterfully forged steel and iron blades by the finest smiths in the land.",
  },
  {
    googleId: "seed_seller_eldritch",
    email: "eldritch@example.com",
    name: "Eldritch Curios",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Eldritch Curios" },
    rating: 4.2,
    reviewCount: 45,
    origin: "Riften",
    biography: "Rare, ancient, and mysterious items sourced from foreign excavations.",
  },
  {
    googleId: "seed_seller_valyrian",
    email: "valyrian@example.com",
    name: "Valyrian Forge",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Valyrian Forge" },
    rating: 4.9,
    reviewCount: 310,
    origin: "Whiterun",
    biography: "Legendary armor and shields forged with meticulous precision.",
  },
  {
    googleId: "seed_seller_shadow",
    email: "shadow@example.com",
    name: "Shadow Alchemist",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Shadow Alchemist" },
    rating: 3.5,
    reviewCount: 12,
    origin: "Windhelm",
    biography: "Experimental potions and elixirs.",
  },
];

const productsData = [
  { title: "Sword of Testing", description: "A very sharp steel sword, balanced perfectly for testing and swordplay.", price: 20, inventory: 5, category: "Weapons", image: "https://images.unsplash.com/photo-1595187365443-f1b37c7a408a?w=500&auto=format&fit=crop", seller: "Aethelgard Weapons" },
  { title: "Ruby Dragon Claw", description: "A solid ruby carving of a dragon's claw, valued by collectors.", price: 150, inventory: 1, category: "Weapons", image: "https://images.unsplash.com/photo-1535303311164-664fc9ec6532?w=500&auto=format&fit=crop", seller: "Aethelgard Weapons", isAuction: true, auctionEndTime: new Date(Date.now() + 36 * 60 * 60 * 1000), startingBid: 150, currentBid: 150 },
  { title: "Shield of QA", description: "A sturdy iron shield built to absorb incoming blows and block software bugs.", price: 35, inventory: 10, category: "Armor", image: "https://images.unsplash.com/photo-1580136579312-94651dfd596d?w=500&auto=format&fit=crop", seller: "Valyrian Forge" },
  { title: "Helm of Insight", description: "A polished steel helmet adorned with wings, offering unmatched visibility.", price: 85, inventory: 4, category: "Armor", image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?w=500&auto=format&fit=crop", seller: "Valyrian Forge" },
  { title: "Amulet of Power", description: "An ancient golden amulet set with a ruby and magical energy.", price: 120, inventory: 3, category: "Jewelry", image: "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=500&auto=format&fit=crop", seller: "Eldritch Curios" },
  { title: "Fire Storm Scroll", description: "A scroll containing a volatile fire storm spell.", price: 50, inventory: 8, category: "Books", image: "https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=500&auto=format&fit=crop", seller: "Eldritch Curios" },
  { title: "Ancient Crown", description: "A gold crown lined with sapphire jewels from the royal collection.", price: 450, inventory: 1, category: "Jewelry", image: "https://images.unsplash.com/photo-1513094735237-8f2714d57c13?w=500&auto=format&fit=crop", seller: "Eldritch Curios", isAuction: true, auctionEndTime: new Date(Date.now() + 24 * 60 * 60 * 1000), startingBid: 450, currentBid: 450 },
  { title: "Health Elixir", description: "A bubbling red potion that heals minor wounds instantly.", price: 15, inventory: 15, category: "Potions", image: "https://images.unsplash.com/photo-1527061011665-3652c757a4d4?w=500&auto=format&fit=crop", seller: "Shadow Alchemist" },
];

const run = async () => {
  await connectDB();
  const sellers = new Map();
  for (const data of sellersData) {
    const seller = await User.findOneAndUpdate(
      { googleId: data.googleId },
      { $set: data },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    sellers.set(seller.name, seller._id);
  }
  let created = 0;
  for (const data of productsData) {
    const { seller, ...productData } = data;
    const { label, key } = normalizeCategory(productData.category);
    await Product.findOneAndUpdate(
      { seller: sellers.get(seller), title: productData.title },
      {
        $set: {
          ...productData,
          category: label,
          categoryKey: key,
          seller: sellers.get(seller),
          status: "active",
        },
        $setOnInsert: { rating: 0, reviewCount: 0 },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true }
    );
    created += 1;
  }
  console.log(`Seeded or updated ${sellers.size} demo sellers and ${created} demo products. Existing non-demo data was preserved.`);
};

run()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  });
