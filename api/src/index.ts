import "dotenv/config";
import { randomUUID } from "crypto";
import cors from "cors";
import express from "express";
import bcrypt from "bcrypt";
import { z } from "zod";

import { prisma } from "./db";
import { signToken } from "./auth";
import { authRequired, requireRole, type AuthedRequest } from "./middleware";
import { logActivity } from "./activity";
import { suggestTaskPriority } from "./ai";

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN?.split(",").map((s) => s.trim()) ?? true,
    credentials: true,
  })
);
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post("/auth/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    include: { role: true },
  });
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  await prisma.user.update({ 
    where: { id: user.id }, 
    data: { 
      lastLogin: new Date(),
      lastActivity: new Date(),
    } 
  });

  const token = signToken({ userId: user.id, role: user.role.name });
  await logActivity({
    userId: user.id,
    actionType: "Login",
    description: `User logged in: ${user.email}`,
    req,
  });

  return res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role.name },
  });
});

app.get("/auth/me", authRequired, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    include: { role: true },
  });
  if (!user) return res.status(404).json({ error: "User not found" });
  return res.json({ id: user.id, name: user.name, email: user.email, role: user.role.name });
});

// Profile (any authenticated user can view/update own profile)
app.get("/profile", authRequired, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    include: { role: true },
  });
  if (!user) return res.status(404).json({ error: "User not found" });
  return res.json({ id: user.id, name: user.name, email: user.email, role: user.role.name, createdAt: user.createdAt });
});

const updateProfileSchema = z
  .object({
    name: z.string().min(1).optional(),
    email: z.string().email().optional(),
    password: z.string().min(6).optional(),
  })
  .refine((v) => v.name || v.email || v.password, { message: "No changes provided" });

app.put("/profile", authRequired, async (req: AuthedRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const data: any = {};
  if (parsed.data.name) data.name = parsed.data.name;
  if (parsed.data.email) data.email = parsed.data.email.toLowerCase();
  if (parsed.data.password) data.passwordHash = await bcrypt.hash(parsed.data.password, 10);

  // Pre-check email uniqueness for nicer error.
  if (data.email) {
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing && existing.id !== req.user!.userId) return res.status(409).json({ error: "Email already exists" });
  }

  const updated = await prisma.user
    .update({ where: { id: req.user!.userId }, data, include: { role: true } })
    .catch(() => null);
  if (!updated) return res.status(404).json({ error: "User not found" });

  await logActivity({
    userId: req.user!.userId,
    actionType: "UserUpdated",
    description: "Updated own profile",
    req,
  });

  return res.json({ id: updated.id, name: updated.name, email: updated.email, role: updated.role.name });
});

// Users list (for task assignment UI)
app.get("/users", authRequired, requireRole("admin", "manager", "lead"), async (_req, res) => {
  const users = await prisma.user.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
    },
  });

  return res.json(users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role.name })));
});

// Settings for any authenticated user (employee portal uses idle timeout)
app.get("/settings", authRequired, async (_req, res) => {
  const settings = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  if (!settings) {
    return res.json({
      enableInsights: true,
      enableEmailReminders: false,
      enableStandups: true,
      idleTimeoutMinutes: 5,
    });
  }
  return res.json({
    enableInsights: settings.enableInsights,
    enableEmailReminders: settings.enableEmailReminders,
    enableStandups: settings.enableStandups,
    idleTimeoutMinutes: settings.idleTimeoutMinutes,
  });
});

// Admin: roles
app.get("/admin/roles", authRequired, requireRole("admin"), async (_req, res) => {
  const roles = await prisma.role.findMany({ orderBy: { id: "asc" } });
  return res.json(roles);
});

// Admin: users
const adminCreateUserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["admin", "manager", "lead", "employee"]),
});

app.get("/admin/users", authRequired, requireRole("admin"), async (_req, res) => {
  const users = await prisma.user.findMany({ include: { role: true }, orderBy: { id: "asc" } });
  return res.json(
    users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role.name, createdAt: u.createdAt }))
  );
});

app.post("/admin/users", authRequired, requireRole("admin"), async (req: AuthedRequest, res) => {
  const parsed = adminCreateUserSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const role = await prisma.role.findUnique({ where: { name: parsed.data.role } });
  if (!role) return res.status(400).json({ error: "Role not found" });

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  try {
    const created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        roleId: role.id,
      },
      include: { role: true },
    });

    await logActivity({
      userId: req.user!.userId,
      actionType: "UserCreated",
      description: `Created user ${created.email} (${created.role.name})`,
      req,
    });

    return res.status(201).json({ id: created.id, name: created.name, email: created.email, role: created.role.name });
  } catch {
    return res.status(409).json({ error: "Email already exists" });
  }
});

const adminUpdateUserSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  role: z.enum(["admin", "manager", "lead", "employee"]).optional(),
  password: z.string().min(6).optional(),
});

app.patch("/admin/users/:id", authRequired, requireRole("admin"), async (req: AuthedRequest, res) => {
  const userId = Number(req.params.id);
  if (!Number.isFinite(userId)) return res.status(400).json({ error: "Invalid id" });

  const parsed = adminUpdateUserSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const data: any = {};
  if (parsed.data.name) data.name = parsed.data.name;
  if (parsed.data.email) data.email = parsed.data.email.toLowerCase();
  if (parsed.data.password) data.passwordHash = await bcrypt.hash(parsed.data.password, 10);
  if (parsed.data.role) {
    const role = await prisma.role.findUnique({ where: { name: parsed.data.role } });
    if (!role) return res.status(400).json({ error: "Role not found" });
    data.roleId = role.id;
  }

  if (data.email) {
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing && existing.id !== userId) return res.status(409).json({ error: "Email already exists" });
  }

  const updated = await prisma.user.update({ where: { id: userId }, data, include: { role: true } }).catch(() => null);
  if (!updated) return res.status(404).json({ error: "User not found" });

  await logActivity({
    userId: req.user!.userId,
    actionType: "UserUpdated",
    description: `Updated user ${updated.email}`,
    req,
  });

  return res.json({ id: updated.id, name: updated.name, email: updated.email, role: updated.role.name });
});

// Admin: settings
app.get("/admin/settings", authRequired, requireRole("admin"), async (_req, res) => {
  const settings = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  return res.json(settings);
});

const settingsSchema = z.object({
  enableInsights: z.boolean(),
  enableEmailReminders: z.boolean(),
  enableStandups: z.boolean(),
  idleTimeoutMinutes: z.number().int().min(1).max(120),
});

app.put("/admin/settings", authRequired, requireRole("admin"), async (req: AuthedRequest, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const updated = await prisma.systemSettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...parsed.data, updatedByUserId: req.user!.userId },
    update: { ...parsed.data, updatedByUserId: req.user!.userId },
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "SettingsUpdated",
    description: `Updated system settings (idleTimeoutMinutes=${updated.idleTimeoutMinutes})`,
    req,
  });

  return res.json(updated);
});

// Admin: audit logs
app.get("/admin/audit-logs", authRequired, requireRole("admin"), async (req, res) => {
  const take = Math.min(Number(req.query.take ?? 50) || 50, 200);
  const logs = await prisma.activityLog.findMany({
    take,
    orderBy: { createdAt: "desc" },
    include: { user: { include: { role: true } } },
  });

  return res.json(
    logs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt,
      actionType: l.actionType,
      description: l.description,
      user: l.user ? { id: l.user.id, email: l.user.email, role: l.user.role.name } : null,
    }))
  );
});

// Employee activity ping (for idle reminder instrumentation)
app.post("/activity/ping", authRequired, async (req: AuthedRequest, res) => {
  // Update lastActivity timestamp
  await prisma.user.update({
    where: { id: req.user!.userId },
    data: { lastActivity: new Date() },
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "ActivityPing",
    description: "Client activity ping",
    req,
  });
  return res.json({ ok: true });
});

// Employee went idle (no cursor/keyboard activity for the configured timeout) — notify them.
app.post("/activity/idle-alert", authRequired, async (req: AuthedRequest, res) => {
  const userId = req.user!.userId;

  const settings = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  const idleTimeoutMinutes = settings?.idleTimeoutMinutes ?? 5;

  // Avoid re-notifying for the same idle stretch if the client calls this more than once.
  const dedupeWindow = new Date(Date.now() - idleTimeoutMinutes * 60 * 1000);
  const existing = await prisma.notification.findFirst({
    where: {
      userId,
      type: "Alert",
      message: { startsWith: "You've been idle" },
      createdAt: { gte: dedupeWindow },
    },
  });

  if (!existing) {
    await prisma.notification.create({
      data: {
        userId,
        type: "Alert",
        message: `You've been idle for ${idleTimeoutMinutes}+ minutes with no mouse or keyboard activity.`,
      },
    });
  }

  return res.json({ ok: true });
});

