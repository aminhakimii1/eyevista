"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const bcrypt_1 = __importDefault(require("bcrypt"));
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
async function main() {
    const roleNames = ["admin", "manager", "lead", "employee"];
    for (const name of roleNames) {
        await prisma.role.upsert({
            where: { name },
            create: { name },
            update: {},
        });
    }
    await prisma.systemSettings.upsert({
        where: { id: 1 },
        create: { id: 1 },
        update: {},
    });
    const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@eyevista.local").toLowerCase();
    const adminName = process.env.ADMIN_NAME ?? "Admin";
    const adminPassword = process.env.ADMIN_PASSWORD ?? "Admin123!";
    const adminRole = await prisma.role.findUnique({ where: { name: "admin" } });
    if (!adminRole)
        throw new Error("admin role missing");
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existing) {
        const passwordHash = await bcrypt_1.default.hash(adminPassword, 10);
        await prisma.user.create({
            data: {
                name: adminName,
                email: adminEmail,
                passwordHash,
                roleId: adminRole.id,
            },
        });
    }
}
main()
    .then(async () => {
    await prisma.$disconnect();
})
    .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
});
