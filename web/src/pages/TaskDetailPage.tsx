import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { useIdleReminder } from "../hooks/useIdleReminder";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type Settings = {
  idleTimeoutMinutes: number;
};

type ProgressUpdate = {
  id: number;
  createdAt: string;
  status: "Pending" | "InProgress" | "Completed" | "Blocked";
  progressPercentage: number;
  remarks: string | null;
  user: { id: number; name: string; email: string };
};

type TaskDetail = {
  id: number;
  name: string;
  description: string | null;
  status: "Pending" | "InProgress" | "Completed" | "Blocked";
  priority: "Low" | "Medium" | "High" | "Urgent";
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  project: { id: number; name: string };
  assignedTo: { id: number; name: string; email: string };
  progressUpdates: ProgressUpdate[];
};

type User = {
  id: number;
  name: string;
  email: string;
};

export function TaskDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token, user } = useAuth();

  const taskId = Number(id);

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [users, setUsers] = useState<User[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] = useState<TaskDetail["priority"]>("Medium");
  const [editAssignee, setEditAssignee] = useState<number>(0);
  const [editDueDate, setEditDueDate] = useState("");

  const canEdit = useMemo(() => user?.role === "admin" || user?.role === "manager" || user?.role === "lead", [user]);

  const idleTimeout = settings?.idleTimeoutMinutes ?? 5;

  const idle = useIdleReminder({
    enabled: true,
    timeoutMinutes: idleTimeout,
    onIdle: () => {
      if (!token) return;
      void apiFetch("/activity/idle-alert", { token, method: "POST" }).catch(() => undefined);
    },
    onActive: () => {
      if (!token) return;
      void apiFetch("/activity/ping", { token }).catch(() => undefined);
    },
  });

  const [status, setStatus] = useState<TaskDetail["status"]>("InProgress");
  const [progress, setProgress] = useState<number>(20);
  const [remarks, setRemarks] = useState<string>("");

  const statusColor = useMemo(() => {
    if (!task) return "default" as const;
    if (task.status === "Blocked") return "error" as const;
    if (task.status === "Completed") return "success" as const;
    if (task.status === "InProgress") return "info" as const;
    return "default" as const;
  }, [task]);

  async function load() {
    if (!token) return;
    if (!Number.isFinite(taskId)) {
      setError("Invalid task id");
      return;
    }

    setError(null);
    setTask(null);

    try {
      const t = await apiFetch<TaskDetail>(`/tasks/${taskId}`, { token });
      setTask(t);

      // Initialize form from latest progress/status.
      setStatus(t.status);
      const latest = t.progressUpdates?.[0];
      setProgress(latest?.progressPercentage ?? (t.status === "Completed" ? 100 : t.status === "Pending" ? 0 : 20));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load task");
    }
  }

  async function loadSettings() {
    if (!token) return;
    try {
      const s = await apiFetch<Settings>("/settings", { token });
      setSettings(s);
    } catch {
      // ignore
    }
  }

  async function loadUsers() {
    if (!token) return;
    try {
      const list = await apiFetch<User[]>("/users", { token });
      setUsers(list);
    } catch {
      // ignore
    }
  }

  function openEdit() {
    if (!task) return;
    setEditName(task.name);
    setEditDescription(task.description || "");
    setEditPriority(task.priority);
    setEditAssignee(task.assignedTo.id);
    setEditDueDate(task.dueDate ? task.dueDate.split("T")[0] + "T" + task.dueDate.split("T")[1].substring(0, 5) : "");
    setEditOpen(true);
  }

  async function submitEdit() {
    if (!token || !task) return;
    setSaving(true);
    setError(null);

    try {
      await apiFetch(`/tasks/${task.id}`, {
        token,
        method: "PATCH",
        body: {
          name: editName,
          description: editDescription || undefined,
          priority: editPriority,
          assignedToUserId: editAssignee,
          dueDate: editDueDate || undefined,
        },
      });

      setEditOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task");
    } finally {
      setSaving(false);
    }
  }

  async function submitProgress() {
    if (!token) return;
    if (!Number.isFinite(taskId)) return;

    setSaving(true);
    setError(null);

    try {
      await apiFetch(`/tasks/${taskId}/progress`, {
        token,
        method: "POST",
        body: {
          status,
          progressPercentage: Math.min(100, Math.max(0, Math.round(progress))),
          remarks: remarks.trim() ? remarks.trim() : undefined,
        },
      });

      setRemarks("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update progress");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    void load();
    void loadSettings();
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, taskId]);

  return (
    <Box>
      <PageHeader
        title={task ? task.name : "Task"}
        subtitle={task ? `Project: ${task.project.name} • Assignee: ${task.assignedTo.name}` : "Loading task details"}
        right={
          <Box display="flex" gap={1}>
            <Button variant="text" onClick={() => navigate(-1)}>
              Back
            </Button>
            <Button variant="outlined" onClick={() => void load()}>
              Refresh
            </Button>
          </Box>
        }
      />

      {error && <ErrorState message={error} />}
      {!error && !task && <LoadingState label="Loading task..." />}

      {task && (
        <Box sx={{ display: "grid", gap: 1.2 }}>
          <Card>
            <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={2}>
              <Box flex={1}>
                <Box display="flex" alignItems="center" gap={1}>
                  <Typography variant="h6" fontWeight={900}>
                    {task.name}
                  </Typography>
                  {canEdit && (
                    <IconButton size="small" onClick={openEdit}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  )}
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Project: {task.project.name}
                  {task.dueDate ? ` • Due ${new Date(task.dueDate).toLocaleString()}` : ""}
                </Typography>
              </Box>
              <Box display="flex" gap={1} alignItems="center">
                <Chip label={task.priority} size="small" variant="outlined" />
                <Chip label={task.status} size="small" color={statusColor} />
              </Box>
            </Box>

            {task.description && (
              <Typography mt={1.5} color="text.secondary">
                {task.description}
              </Typography>
            )}

            <Divider sx={{ my: 2 }} />

            <Typography variant="subtitle1" fontWeight={900}>
              Update progress
            </Typography>

            <Box mt={1.2} sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 1.2 }}>
              <TextField
                select
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskDetail["status"])}
              >
                <MenuItem value="Pending">Pending</MenuItem>
                <MenuItem value="InProgress">InProgress</MenuItem>
                <MenuItem value="Completed">Completed</MenuItem>
                <MenuItem value="Blocked">Blocked</MenuItem>
              </TextField>

              <TextField
                label="Progress %"
                type="number"
                inputProps={{ min: 0, max: 100 }}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
              />

              <TextField
                label="Remarks (optional)"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                multiline
                minRows={2}
                sx={{ gridColumn: { xs: "auto", md: "1 / -1" } }}
              />

              <Box display="flex" justifyContent="space-between" alignItems="center" sx={{ gridColumn: { xs: "auto", md: "1 / -1" } }}>
                <Button component={RouterLink} to="/tasks" variant="text">
                  View all my tasks
                </Button>
                <Button onClick={() => void submitProgress()} disabled={saving}>
                  {saving ? "Saving..." : "Submit update"}
                </Button>
              </Box>

              {task.status === "Completed" && (
                <Alert severity="success" sx={{ gridColumn: { xs: "auto", md: "1 / -1" } }}>
                  This task is completed.
                </Alert>
              )}
            </Box>
          </Card>

          <Card>
            <Typography variant="subtitle1" fontWeight={900}>
              Progress history
            </Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              Latest updates appear first.
            </Typography>

            <Divider sx={{ my: 1.5 }} />

            {task.progressUpdates.length === 0 ? (
              <Typography color="text.secondary">No updates yet.</Typography>
            ) : (
              <Box sx={{ display: "grid", gap: 1.1 }}>
                {task.progressUpdates.map((u) => (
                  <Box key={u.id}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" gap={2}>
                      <Box>
                        <Typography fontWeight={800}>
                          {u.progressPercentage}% • {u.status}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(u.createdAt).toLocaleString()} • {u.user.name} ({u.user.email})
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={u.status}
                        color={u.status === "Blocked" ? "error" : u.status === "Completed" ? "success" : u.status === "InProgress" ? "info" : "default"}
                      />
                    </Box>
                    {u.remarks && (
                      <Typography mt={0.6} color="text.secondary">
                        {u.remarks}
                      </Typography>
                    )}
                    <Divider sx={{ mt: 1.2 }} />
                  </Box>
                ))}
              </Box>
            )}
          </Card>
        </Box>
      )}

      <Dialog open={idle.isIdle} onClose={() => idle.markActive()} maxWidth="xs" fullWidth>
        <DialogTitle>Reminder</DialogTitle>
        <DialogContent>
          <Typography>
            No mouse/keyboard movement detected for <b>{idleTimeout}</b> minutes.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={() => void loadSettings()}>
            Reload timeout
          </Button>
          <Button onClick={() => idle.markActive()}>I’m here</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit Task</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: 2 }}>
          <TextField label="Task name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
          <TextField
            label="Description"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            multiline
            minRows={3}
          />
          <TextField
            select
            label="Priority"
            value={editPriority}
            onChange={(e) => setEditPriority(e.target.value as "Low" | "Medium" | "High" | "Urgent")}
          >
            <MenuItem value="Low">Low</MenuItem>
            <MenuItem value="Medium">Medium</MenuItem>
            <MenuItem value="High">High</MenuItem>
            <MenuItem value="Urgent">Urgent</MenuItem>
          </TextField>
          <TextField
            select
            label="Assign to"
            value={editAssignee}
            onChange={(e) => setEditAssignee(Number(e.target.value))}
          >
            {users.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name} ({u.email})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Due date"
            type="datetime-local"
            value={editDueDate}
            onChange={(e) => setEditDueDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="text" onClick={() => setEditOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void submitEdit()} disabled={saving || !editName.trim() || !editAssignee}>
            {saving ? "Updating..." : "Update"}
          </Button>
        </DialogActions>
      </Dialog>    </Box>
  );
}