// Get online users (active within the configured idle timeout)
app.get("/activity/online-users", authRequired, async (_req, res) => {
  const settings = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  const idleTimeoutMinutes = settings?.idleTimeoutMinutes ?? 5;
  const cutoff = new Date(Date.now() - idleTimeoutMinutes * 60 * 1000);

  const onlineUsers = await prisma.user.findMany({
    where: {
      lastActivity: {
        gte: cutoff,
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      lastActivity: true,
      role: {
        select: {
          name: true,
        },
      },
    },
    orderBy: {
      lastActivity: "desc",
    },
  });

  return res.json({ idleTimeoutMinutes, users: onlineUsers });
});

// Dashboard summary (manager/lead/admin)
app.get(
  "/dashboard/summary",
  authRequired,
  requireRole("admin", "manager", "lead"),
  async (_req: AuthedRequest, res) => {
    const [projectsCount, tasksCount, pending, inProgress, completed, blocked] = await Promise.all([
      prisma.project.count(),
      prisma.task.count(),
      prisma.task.count({ where: { status: "Pending" } }),
      prisma.task.count({ where: { status: "InProgress" } }),
      prisma.task.count({ where: { status: "Completed" } }),
      prisma.task.count({ where: { status: "Blocked" } }),
    ]);

    return res.json({
      projectsCount,
      tasksCount,
      byStatus: { pending, inProgress, completed, blocked },
    });
  }
);

// Projects (admin/manager/lead)
const createProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

app.get("/projects", authRequired, async (_req, res) => {
  const projects = await prisma.project.findMany({
    orderBy: { id: "desc" },
    include: {
      createdBy: { select: { id: true, email: true, name: true } },
      _count: { select: { tasks: true } },
    },
  });
  return res.json(
    projects.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      status: p.status,
      createdAt: p.createdAt,
      createdBy: p.createdBy,
      tasksCount: p._count.tasks,
    }))
  );
});

app.post("/projects", authRequired, requireRole("admin", "manager", "lead"), async (req: AuthedRequest, res) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const created = await prisma.project.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description,
      createdByUserId: req.user!.userId,
    },
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "TaskCreated",
    description: `Created project ${created.name} (#${created.id})`,
    req,
  });

  return res.status(201).json(created);
});

app.patch("/projects/:id", authRequired, requireRole("admin", "manager", "lead"), async (req: AuthedRequest, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isFinite(projectId)) return res.status(400).json({ error: "Invalid id" });

  const updateSchema = z.object({
    name: z.string().min(1).optional(),
    description: z.string().optional(),
    status: z.enum(["Active", "Completed", "OnHold"]).optional(),
  });

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) return res.status(404).json({ error: "Project not found" });

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: parsed.data,
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "TaskUpdated",
    description: `Updated project ${updated.name} (#${updated.id})`,
    req,
  });

  return res.json(updated);
});

app.get("/projects/:id", authRequired, requireRole("admin", "manager", "lead"), async (req, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isFinite(projectId)) return res.status(400).json({ error: "Invalid id" });

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      createdBy: { select: { id: true, email: true, name: true } },
      tasks: {
        orderBy: { id: "desc" },
        include: { assignedTo: { select: { id: true, email: true, name: true } } },
      },
    },
  });
  if (!project) return res.status(404).json({ error: "Project not found" });
  return res.json(project);
});

// Tasks
const createTaskSchema = z.object({
  projectId: z.number().int(),
  name: z.string().min(1),
  description: z.string().optional(),
  priority: z.enum(["Low", "Medium", "High", "Urgent"]).default("Medium"),
  assignedToUserId: z.number().int(),
  dueDate: z.string().optional(),
});

const suggestPrioritySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

app.post(
  "/tasks/suggest-priority",
  authRequired,
  requireRole("admin", "manager", "lead"),
  async (req: AuthedRequest, res) => {
    const parsed = suggestPrioritySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

    try {
      const suggestion = await suggestTaskPriority(parsed.data.name, parsed.data.description);
      return res.json(suggestion);
    } catch (err) {
      console.error("Priority suggestion failed", err);
      return res.status(502).json({ error: "Priority suggestion is unavailable right now" });
    }
  }
);

app.post("/tasks", authRequired, requireRole("admin", "manager", "lead"), async (req: AuthedRequest, res) => {
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const project = await prisma.project.findUnique({ where: { id: parsed.data.projectId } });
  if (!project) return res.status(400).json({ error: "Project not found" });

  const assignee = await prisma.user.findUnique({ where: { id: parsed.data.assignedToUserId } });
  if (!assignee) return res.status(400).json({ error: "Assignee not found" });

  const created = await prisma.task.create({
    data: {
      projectId: parsed.data.projectId,
      name: parsed.data.name,
      description: parsed.data.description,
      priority: parsed.data.priority,
      status: "Pending",
      assignedToUserId: parsed.data.assignedToUserId,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : undefined,
    },
    include: { assignedTo: { select: { id: true, email: true, name: true } }, project: true },
  });

  await prisma.taskProgress.create({
    data: {
      taskId: created.id,
      userId: created.assignedToUserId,
      status: "Pending",
      progressPercentage: 0,
      remarks: "Task created",
    },
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "TaskCreated",
    description: `Created task ${created.name} (#${created.id}) in project #${created.projectId}`,
    req,
  });

  return res.status(201).json(created);
});

