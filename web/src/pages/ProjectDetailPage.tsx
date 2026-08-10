import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { useParams } from "react-router-dom";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type Project = {
  id: number;
  name: string;
  description: string | null;
  status: string;
  createdAt: string;
  tasks: Array<{
    id: number;
    name: string;
    status: string;
    priority: string;
    dueDate: string | null;
    assignedTo: { id: number; email: string; name: string };
    updatedAt: string;
  }>;
};

type UserOption = { id: number; name: string; email: string; role: string };

type Priority = "Low" | "Medium" | "High" | "Urgent";

export function ProjectDetailPage() {
  const { token, user } = useAuth();
  const { id } = useParams();
  const projectId = Number(id);

  const [project, setProject] = useState<Project | null>(null);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [taskOpen, setTaskOpen] = useState(false);
  const [taskName, setTaskName] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState<Priority>("Medium");
  const [taskAssigneeId, setTaskAssigneeId] = useState<number | "">("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestReason, setSuggestReason] = useState<string | null>(null);

  const canManage = useMemo(() => user?.role === "admin" || user?.role === "manager" || user?.role === "lead", [user]);

  async function load() {
    if (!token) return;
    if (!Number.isFinite(projectId)) return;

    setError(null);
    setProject(null);
    try {
      const p = await apiFetch<Project>(`/projects/${projectId}`, { token });
      setProject(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load project");
    }
  }

  async function loadUsers() {
    if (!token) return;
    try {
      const list = await apiFetch<UserOption[]>("/users", { token });
      setUsers(list);
    } catch {
      // ignore, page still usable
    }
  }

  useEffect(() => {
    void load();
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, projectId]);

  async function onSuggestPriority() {
    if (!token || !taskName.trim()) return;

    setSuggesting(true);
    setSuggestReason(null);
    try {
      const suggestion = await apiFetch<{ priority: Priority; reason: string }>("/tasks/suggest-priority", {
        token,
        body: { name: taskName, description: taskDesc || undefined },
      });
      setTaskPriority(suggestion.priority);
      setSuggestReason(suggestion.reason);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to suggest priority");
    } finally {
      setSuggesting(false);
    }
  }

  async function onCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (!taskAssigneeId) {
      setError("Please select an assignee");
      return;
    }

    setError(null);
    try {
      await apiFetch("/tasks", {
        token,
        body: {
          projectId,
          name: taskName,
          description: taskDesc || undefined,
          priority: taskPriority,
          assignedToUserId: taskAssigneeId,
          dueDate: taskDueDate ? new Date(taskDueDate).toISOString() : undefined,
        },
      });

      setTaskOpen(false);
      setTaskName("");
      setTaskDesc("");
      setTaskPriority("Medium");
      setTaskAssigneeId("");
      setTaskDueDate("");
      setSuggestReason(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    }
  }

  if (!canManage) {
    return (
      <Box>
        <PageHeader title="Project" subtitle="Not available for this role." />
        <ErrorState message="Project detail is for admin/manager/lead." />
      </Box>
    );
  }

  if (error) {
    return (
      <Box>
        <PageHeader title="Project" subtitle="" right={<Button onClick={() => void load()}>Retry</Button>} />
        <ErrorState message={error} />
      </Box>
    );
  }

  if (!project) {
    return (
      <Box>
        <PageHeader title="Project" subtitle="" />
        <LoadingState label="Loading project..." />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title={project.name}
        subtitle={project.description ?? "No description"}
        right={
          <Box display="flex" gap={1}>
            <Button variant="outlined" onClick={() => void load()}>
              Refresh
            </Button>
            <Button onClick={() => setTaskOpen(true)}>New Task</Button>
          </Box>
        }
      />

      {project.tasks.length === 0 ? (
        <Card>
          <Typography color="text.secondary">No tasks yet. Create the first one.</Typography>
        </Card>
      ) : (
        <Card>
          <Box sx={{ display: "grid", gap: 1.2 }}>
            {project.tasks.map((t) => (
              <Box
                key={t.id}
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 2,
                  p: 1.25,
                  borderRadius: 2,
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Box>
                  <Typography fontWeight={800}>{t.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Assigned to {t.assignedTo.email}
                    {t.dueDate ? ` • Due ${new Date(t.dueDate).toLocaleDateString()}` : ""}
                  </Typography>
                </Box>
                <Box display="flex" gap={1} alignItems="center">
                  <Chip label={t.priority} size="small" variant="outlined" />
                  <Chip label={t.status} size="small" color={t.status === "Blocked" ? "error" : t.status === "Completed" ? "success" : "default"} />
                </Box>
              </Box>
            ))}
          </Box>
        </Card>
      )}

      <Dialog open={taskOpen} onClose={() => setTaskOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>New Task</DialogTitle>
        <form onSubmit={onCreateTask}>
          <DialogContent sx={{ display: "grid", gap: 2, pt: 1 }}>
            <TextField label="Task name" value={taskName} onChange={(e) => setTaskName(e.target.value)} required />
            <TextField label="Description" value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} multiline minRows={3} />

            <Box display="flex" gap={1} alignItems="flex-start">
              <TextField
                select
                label="Priority"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as Priority)}
                helperText={suggestReason ?? " "}
                fullWidth
              >
                <MenuItem value="Low">Low</MenuItem>
                <MenuItem value="Medium">Medium</MenuItem>
                <MenuItem value="High">High</MenuItem>
                <MenuItem value="Urgent">Urgent</MenuItem>
              </TextField>
              <Button
                variant="outlined"
                startIcon={<AutoAwesomeIcon fontSize="small" />}
                onClick={() => void onSuggestPriority()}
                disabled={!taskName.trim() || suggesting}
                sx={{ whiteSpace: "nowrap", mt: 0.25 }}
              >
                {suggesting ? "Thinking…" : "Suggest"}
              </Button>
            </Box>

            <TextField
              select
              label="Assign to"
              value={taskAssigneeId}
              onChange={(e) => setTaskAssigneeId(Number(e.target.value))}
              helperText={users.length === 0 ? "(No users loaded yet — create users as admin first)" : ""}
            >
              {users.map((u) => (
                <MenuItem key={u.id} value={u.id}>
                  {u.name} — {u.email} ({u.role})
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Due date"
              type="datetime-local"
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="text" onClick={() => setTaskOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!taskName.trim() || !taskAssigneeId}>
              Create Task
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {error && (
        <Box mt={2}>
          <ErrorState message={error} />
        </Box>
      )}
    </Box>
  );
}
