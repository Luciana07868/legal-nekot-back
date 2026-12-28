import * as bcrypt from 'bcrypt';
import * as dns from 'dns';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import mongoose from 'mongoose';
import * as path from 'path';
import { User, UserRole, UserSchema } from '../users/schemas/user.schema';

dns.setServers(['8.8.8.8', '8.8.4.4']);

function loadEnvFiles(): void {
  const cwd = process.cwd();
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(cwd, filename);
    if (fs.existsSync(filePath)) {
      dotenv.config({ path: filePath, override: false });
    }
  }
}

async function generateUniqueUsername(
  userModel: mongoose.Model<User>,
  email: string,
): Promise<string> {
  const rawBase = email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  const base = rawBase.length >= 3 ? rawBase : `admin_${rawBase || 'skylat'}`;

  let candidate = base;
  let counter = 1;
  while (await userModel.exists({ username: candidate })) {
    candidate = `${base}_${counter}`;
    counter += 1;
  }
  return candidate;
}

async function seedAdmin(): Promise<void> {
  loadEnvFiles();

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI no está definida en las variables de entorno');
  }

  const isProduction = process.env.NODE_ENV === 'production';
  const adminEmail = (
    process.env.ADMIN_EMAIL || (isProduction ? '' : 'admin.demo@skylat.com')
  )
    .toLowerCase()
    .trim();
  const adminPassword =
    process.env.ADMIN_PASSWORD || (isProduction ? '' : 'Admin1234*');

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'ADMIN_EMAIL y ADMIN_PASSWORD son obligatorios cuando NODE_ENV=production',
    );
  }

  await mongoose.connect(mongoUri);

  try {
    const UserModel =
      (mongoose.models[User.name] as mongoose.Model<User> | undefined) ??
      mongoose.model<User>(User.name, UserSchema);

    const existingUser = await UserModel.findOne({ email: adminEmail }).exec();

    if (existingUser) {
      if (existingUser.role !== UserRole.ADMIN) {
        existingUser.role = UserRole.ADMIN;
        await existingUser.save();
        console.log(
          `Usuario existente (${adminEmail}) promovido a role "${UserRole.ADMIN}".`,
        );
      } else {
        console.log(
          `El usuario admin (${adminEmail}) ya existe con role "${UserRole.ADMIN}".`,
        );
      }
      return;
    }

    const passwordHash = await bcrypt.hash(adminPassword, 10);
    const username = await generateUniqueUsername(UserModel, adminEmail);

    await UserModel.create({
      name: 'Admin SkyLat',
      username,
      email: adminEmail,
      password: passwordHash,
      role: UserRole.ADMIN,
    });

    console.log(
      `Usuario admin creado exitosamente: ${adminEmail} (username: ${username}, role: ${UserRole.ADMIN}).`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((error: unknown) => {
  console.error('Error ejecutando seed de admin:', error);
  process.exit(1);
});