app.get("/tasks/my", authRequired, async (req: AuthedRequest, res) => {
  const tasks = await prisma.task.findMany({
    where: { assignedToUserId: req.user!.userId },
    orderBy: { updatedAt: "desc" },
    include: { project: true },
  });
  return res.json(tasks);
});

// Employee dashboard statistics
app.get("/tasks/my-stats", authRequired, async (req: AuthedRequest, res) => {
  const userId = req.user!.userId;
  const now = new Date();

  // Get all tasks assigned to user
  const tasks = await prisma.task.findMany({
    where: { assignedToUserId: userId },
    include: { 
      project: { select: { id: true, name: true, status: true } },
      progressUpdates: { orderBy: { updatedAt: "desc" }, take: 1 }
    },
  });

  // Calculate statistics
  const totalTasks = tasks.length;
  const pendingTasks = tasks.filter((t) => t.status === "Pending").length;
  const inProgressTasks = tasks.filter((t) => t.status === "InProgress").length;
  const completedTasks = tasks.filter((t) => t.status === "Completed").length;
  const overdueTasks = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.status !== "Completed").length;

  // Task details with progress and deadlines
  const taskDetails = tasks.map((task) => {
    const latestProgress = task.progressUpdates[0]?.progressPercentage ?? 0;
    const isOverdue = task.dueDate && new Date(task.dueDate) < now && task.status !== "Completed";
    const daysUntilDue = task.dueDate ? Math.ceil((new Date(task.dueDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;
    
    return {
      id: task.id,
      name: task.name,
      description: task.description,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
      progress: latestProgress,
      isOverdue,
      daysUntilDue,
      project: task.project,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  });

  return res.json({
    totalTasks,
    byStatus: {
      pending: pendingTasks,
      inProgress: inProgressTasks,
      completed: completedTasks,
    },
    overdueTasks,
    tasks: taskDetails,
  });
});

app.get("/tasks/:id", authRequired, async (req: AuthedRequest, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isFinite(taskId)) return res.status(400).json({ error: "Invalid id" });

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: true,
      assignedTo: { select: { id: true, email: true, name: true } },
      progressUpdates: { orderBy: { id: "desc" }, include: { user: { select: { id: true, email: true, name: true } } } },
    },
  });
  if (!task) return res.status(404).json({ error: "Task not found" });

  const canSee =
    req.user!.role === "admin" ||
    req.user!.role === "manager" ||
    req.user!.role === "lead" ||
    task.assignedToUserId === req.user!.userId;
  if (!canSee) return res.status(403).json({ error: "Forbidden" });

  return res.json(task);
});

app.patch("/tasks/:id", authRequired, async (req: AuthedRequest, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isFinite(taskId)) return res.status(400).json({ error: "Invalid id" });

  const updateSchema = z.object({
    name: z.string().min(1).optional(),
    description: z.string().optional(),
    priority: z.enum(["Low", "Medium", "High", "Urgent"]).optional(),
    status: z.enum(["Pending", "InProgress", "Completed", "Blocked"]).optional(),
    assignedToUserId: z.number().int().optional(),
    dueDate: z.string().optional(),
  });

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "Task not found" });

  const canEdit =
    req.user!.role === "admin" ||
    req.user!.role === "manager" ||
    req.user!.role === "lead" ||
    task.assignedToUserId === req.user!.userId;
  if (!canEdit) return res.status(403).json({ error: "Forbidden" });

  // Validate assignee if provided
  if (parsed.data.assignedToUserId) {
    const assignee = await prisma.user.findUnique({ where: { id: parsed.data.assignedToUserId } });
    if (!assignee) return res.status(400).json({ error: "Assignee not found" });
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...parsed.data,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : undefined,
    },
    include: { assignedTo: { select: { id: true, email: true, name: true } }, project: true },
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "TaskUpdated",
    description: `Updated task ${updated.name} (#${updated.id})`,
    req,
  });

  return res.json(updated);
});

const updateProgressSchema = z.object({
  status: z.enum(["Pending", "InProgress", "Completed", "Blocked"]),
  progressPercentage: z.number().int().min(0).max(100),
  remarks: z.string().optional(),
});

