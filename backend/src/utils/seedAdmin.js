import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import User from "../models/User.model.js";

async function seedAdmin() {
  if (isPlaceholderMongoUri()) {
    console.error("Cannot seed admin: MONGODB_URI is still a placeholder.");
    process.exit(1);
  }

  await connectDB();

  const email = env.ADMIN_EMAIL.toLowerCase().trim();
  const existing = await User.findOne({ email }).lean();

  if (existing) {
    console.log(`Admin account already exists: ${existing.email} (${existing.role})`);
    await disconnectDB();
    return;
  }

  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 12);

  await User.create({
    name: "Platform Admin",
    email,
    phone: "+919000000000",
    passwordHash,
    role: ROLES.ADMIN,
    isActive: true,
  });

  console.log(`Seeded ADMIN account: ${email}`);
  await disconnectDB();
}

seedAdmin().catch(async (err) => {
  console.error("seedAdmin failed:", err);
  await disconnectDB();
  process.exit(1);
});
