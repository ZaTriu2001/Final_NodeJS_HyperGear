import 'dotenv/config';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Product, User, Category, initModels } from '@hypergear/core/models';
import { normalize } from '@hypergear/core/validation';
import { products } from '../packages/core/src/demo-products.js';
import { pcProducts, pcSpecs } from '../packages/core/src/pc-data.js';
const fixtures = process.env.CATALOG_MODE === 'fixture';
const demoCatalog = [...products, ...pcProducts];
const catalog = fixtures ? demoCatalog : (await import('../packages/core/src/market-products.js')).marketProducts;
await mongoose.connect(process.env.MONGODB_URI);
await initModels();
for (const product of catalog) {
  const { isNew, ...fields } = product;
  const row = { ...fields, newArrival: isNew, searchText: product.searchText ?? normalize(product.name + ' ' + product.brand + ' ' + product.category), active: true };
  if (fixtures) {
    await Product.updateOne({ slug: row.slug }, { $setOnInsert: row }, { upsert: true });
  } else {
    const { active, sold, rating, variants, ...content } = row;
    const marketRevision = createHash('sha256').update(JSON.stringify(content)).digest('hex');
    await Product.updateOne({ slug: row.slug }, { $setOnInsert: { ...row, marketRevision } }, { upsert: true });
    await Product.updateOne({ slug: row.slug, marketUrl: row.marketUrl, marketRevision: { $ne: marketRevision } }, {
      $set: { ...content, marketRevision, 'variants.$[listed].image': content.image },
    }, { arrayFilters: [{ 'listed.sku': variants[0].sku }] });
  }
  const specs = fixtures ? product.specs ?? pcSpecs(product) : null;
  if (specs) await Product.updateOne({ slug: row.slug, specs: { $exists: false } }, { $set: { specs } });
  await Category.updateOne({ name: product.category }, { $setOnInsert: { name: product.category, active: true } }, { upsert: true });
}
if (!fixtures) {
  await Product.updateMany({ slug: { $in: demoCatalog.map(product => product.slug) }, active: true }, { $set: { active: false } });
}
const demoAccounts = [
  ['admin@gmail.com', process.env.ADMIN_PASSWORD ?? 'HyperGear@2026', 'admin', 'HyperGear Admin'],
  ['customer@gmail.com', process.env.CUSTOMER_PASSWORD ?? 'Customer@2026', 'customer', 'Khách hàng Demo'],
];
const hostedAdmin = process.env.HOSTED_ADMIN_EMAIL?.trim().toLowerCase();
const hostedPassword = process.env.HOSTED_ADMIN_PASSWORD;
const hostedCustomer = process.env.HOSTED_CUSTOMER_EMAIL?.trim().toLowerCase();
const hostedCustomerPassword = process.env.HOSTED_CUSTOMER_PASSWORD;
const hostedAccounts = [
  ...(hostedAdmin && hostedPassword ? [[hostedAdmin, hostedPassword, 'admin', 'HyperGear Admin']] : []),
  ...(hostedCustomer && hostedCustomerPassword ? [[hostedCustomer, hostedCustomerPassword, 'customer', 'Khách hàng']] : []),
];
for (const [email, password, role, fullName] of process.env.HYPERGEAR_HOSTED === '1' ? hostedAccounts : demoAccounts) {
  const existing = await User.findOne({ email }).select('role status');
  if (existing && (existing.role !== role || existing.status !== 'active')) {
    throw new Error('Configured account requires an explicit role/status review before provisioning.');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await User.updateOne({ email }, { $setOnInsert: { email, passwordHash, role, fullName, phone: '0901234567', status: 'active', loyaltyPoints: 0,
    addresses: [{ recipient: fullName, phone: '0901234567', street: '123 Đường Demo', ward: 'Phường Demo', province: 'Hồ Chí Minh', isDefault: true, note: '' }] } }, { upsert: true });
}
console.log('Seed complete:', await Product.countDocuments(), 'products. Existing records were preserved.');
await mongoose.disconnect();