app.post("/tasks/:id/progress", authRequired, async (req: AuthedRequest, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isFinite(taskId)) return res.status(400).json({ error: "Invalid id" });
  const parsed = updateProgressSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return res.status(404).json({ error: "Task not found" });

  const isAssignee = task.assignedToUserId === req.user!.userId;
  const isManager = req.user!.role === "admin" || req.user!.role === "manager" || req.user!.role === "lead";
  if (!isAssignee && !isManager) return res.status(403).json({ error: "Forbidden" });

  await prisma.task.update({
    where: { id: taskId },
    data: { status: parsed.data.status },
  });

  const created = await prisma.taskProgress.create({
    data: {
      taskId,
      userId: req.user!.userId,
      status: parsed.data.status,
      progressPercentage: parsed.data.progressPercentage,
      remarks: parsed.data.remarks,
    },
    include: { user: { select: { id: true, email: true, name: true } } },
  });

  await logActivity({
    userId: req.user!.userId,
    actionType: "TaskProgressUpdated",
    description: `Updated task #${taskId} progress to ${parsed.data.progressPercentage}% (${parsed.data.status})`,
    req,
  });

  return res.status(201).json(created);
});

// Notifications
app.get("/notifications", authRequired, async (req: AuthedRequest, res) => {
  const take = Math.min(Number(req.query.take ?? 50) || 50, 100);
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.userId },
    orderBy: { createdAt: "desc" },
    take,
    include: { task: { select: { id: true, name: true } } },
  });
  return res.json(notifications);
});

app.patch("/notifications/:id/read", authRequired, async (req: AuthedRequest, res) => {
  const notificationId = Number(req.params.id);
  if (!Number.isFinite(notificationId)) return res.status(400).json({ error: "Invalid id" });

  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!notification || notification.userId !== req.user!.userId) {
    return res.status(404).json({ error: "Notification not found" });
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { status: "Read" },
  });

  return res.json(updated);
});

app.post("/notifications/mark-all-read", authRequired, async (req: AuthedRequest, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user!.userId, status: "Unread" },
    data: { status: "Read" },
  });
  return res.json({ ok: true });
});

// Stand-up meetings
const createStandupSchema = z.object({
  projectId: z.number().int(),
  scheduledTime: z.string(),
  platform: z.enum(["GoogleMeet", "Zoom", "Teams"]),
  link: z.string().optional(),
  agenda: z.string().optional(),
  recurrence: z.enum(["None", "Daily", "Weekly"]).default("None"),
  occurrences: z.number().int().min(1).max(24).default(1),
});

const standupInclude = {
  project: { select: { id: true, name: true } },
  createdBy: { select: { id: true, email: true, name: true } },
  actionItems: {
    orderBy: { id: "asc" as const },
    include: { assignedTo: { select: { id: true, name: true, email: true } } },
  },
};

app.get("/standups", authRequired, async (_req, res) => {
  const standups = await prisma.standupMeeting.findMany({
    orderBy: { scheduledTime: "desc" },
    take: 50,
    include: standupInclude,
  });
  return res.json(standups);
});

app.post("/standups", authRequired, requireRole("admin", "manager", "lead"), async (req: AuthedRequest, res) => {
  const parsed = createStandupSchema.safeParse(req.body);
  if (!parsed.success) {
    console.error("Standup validation error:", parsed.error.issues);
    return res.status(400).json({ error: "Invalid payload", details: parsed.error.issues });
  }

  const project = await prisma.project.findUnique({ where: { id: parsed.data.projectId } });
  if (!project) return res.status(400).json({ error: "Project not found" });

  const { recurrence, occurrences } = parsed.data;
  const occurrenceCount = recurrence === "None" ? 1 : occurrences;
  const seriesId = occurrenceCount > 1 ? randomUUID() : null;
  const stepDays = recurrence === "Weekly" ? 7 : 1;
  const baseTime = new Date(parsed.data.scheduledTime);

  const occurrenceRows = [];
  for (let i = 0; i < occurrenceCount; i++) {
    const scheduledTime = new Date(baseTime.getTime() + i * stepDays * 24 * 60 * 60 * 1000);
    occurrenceRows.push(
      await prisma.standupMeeting.create({
        data: {
          projectId: parsed.data.projectId,
          scheduledTime,
          platform: parsed.data.platform,
          link: parsed.data.link,
          agenda: parsed.data.agenda,
          recurrence,
          seriesId: seriesId ?? undefined,
          createdByUserId: req.user!.userId,
        },
        include: standupInclude,
      })
    );
  }

  const created = occurrenceRows[0];

  await logActivity({
    userId: req.user!.userId,
    actionType: "TaskCreated",
    description:
      occurrenceCount > 1
        ? `Scheduled recurring (${recurrence}) stand-up series for project #${created.projectId}, ${occurrenceCount} occurrences starting ${created.scheduledTime.toISOString()}`
        : `Scheduled stand-up for project #${created.projectId} on ${created.scheduledTime.toISOString()}`,
    req,
  });

  // Notify all project members (once for the series, not once per generated occurrence).
  const projectTasks = await prisma.task.findMany({
    where: { projectId: parsed.data.projectId },
    select: { assignedToUserId: true },
    distinct: ["assignedToUserId"],
  });

  const userIds = [...new Set(projectTasks.map((t) => t.assignedToUserId))];
  const scheduleMessage =
    occurrenceCount > 1
      ? `Stand-up meetings scheduled for ${project.name}, starting ${baseTime.toLocaleString()} (repeats ${recurrence.toLowerCase()}, ${occurrenceCount} occurrences)`
      : `Stand-up meeting scheduled for ${project.name} on ${baseTime.toLocaleString()}`;

  for (const userId of userIds) {
    await prisma.notification.create({
      data: {
        userId,
        type: "Standup",
        message: scheduleMessage,
        link: `/standups`,
        standupId: created.id,
      },
    });
  }

  return res.status(201).json(created);
});

