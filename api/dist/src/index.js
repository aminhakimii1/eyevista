"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const bcrypt_1 = __importDefault(require("bcrypt"));
const zod_1 = require("zod");
const db_1 = require("./db");
const auth_1 = require("./auth");
const middleware_1 = require("./middleware");
const activity_1 = require("./activity");
const app = (0, express_1.default)();
app.use((0, cors_1.default)({
    origin: process.env.CORS_ORIGIN?.split(",").map((s) => s.trim()) ?? true,
    credentials: true,
}));
app.use(express_1.default.json());
app.get("/health", (_req, res) => res.json({ ok: true }));
const loginSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(1),
});
app.post("/auth/login", async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const user = await db_1.prisma.user.findUnique({
        where: { email: parsed.data.email.toLowerCase() },
        include: { role: true },
    });
    if (!user)
        return res.status(401).json({ error: "Invalid credentials" });
    const ok = await bcrypt_1.default.compare(parsed.data.password, user.passwordHash);
    if (!ok)
        return res.status(401).json({ error: "Invalid credentials" });
    await db_1.prisma.user.update({ where: { id: user.id }, data: { lastLogin: new Date() } });
    const token = (0, auth_1.signToken)({ userId: user.id, role: user.role.name });
    await (0, activity_1.logActivity)({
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
app.get("/auth/me", middleware_1.authRequired, async (req, res) => {
    const user = await db_1.prisma.user.findUnique({
        where: { id: req.user.userId },
        include: { role: true },
    });
    if (!user)
        return res.status(404).json({ error: "User not found" });
    return res.json({ id: user.id, name: user.name, email: user.email, role: user.role.name });
});
// Profile (any authenticated user can view/update own profile)
app.get("/profile", middleware_1.authRequired, async (req, res) => {
    const user = await db_1.prisma.user.findUnique({
        where: { id: req.user.userId },
        include: { role: true },
    });
    if (!user)
        return res.status(404).json({ error: "User not found" });
    return res.json({ id: user.id, name: user.name, email: user.email, role: user.role.name, createdAt: user.createdAt });
});
const updateProfileSchema = zod_1.z
    .object({
    name: zod_1.z.string().min(1).optional(),
    email: zod_1.z.string().email().optional(),
    password: zod_1.z.string().min(6).optional(),
})
    .refine((v) => v.name || v.email || v.password, { message: "No changes provided" });
app.put("/profile", middleware_1.authRequired, async (req, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const data = {};
    if (parsed.data.name)
        data.name = parsed.data.name;
    if (parsed.data.email)
        data.email = parsed.data.email.toLowerCase();
    if (parsed.data.password)
        data.passwordHash = await bcrypt_1.default.hash(parsed.data.password, 10);
    // Pre-check email uniqueness for nicer error.
    if (data.email) {
        const existing = await db_1.prisma.user.findUnique({ where: { email: data.email } });
        if (existing && existing.id !== req.user.userId)
            return res.status(409).json({ error: "Email already exists" });
    }
    const updated = await db_1.prisma.user
        .update({ where: { id: req.user.userId }, data, include: { role: true } })
        .catch(() => null);
    if (!updated)
        return res.status(404).json({ error: "User not found" });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "UserUpdated",
        description: "Updated own profile",
        req,
    });
    return res.json({ id: updated.id, name: updated.name, email: updated.email, role: updated.role.name });
});
// Users list (for task assignment UI)
app.get("/users", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (_req, res) => {
    const users = await db_1.prisma.user.findMany({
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
app.get("/settings", middleware_1.authRequired, async (_req, res) => {
    const settings = await db_1.prisma.systemSettings.findUnique({ where: { id: 1 } });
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
app.get("/admin/roles", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (_req, res) => {
    const roles = await db_1.prisma.role.findMany({ orderBy: { id: "asc" } });
    return res.json(roles);
});
// Admin: users
const adminCreateUserSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(6),
    role: zod_1.z.enum(["admin", "manager", "lead", "employee"]),
});
app.get("/admin/users", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (_req, res) => {
    const users = await db_1.prisma.user.findMany({ include: { role: true }, orderBy: { id: "asc" } });
    return res.json(users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role.name, createdAt: u.createdAt })));
});
app.post("/admin/users", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (req, res) => {
    const parsed = adminCreateUserSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const role = await db_1.prisma.role.findUnique({ where: { name: parsed.data.role } });
    if (!role)
        return res.status(400).json({ error: "Role not found" });
    const passwordHash = await bcrypt_1.default.hash(parsed.data.password, 10);
    try {
        const created = await db_1.prisma.user.create({
            data: {
                name: parsed.data.name,
                email: parsed.data.email.toLowerCase(),
                passwordHash,
                roleId: role.id,
            },
            include: { role: true },
        });
        await (0, activity_1.logActivity)({
            userId: req.user.userId,
            actionType: "UserCreated",
            description: `Created user ${created.email} (${created.role.name})`,
            req,
        });
        return res.status(201).json({ id: created.id, name: created.name, email: created.email, role: created.role.name });
    }
    catch {
        return res.status(409).json({ error: "Email already exists" });
    }
});
const adminUpdateUserSchema = zod_1.z.object({
    name: zod_1.z.string().min(1).optional(),
    email: zod_1.z.string().email().optional(),
    role: zod_1.z.enum(["admin", "manager", "lead", "employee"]).optional(),
    password: zod_1.z.string().min(6).optional(),
});
app.patch("/admin/users/:id", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isFinite(userId))
        return res.status(400).json({ error: "Invalid id" });
    const parsed = adminUpdateUserSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const data = {};
    if (parsed.data.name)
        data.name = parsed.data.name;
    if (parsed.data.email)
        data.email = parsed.data.email.toLowerCase();
    if (parsed.data.password)
        data.passwordHash = await bcrypt_1.default.hash(parsed.data.password, 10);
    if (parsed.data.role) {
        const role = await db_1.prisma.role.findUnique({ where: { name: parsed.data.role } });
        if (!role)
            return res.status(400).json({ error: "Role not found" });
        data.roleId = role.id;
    }
    if (data.email) {
        const existing = await db_1.prisma.user.findUnique({ where: { email: data.email } });
        if (existing && existing.id !== userId)
            return res.status(409).json({ error: "Email already exists" });
    }
    const updated = await db_1.prisma.user.update({ where: { id: userId }, data, include: { role: true } }).catch(() => null);
    if (!updated)
        return res.status(404).json({ error: "User not found" });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "UserUpdated",
        description: `Updated user ${updated.email}`,
        req,
    });
    return res.json({ id: updated.id, name: updated.name, email: updated.email, role: updated.role.name });
});
// Admin: settings
app.get("/admin/settings", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (_req, res) => {
    const settings = await db_1.prisma.systemSettings.findUnique({ where: { id: 1 } });
    return res.json(settings);
});
const settingsSchema = zod_1.z.object({
    enableInsights: zod_1.z.boolean(),
    enableEmailReminders: zod_1.z.boolean(),
    enableStandups: zod_1.z.boolean(),
    idleTimeoutMinutes: zod_1.z.number().int().min(1).max(120),
});
app.put("/admin/settings", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const updated = await db_1.prisma.systemSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...parsed.data, updatedByUserId: req.user.userId },
        update: { ...parsed.data, updatedByUserId: req.user.userId },
    });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "SettingsUpdated",
        description: `Updated system settings (idleTimeoutMinutes=${updated.idleTimeoutMinutes})`,
        req,
    });
    return res.json(updated);
});
// Admin: audit logs
app.get("/admin/audit-logs", middleware_1.authRequired, (0, middleware_1.requireRole)("admin"), async (req, res) => {
    const take = Math.min(Number(req.query.take ?? 50) || 50, 200);
    const logs = await db_1.prisma.activityLog.findMany({
        take,
        orderBy: { createdAt: "desc" },
        include: { user: { include: { role: true } } },
    });
    return res.json(logs.map((l) => ({
        id: l.id,
        createdAt: l.createdAt,
        actionType: l.actionType,
        description: l.description,
        user: l.user ? { id: l.user.id, email: l.user.email, role: l.user.role.name } : null,
    })));
});
// Employee activity ping (for idle reminder instrumentation)
app.post("/activity/ping", middleware_1.authRequired, async (req, res) => {
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "ActivityPing",
        description: "Client activity ping",
        req,
    });
    return res.json({ ok: true });
});
// Dashboard summary (manager/lead/admin)
app.get("/dashboard/summary", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (_req, res) => {
    const [projectsCount, tasksCount, pending, inProgress, completed, blocked] = await Promise.all([
        db_1.prisma.project.count(),
        db_1.prisma.task.count(),
        db_1.prisma.task.count({ where: { status: "Pending" } }),
        db_1.prisma.task.count({ where: { status: "InProgress" } }),
        db_1.prisma.task.count({ where: { status: "Completed" } }),
        db_1.prisma.task.count({ where: { status: "Blocked" } }),
    ]);
    return res.json({
        projectsCount,
        tasksCount,
        byStatus: { pending, inProgress, completed, blocked },
    });
});
// Projects (admin/manager/lead)
const createProjectSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    description: zod_1.z.string().optional(),
});
app.get("/projects", middleware_1.authRequired, (0, middleware_1.requireRole)("manager", "lead"), async (_req, res) => {
    const projects = await db_1.prisma.project.findMany({
        orderBy: { id: "desc" },
        include: {
            createdBy: { select: { id: true, email: true, name: true } },
            _count: { select: { tasks: true } },
        },
    });
    return res.json(projects.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        createdAt: p.createdAt,
        createdBy: p.createdBy,
        tasksCount: p._count.tasks,
    })));
});
app.post("/projects", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const created = await db_1.prisma.project.create({
        data: {
            name: parsed.data.name,
            description: parsed.data.description,
            createdByUserId: req.user.userId,
        },
    });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "TaskCreated",
        description: `Created project ${created.name} (#${created.id})`,
        req,
    });
    return res.status(201).json(created);
});
app.get("/projects/:id", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const projectId = Number(req.params.id);
    if (!Number.isFinite(projectId))
        return res.status(400).json({ error: "Invalid id" });
    const project = await db_1.prisma.project.findUnique({
        where: { id: projectId },
        include: {
            createdBy: { select: { id: true, email: true, name: true } },
            tasks: {
                orderBy: { id: "desc" },
                include: { assignedTo: { select: { id: true, email: true, name: true } } },
            },
        },
    });
    if (!project)
        return res.status(404).json({ error: "Project not found" });
    return res.json(project);
});
// Tasks
const createTaskSchema = zod_1.z.object({
    projectId: zod_1.z.number().int(),
    name: zod_1.z.string().min(1),
    description: zod_1.z.string().optional(),
    priority: zod_1.z.enum(["Low", "Medium", "High", "Urgent"]).default("Medium"),
    assignedToUserId: zod_1.z.number().int(),
    dueDate: zod_1.z.string().optional(),
});
app.post("/tasks", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const project = await db_1.prisma.project.findUnique({ where: { id: parsed.data.projectId } });
    if (!project)
        return res.status(400).json({ error: "Project not found" });
    const assignee = await db_1.prisma.user.findUnique({ where: { id: parsed.data.assignedToUserId } });
    if (!assignee)
        return res.status(400).json({ error: "Assignee not found" });
    const created = await db_1.prisma.task.create({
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
    await db_1.prisma.taskProgress.create({
        data: {
            taskId: created.id,
            userId: created.assignedToUserId,
            status: "Pending",
            progressPercentage: 0,
            remarks: "Task created",
        },
    });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "TaskCreated",
        description: `Created task ${created.name} (#${created.id}) in project #${created.projectId}`,
        req,
    });
    return res.status(201).json(created);
});
app.get("/tasks/my", middleware_1.authRequired, async (req, res) => {
    const tasks = await db_1.prisma.task.findMany({
        where: { assignedToUserId: req.user.userId },
        orderBy: { updatedAt: "desc" },
        include: { project: true },
    });
    return res.json(tasks);
});
app.get("/tasks/:id", middleware_1.authRequired, async (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isFinite(taskId))
        return res.status(400).json({ error: "Invalid id" });
    const task = await db_1.prisma.task.findUnique({
        where: { id: taskId },
        include: {
            project: true,
            assignedTo: { select: { id: true, email: true, name: true } },
            progressUpdates: { orderBy: { id: "desc" }, include: { user: { select: { id: true, email: true, name: true } } } },
        },
    });
    if (!task)
        return res.status(404).json({ error: "Task not found" });
    const canSee = req.user.role === "admin" ||
        req.user.role === "manager" ||
        req.user.role === "lead" ||
        task.assignedToUserId === req.user.userId;
    if (!canSee)
        return res.status(403).json({ error: "Forbidden" });
    return res.json(task);
});
const updateProgressSchema = zod_1.z.object({
    status: zod_1.z.enum(["Pending", "InProgress", "Completed", "Blocked"]),
    progressPercentage: zod_1.z.number().int().min(0).max(100),
    remarks: zod_1.z.string().optional(),
});
app.post("/tasks/:id/progress", middleware_1.authRequired, async (req, res) => {
    const taskId = Number(req.params.id);
    if (!Number.isFinite(taskId))
        return res.status(400).json({ error: "Invalid id" });
    const parsed = updateProgressSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const task = await db_1.prisma.task.findUnique({ where: { id: taskId } });
    if (!task)
        return res.status(404).json({ error: "Task not found" });
    const isAssignee = task.assignedToUserId === req.user.userId;
    const isManager = req.user.role === "admin" || req.user.role === "manager" || req.user.role === "lead";
    if (!isAssignee && !isManager)
        return res.status(403).json({ error: "Forbidden" });
    await db_1.prisma.task.update({
        where: { id: taskId },
        data: { status: parsed.data.status },
    });
    const created = await db_1.prisma.taskProgress.create({
        data: {
            taskId,
            userId: req.user.userId,
            status: parsed.data.status,
            progressPercentage: parsed.data.progressPercentage,
            remarks: parsed.data.remarks,
        },
        include: { user: { select: { id: true, email: true, name: true } } },
    });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "TaskProgressUpdated",
        description: `Updated task #${taskId} progress to ${parsed.data.progressPercentage}% (${parsed.data.status})`,
        req,
    });
    return res.status(201).json(created);
});
// Notifications
app.get("/notifications", middleware_1.authRequired, async (req, res) => {
    const take = Math.min(Number(req.query.take ?? 50) || 50, 100);
    const notifications = await db_1.prisma.notification.findMany({
        where: { userId: req.user.userId },
        orderBy: { createdAt: "desc" },
        take,
        include: { task: { select: { id: true, name: true } } },
    });
    return res.json(notifications);
});
app.patch("/notifications/:id/read", middleware_1.authRequired, async (req, res) => {
    const notificationId = Number(req.params.id);
    if (!Number.isFinite(notificationId))
        return res.status(400).json({ error: "Invalid id" });
    const notification = await db_1.prisma.notification.findUnique({ where: { id: notificationId } });
    if (!notification || notification.userId !== req.user.userId) {
        return res.status(404).json({ error: "Notification not found" });
    }
    const updated = await db_1.prisma.notification.update({
        where: { id: notificationId },
        data: { status: "Read" },
    });
    return res.json(updated);
});
app.post("/notifications/mark-all-read", middleware_1.authRequired, async (req, res) => {
    await db_1.prisma.notification.updateMany({
        where: { userId: req.user.userId, status: "Unread" },
        data: { status: "Read" },
    });
    return res.json({ ok: true });
});
// Stand-up meetings
const createStandupSchema = zod_1.z.object({
    projectId: zod_1.z.number().int(),
    scheduledTime: zod_1.z.string(),
    platform: zod_1.z.enum(["GoogleMeet", "Zoom", "Teams"]),
    link: zod_1.z.string().url().optional(),
    agenda: zod_1.z.string().optional(),
});
app.get("/standups", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (_req, res) => {
    const standups = await db_1.prisma.standupMeeting.findMany({
        orderBy: { scheduledTime: "desc" },
        take: 50,
        include: {
            project: { select: { id: true, name: true } },
            createdBy: { select: { id: true, email: true, name: true } },
        },
    });
    return res.json(standups);
});
app.post("/standups", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const parsed = createStandupSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const project = await db_1.prisma.project.findUnique({ where: { id: parsed.data.projectId } });
    if (!project)
        return res.status(400).json({ error: "Project not found" });
    const created = await db_1.prisma.standupMeeting.create({
        data: {
            projectId: parsed.data.projectId,
            scheduledTime: new Date(parsed.data.scheduledTime),
            platform: parsed.data.platform,
            link: parsed.data.link,
            agenda: parsed.data.agenda,
            createdByUserId: req.user.userId,
        },
        include: {
            project: { select: { id: true, name: true } },
            createdBy: { select: { id: true, email: true, name: true } },
        },
    });
    await (0, activity_1.logActivity)({
        userId: req.user.userId,
        actionType: "TaskCreated",
        description: `Scheduled stand-up for project #${created.projectId} on ${created.scheduledTime.toISOString()}`,
        req,
    });
    // Notify all project members
    const projectTasks = await db_1.prisma.task.findMany({
        where: { projectId: parsed.data.projectId },
        select: { assignedToUserId: true },
        distinct: ["assignedToUserId"],
    });
    const userIds = [...new Set(projectTasks.map((t) => t.assignedToUserId))];
    for (const userId of userIds) {
        await db_1.prisma.notification.create({
            data: {
                userId,
                type: "Standup",
                message: `Stand-up meeting scheduled for ${project.name} on ${new Date(parsed.data.scheduledTime).toLocaleString()}`,
                link: `/standups`,
            },
        });
    }
    return res.status(201).json(created);
});
app.patch("/standups/:id", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const standupId = Number(req.params.id);
    if (!Number.isFinite(standupId))
        return res.status(400).json({ error: "Invalid id" });
    const updateSchema = zod_1.z.object({
        status: zod_1.z.enum(["Scheduled", "Completed", "Cancelled"]).optional(),
        link: zod_1.z.string().url().optional(),
        agenda: zod_1.z.string().optional(),
    });
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid payload" });
    const updated = await db_1.prisma.standupMeeting
        .update({
        where: { id: standupId },
        data: parsed.data,
        include: {
            project: { select: { id: true, name: true } },
            createdBy: { select: { id: true, email: true, name: true } },
        },
    })
        .catch(() => null);
    if (!updated)
        return res.status(404).json({ error: "Stand-up not found" });
    return res.json(updated);
});
// Dashboard with filters
app.get("/dashboard/summary-advanced", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const employeeId = req.query.employeeId ? Number(req.query.employeeId) : undefined;
    const projectId = req.query.projectId ? Number(req.query.projectId) : undefined;
    const priority = req.query.priority;
    const where = {};
    if (employeeId)
        where.assignedToUserId = employeeId;
    if (projectId)
        where.projectId = projectId;
    if (priority)
        where.priority = priority;
    const [projectsCount, tasksCount, pending, inProgress, completed, blocked, byPriority, workload] = await Promise.all([
        db_1.prisma.project.count(projectId ? { where: { id: projectId } } : undefined),
        db_1.prisma.task.count({ where }),
        db_1.prisma.task.count({ where: { ...where, status: "Pending" } }),
        db_1.prisma.task.count({ where: { ...where, status: "InProgress" } }),
        db_1.prisma.task.count({ where: { ...where, status: "Completed" } }),
        db_1.prisma.task.count({ where: { ...where, status: "Blocked" } }),
        Promise.all([
            db_1.prisma.task.count({ where: { ...where, priority: "Low" } }),
            db_1.prisma.task.count({ where: { ...where, priority: "Medium" } }),
            db_1.prisma.task.count({ where: { ...where, priority: "High" } }),
            db_1.prisma.task.count({ where: { ...where, priority: "Urgent" } }),
        ]),
        db_1.prisma.task.groupBy({
            by: ["assignedToUserId"],
            where: { status: { in: ["Pending", "InProgress"] } },
            _count: true,
        }),
    ]);
    const workloadData = await Promise.all(workload.map(async (w) => {
        const user = await db_1.prisma.user.findUnique({
            where: { id: w.assignedToUserId },
            select: { id: true, name: true, email: true },
        });
        return { user, taskCount: w._count };
    }));
    return res.json({
        projectsCount,
        tasksCount,
        byStatus: { pending, inProgress, completed, blocked },
        byPriority: { low: byPriority[0], medium: byPriority[1], high: byPriority[2], urgent: byPriority[3] },
        workload: workloadData.sort((a, b) => b.taskCount - a.taskCount),
    });
});
// Reports endpoint
app.get("/reports/tasks", middleware_1.authRequired, (0, middleware_1.requireRole)("admin", "manager", "lead"), async (req, res) => {
    const startDate = req.query.startDate ? new Date(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? new Date(req.query.endDate) : undefined;
    const where = {};
    if (startDate || endDate) {
        where.createdAt = {};
        if (startDate)
            where.createdAt.gte = startDate;
        if (endDate)
            where.createdAt.lte = endDate;
    }
    const tasks = await db_1.prisma.task.findMany({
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
    await db_1.prisma.systemSettings.upsert({
        where: { id: 1 },
        create: { id: 1 },
        update: {},
    });
    // Background job: check deadlines and create notifications
    setInterval(async () => {
        try {
            const now = new Date();
            const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
            // Find tasks due tomorrow
            const tasksDueSoon = await db_1.prisma.task.findMany({
                where: {
                    status: { in: ["Pending", "InProgress"] },
                    dueDate: { gte: now, lte: tomorrow },
                },
                include: { assignedTo: true },
            });
            for (const task of tasksDueSoon) {
                // Check if notification already exists
                const existing = await db_1.prisma.notification.findFirst({
                    where: {
                        userId: task.assignedToUserId,
                        taskId: task.id,
                        type: "Deadline",
                        createdAt: { gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) },
                    },
                });
                if (!existing) {
                    await db_1.prisma.notification.create({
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
            // Find stuck tasks (InProgress for >3 days with no progress update)
            const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
            const stuckTasks = await db_1.prisma.task.findMany({
                where: {
                    status: "InProgress",
                    updatedAt: { lt: threeDaysAgo },
                },
                include: { assignedTo: true },
            });
            for (const task of stuckTasks) {
                const existing = await db_1.prisma.notification.findFirst({
                    where: {
                        userId: task.assignedToUserId,
                        taskId: task.id,
                        type: "Alert",
                        createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
                    },
                });
                if (!existing) {
                    await db_1.prisma.notification.create({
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
            // Check for upcoming stand-ups (within next hour)
            const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
            const upcomingStandups = await db_1.prisma.standupMeeting.findMany({
                where: {
                    status: "Scheduled",
                    scheduledTime: { gte: now, lte: oneHourLater },
                },
                include: { project: true },
            });
            for (const standup of upcomingStandups) {
                const projectTasks = await db_1.prisma.task.findMany({
                    where: { projectId: standup.projectId },
                    select: { assignedToUserId: true },
                    distinct: ["assignedToUserId"],
                });
                const userIds = [...new Set(projectTasks.map((t) => t.assignedToUserId))];
                for (const userId of userIds) {
                    const existing = await db_1.prisma.notification.findFirst({
                        where: {
                            userId,
                            type: "Standup",
                            message: { contains: standup.project.name },
                            createdAt: { gte: new Date(now.getTime() - 30 * 60 * 1000) },
                        },
                    });
                    if (!existing) {
                        await db_1.prisma.notification.create({
                            data: {
                                userId,
                                type: "Standup",
                                message: `Stand-up meeting for ${standup.project.name} starts in ${Math.round((standup.scheduledTime.getTime() - now.getTime()) / 60000)} minutes`,
                                link: standup.link ?? `/standups`,
                            },
                        });
                    }
                }
            }
        }
        catch (error) {
            console.error("Background job error:", error);
        }
    }, 10 * 60 * 1000); // Run every 10 minutes
    // eslint-disable-next-line no-console
    console.log(`EyeVista API listening on http://localhost:${port}`);
    // eslint-disable-next-line no-console
    console.log(`Background jobs: deadline checker, stuck task detector, standup reminders active`);
});
