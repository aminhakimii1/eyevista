import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Typography,
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { useIdleReminder } from "../hooks/useIdleReminder";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type Task = {
  id: number;
  name: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  updatedAt: string;
  project: { id: number; name: string };
};

type Settings = {
  idleTimeoutMinutes: number;
};

export function TasksPage() {
  const { token, user } = useAuth();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const roleLabel = useMemo(() => (user?.role ? user.role.toUpperCase() : ""), [user]);

  async function load() {
    if (!token) return;
    setError(null);
    setTasks(null);
    try {
      const list = await apiFetch<Task[]>("/tasks/my", { token });
      setTasks(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks");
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

  useEffect(() => {
    void load();
    void loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <Box>
      <PageHeader
        title="My Tasks"
        subtitle={`Real tasks assigned to you • ${roleLabel}`}
        right={
          <Button variant="outlined" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} />}
      {!error && !tasks && <LoadingState label="Loading tasks..." />}

      {tasks && tasks.length === 0 && (
        <Card>
          <Typography color="text.secondary">No tasks assigned yet.</Typography>
        </Card>
      )}

      {tasks && tasks.length > 0 && (
        <Box sx={{ display: "grid", gap: 1.2 }}>
          {tasks.map((t) => (
            <Card key={t.id}>
              <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={2}>
                <Box>
                  <Typography variant="h6" fontWeight={900}>
                    {t.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Project: {t.project.name}
                    {t.dueDate ? ` • Due ${new Date(t.dueDate).toLocaleString()}` : ""}
                  </Typography>
                </Box>
                <Box display="flex" gap={1} alignItems="center">
                  <Chip label={t.priority} size="small" variant="outlined" />
                  <Chip label={t.status} size="small" color={t.status === "Blocked" ? "error" : t.status === "Completed" ? "success" : "default"} />
                </Box>
              </Box>

              <Box mt={2} display="flex" justifyContent="space-between" alignItems="center" gap={2}>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    Updated: {new Date(t.updatedAt).toLocaleString()}
                  </Typography>
                  <LinearProgress sx={{ mt: 0.8, height: 8, borderRadius: 4 }} variant="determinate" value={t.status === "Completed" ? 100 : t.status === "InProgress" ? 55 : 10} />
                </Box>
                <Button component={RouterLink} to={`/tasks/${t.id}`} variant="outlined">
                  Open
                </Button>
              </Box>
            </Card>
          ))}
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

      <Box mt={2}>
        <Typography variant="caption" color="text.secondary">
          Idle detection works inside the browser tab.
        </Typography>
      </Box>
    </Box>
  );
}