// Cancel every still-scheduled occurrence of a recurring stand-up series.
app.patch(
  "/standups/series/:seriesId/cancel",
  authRequired,
  requireRole("admin", "manager", "lead"),
  async (req: AuthedRequest, res) => {
    const seriesId = String(req.params.seriesId);

    const result = await prisma.standupMeeting.updateMany({
      where: { seriesId, status: "Scheduled" },
      data: { status: "Cancelled" },
    });

    if (result.count === 0) return res.status(404).json({ error: "No scheduled occurrences found for series" });

    return res.json({ ok: true, cancelled: result.count });
  }
);

app.patch("/standups/:id", authRequired, requireRole("admin", "manager", "lead"), async (req: AuthedRequest, res) => {
  const standupId = Number(req.params.id);
  if (!Number.isFinite(standupId)) return res.status(400).json({ error: "Invalid id" });

  const updateSchema = z.object({
    status: z.enum(["Scheduled", "Completed", "Cancelled"]).optional(),
    link: z.string().optional(),
    agenda: z.string().optional(),
    notes: z.string().optional(),
  });

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const updated = await prisma.standupMeeting
    .update({
      where: { id: standupId },
      data: parsed.data,
      include: standupInclude,
    })
    .catch(() => null);

  if (!updated) return res.status(404).json({ error: "Stand-up not found" });

  return res.json(updated);
});

// Stand-up action items
const createActionItemSchema = z.object({
  description: z.string().min(1),
  assignedToUserId: z.number().int().optional(),
});

app.post(
  "/standups/:id/action-items",
  authRequired,
  requireRole("admin", "manager", "lead"),
  async (req: AuthedRequest, res) => {
    const standupId = Number(req.params.id);
    if (!Number.isFinite(standupId)) return res.status(400).json({ error: "Invalid id" });

    const parsed = createActionItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

    const standup = await prisma.standupMeeting.findUnique({ where: { id: standupId } });
    if (!standup) return res.status(404).json({ error: "Stand-up not found" });

    if (parsed.data.assignedToUserId) {
      const assignee = await prisma.user.findUnique({ where: { id: parsed.data.assignedToUserId } });
      if (!assignee) return res.status(400).json({ error: "Assignee not found" });
    }

    const created = await prisma.standupActionItem.create({
      data: {
        standupId,
        description: parsed.data.description,
        assignedToUserId: parsed.data.assignedToUserId,
      },
      include: { assignedTo: { select: { id: true, name: true, email: true } } },
    });

    return res.status(201).json(created);
  }
);

app.patch("/standups/:id/action-items/:itemId", authRequired, async (req: AuthedRequest, res) => {
  const standupId = Number(req.params.id);
  const itemId = Number(req.params.itemId);
  if (!Number.isFinite(standupId) || !Number.isFinite(itemId)) return res.status(400).json({ error: "Invalid id" });

  const item = await prisma.standupActionItem.findUnique({ where: { id: itemId } });
  if (!item || item.standupId !== standupId) return res.status(404).json({ error: "Action item not found" });

  const canManage = ["admin", "manager", "lead"].includes(req.user!.role);
  const isAssignee = item.assignedToUserId === req.user!.userId;
  if (!canManage && !isAssignee) return res.status(403).json({ error: "Forbidden" });

  // Assignees may only toggle completion; full edits are reserved for admin/manager/lead.
  const schema = canManage
    ? z.object({
        done: z.boolean().optional(),
        description: z.string().min(1).optional(),
        assignedToUserId: z.number().int().nullable().optional(),
      })
    : z.object({ done: z.boolean() });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payload" });

  const updated = await prisma.standupActionItem.update({
    where: { id: itemId },
    data: parsed.data,
    include: { assignedTo: { select: { id: true, name: true, email: true } } },
  });

  return res.json(updated);
});

