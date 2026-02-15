import type { ActivityActionType } from "@prisma/client";
import type { Request } from "express";
import { prisma } from "./db";

export async function logActivity(params: {
  userId?: number;
  actionType: ActivityActionType;
  description: string;
  req?: Request;
}) {
  const ip = params.req?.ip;
  const userAgent = params.req?.header("user-agent") ?? undefined;

  await prisma.activityLog.create({
    data: {
      userId: params.userId,
      actionType: params.actionType,
      description: params.description,
      ip,
      userAgent,
    },
  });
}
