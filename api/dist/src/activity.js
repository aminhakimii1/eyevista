"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logActivity = logActivity;
const db_1 = require("./db");
async function logActivity(params) {
    const ip = params.req?.ip;
    const userAgent = params.req?.header("user-agent") ?? undefined;
    await db_1.prisma.activityLog.create({
        data: {
            userId: params.userId,
            actionType: params.actionType,
            description: params.description,
            ip,
            userAgent,
        },
    });
}