app.delete(
  "/standups/:id/action-items/:itemId",
  authRequired,
  requireRole("admin", "manager", "lead"),
  async (req: AuthedRequest, res) => {
    const standupId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    if (!Number.isFinite(standupId) || !Number.isFinite(itemId)) return res.status(400).json({ error: "Invalid id" });

    const item = await prisma.standupActionItem.findUnique({ where: { id: itemId } });
    if (!item || item.standupId !== standupId) return res.status(404).json({ error: "Action item not found" });

    await prisma.standupActionItem.delete({ where: { id: itemId } });
    return res.json({ ok: true });
  }
);

// Dashboard with filters
app.get(
  "/dashboard/summary-advanced",
  authRequired,
  requireRole("admin", "manager", "lead"),
  async (req: AuthedRequest, res) => {
    const employeeId = req.query.employeeId ? Number(req.query.employeeId) : undefined;
    const projectId = req.query.projectId ? Number(req.query.projectId) : undefined;
    const priority = req.query.priority as "Low" | "Medium" | "High" | "Urgent" | undefined;

    const where: any = {};
    if (employeeId) where.assignedToUserId = employeeId;
    if (projectId) where.projectId = projectId;
    if (priority) where.priority = priority;

    const [projectsCount, tasksCount, pending, inProgress, completed, blocked, byPriority, workload] =
      await Promise.all([
        prisma.project.count(projectId ? { where: { id: projectId } } : undefined),
        prisma.task.count({ where }),
        prisma.task.count({ where: { ...where, status: "Pending" } }),
        prisma.task.count({ where: { ...where, status: "InProgress" } }),
        prisma.task.count({ where: { ...where, status: "Completed" } }),
        prisma.task.count({ where: { ...where, status: "Blocked" } }),
        Promise.all([
          prisma.task.count({ where: { ...where, priority: "Low" } }),
          prisma.task.count({ where: { ...where, priority: "Medium" } }),
          prisma.task.count({ where: { ...where, priority: "High" } }),
          prisma.task.count({ where: { ...where, priority: "Urgent" } }),
        ]),
        prisma.task.groupBy({
          by: ["assignedToUserId"],
          where: { status: { in: ["Pending", "InProgress"] } },
          _count: true,
        }),
      ]);

    const workloadData = await Promise.all(
      workload.map(async (w) => {
        const user = await prisma.user.findUnique({
          where: { id: w.assignedToUserId },
          select: { id: true, name: true, email: true },
        });
        return { user, taskCount: w._count };
      })
    );

    return res.json({
      projectsCount,
      tasksCount,
      byStatus: { pending, inProgress, completed, blocked },
      byPriority: { low: byPriority[0], medium: byPriority[1], high: byPriority[2], urgent: byPriority[3] },
      workload: workloadData.sort((a, b) => b.taskCount - a.taskCount),
    });
  }
);

// Reports endpoint
app.get("/reports/tasks", authRequired, requireRole("admin", "manager", "lead"), async (req, res) => {
  const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
  const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

  const where: any = {};
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = startDate;
    if (endDate) where.createdAt.lte = endDate;
  }

  const tasks = await prisma.task.findMany({
    where,
    include: {
      project: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      progressUpdates: { orderBy: { updatedAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });

  const delayed = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "Completed");

  return res.json({
    total: tasks.length,
    completed: tasks.filter((t) => t.status === "Completed").length,
    delayed: delayed.length,
    tasks: tasks.map((t) => ({
      id: t.id,
      name: t.name,
      status: t.status,
      priority: t.priority,
      project: t.project.name,
      assignee: t.assignedTo.name,
      dueDate: t.dueDate,
      isDelayed: t.dueDate ? new Date(t.dueDate) < new Date() && t.status !== "Completed" : false,
      latestProgress: t.progressUpdates[0]?.progressPercentage ?? 0,
    })),
  });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, async () => {
  // ensure settings row exists
  await prisma.systemSettings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });

  // Background job: check deadlines and create notifications
  setInterval(
    async () => {
      try {
        const now = new Date();
        const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

        // Find tasks due tomorrow
        const tasksDueSoon = await prisma.task.findMany({
          where: {
            status: { in: ["Pending", "InProgress"] },
            dueDate: { gte: now, lte: tomorrow },
          },
          include: { assignedTo: true },
        });

        for (const task of tasksDueSoon) {
          // Check if notification already exists
          const existing = await prisma.notification.findFirst({
            where: {
              userId: task.assignedToUserId,
              taskId: task.id,
              type: "Deadline",
              createdAt: { gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) },
            },
          });

          if (!existing) {
            await prisma.notification.create({
              data: {
                userId: task.assignedToUserId,
                taskId: task.id,
                type: "Deadline",
                message: `Task "${task.name}" is due tomorrow`,
                link: `/tasks/${task.id}`,
              },
            });
          }
        }

        // Find stuck tasks (InProgress for >3 days with no progress update).
        // Based on the latest TaskProgress entry rather than Task.updatedAt, since
        // the latter also bumps on unrelated edits (e.g. an admin renaming the task).
        const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
        const inProgressTasks = await prisma.task.findMany({
          where: { status: "InProgress" },
          include: {
            assignedTo: true,
            progressUpdates: { orderBy: { id: "desc" }, take: 1 },
          },
        });
        const stuckTasks = inProgressTasks.filter((task) => {
          const lastProgressAt = task.progressUpdates[0]?.updatedAt ?? task.createdAt;
          return lastProgressAt < threeDaysAgo;
        });

        for (const task of stuckTasks) {
          const existing = await prisma.notification.findFirst({
            where: {
              userId: task.assignedToUserId,
              taskId: task.id,
              type: "Alert",
              createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
            },
          });

          if (!existing) {
            await prisma.notification.create({
              data: {
                userId: task.assignedToUserId,
                taskId: task.id,
                type: "Alert",
                message: `Task "${task.name}" has been in progress for more than 3 days`,
                link: `/tasks/${task.id}`,
              },
            });
          }
        }

        // Stand-up reminders, two tiers: a heads-up ~1 hour out, and a final
        // "starting soon" nudge ~10 minutes out. Each tier only fires once per
        // occurrence (deduped on standupId, which is unique per meeting instance).
        const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
        const tenMinutesLater = new Date(now.getTime() + 10 * 60 * 1000);

        async function notifyStandupTier(
          standup: { id: number; projectId: number; link: string | null; scheduledTime: Date; project: { name: string } },
          tag: string,
          buildMessage: (minutesUntil: number) => string
        ) {
          const projectTasks = await prisma.task.findMany({
            where: { projectId: standup.projectId },
            select: { assignedToUserId: true },
            distinct: ["assignedToUserId"],
          });

          const userIds = [...new Set(projectTasks.map((t) => t.assignedToUserId))];
          const minutesUntil = Math.max(0, Math.round((standup.scheduledTime.getTime() - now.getTime()) / 60000));

          for (const userId of userIds) {
            const existing = await prisma.notification.findFirst({
              where: {
                userId,
                standupId: standup.id,
                type: "Standup",
                message: { startsWith: tag },
              },
            });

            if (!existing) {
              await prisma.notification.create({
                data: {
                  userId,
                  standupId: standup.id,
                  type: "Standup",
                  message: `${tag} ${buildMessage(minutesUntil)}`,
                  link: standup.link ?? `/standups`,
                },
              });
            }
          }
        }

        const finalReminderStandups = await prisma.standupMeeting.findMany({
          where: { status: "Scheduled", scheduledTime: { gte: now, lte: tenMinutesLater } },
          include: { project: true },
        });
        for (const standup of finalReminderStandups) {
          await notifyStandupTier(
            standup,
            "🔔",
            (minutesUntil) =>
              minutesUntil <= 1
                ? `Stand-up for ${standup.project.name} is starting now — join now`
                : `Stand-up for ${standup.project.name} starts in ${minutesUntil} minutes — join now`
          );
        }

        const headsUpStandups = await prisma.standupMeeting.findMany({
          where: { status: "Scheduled", scheduledTime: { gt: tenMinutesLater, lte: oneHourLater } },
          include: { project: true },
        });
        for (const standup of headsUpStandups) {
          await notifyStandupTier(
            standup,
            "⏰",
            (minutesUntil) => `Stand-up for ${standup.project.name} starts in ${minutesUntil} minutes`
          );
        }
      } catch (error) {
        console.error("Background job error:", error);
      }
    },
    10 * 60 * 1000
  ); // Run every 10 minutes

  // eslint-disable-next-line no-console
  console.log(`EyeVista API listening on http://localhost:${port}`);
  // eslint-disable-next-line no-console
  console.log(`Background jobs: deadline checker, stuck task detector, standup reminders active`);
});
