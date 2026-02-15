import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type Standup = {
  id: number;
  scheduledTime: string;
  platform: "GoogleMeet" | "Zoom" | "Teams";
  link: string | null;
  agenda: string | null;
  status: "Scheduled" | "Completed" | "Cancelled";
  createdAt: string;
  project: { id: number; name: string };
  createdBy: { id: number; email: string; name: string };
};

type Project = {
  id: number;
  name: string;
};

export function StandupsPage() {
  const { token, user } = useAuth();
  const [standups, setStandups] = useState<Standup[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [projectId, setProjectId] = useState<number>(0);
  const [scheduledTime, setScheduledTime] = useState("");
  const [platform, setPlatform] = useState<"GoogleMeet" | "Zoom" | "Teams">("GoogleMeet");
  const [link, setLink] = useState("");
  const [agenda, setAgenda] = useState("");
  const [saving, setSaving] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editingStandup, setEditingStandup] = useState<Standup | null>(null);
  const [editStatus, setEditStatus] = useState<"Scheduled" | "Completed" | "Cancelled">("Scheduled");
  const [editLink, setEditLink] = useState("");
  const [editAgenda, setEditAgenda] = useState("");

  const canManage = useMemo(() => user?.role === "admin" || user?.role === "manager" || user?.role === "lead", [user]);
  const canView = useMemo(() => canManage || user?.role === "employee", [canManage, user]);

  async function load() {
    if (!token) return;
    setError(null);
    setStandups(null);
    try {
      const list = await apiFetch<Standup[]>("/standups", { token });
      setStandups(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stand-ups");
    }
  }

  async function loadProjects() {
    if (!token) return;
    try {
      const list = await apiFetch<Project[]>("/projects", { token });
      setProjects(list);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void load();
    void loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSaving(true);

    try {
      await apiFetch("/standups", {
        token,
        body: {
          projectId,
          scheduledTime,
          platform,
          ...(link.trim() ? { link: link.trim() } : {}),
          ...(agenda.trim() ? { agenda: agenda.trim() } : {}),
        },
      });
      setCreateOpen(false);
      setProjectId(0);
      setScheduledTime("");
      setLink("");
      setAgenda("");
      setPlatform("GoogleMeet");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule stand-up");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(standup: Standup) {
    setEditingStandup(standup);
    setEditStatus(standup.status);
    setEditLink(standup.link || "");
    setEditAgenda(standup.agenda || "");
    setEditOpen(true);
  }

  async function onUpdate(e: FormEvent) {
    e.preventDefault();
    if (!token || !editingStandup) return;
    setError(null);
    setSaving(true);

    try {
      await apiFetch(`/standups/${editingStandup.id}`, {
        token,
        method: "PATCH",
        body: {
          status: editStatus,
          ...(editLink.trim() ? { link: editLink.trim() } : {}),
          ...(editAgenda.trim() ? { agenda: editAgenda.trim() } : {}),
        },
      });
      setEditOpen(false);
      setEditingStandup(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update stand-up");
    } finally {
      setSaving(false);
    }
  }

  if (!canView) {
    return (
      <Box>
        <PageHeader title="Stand-ups" subtitle="Not available for this role." />
        <ErrorState message="Stand-ups access is restricted." />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Stand-up Meetings"
        subtitle={canManage ? "Schedule daily/weekly stand-ups with auto-reminders." : "View upcoming stand-up meetings and join links."}
        right={
          <Box display="flex" gap={1}>
            <Button variant="outlined" onClick={() => void load()}>
              Refresh
            </Button>
            {canManage && <Button onClick={() => setCreateOpen(true)}>Schedule Stand-up</Button>}
          </Box>
        }
      />

      {error && <ErrorState message={error} />}
      {!error && !standups && <LoadingState label="Loading stand-ups..." />}

      {standups && standups.length === 0 && (
        <Card>
          <Typography color="text.secondary">No stand-ups scheduled yet.</Typography>
        </Card>
      )}

      {standups && standups.length > 0 && (
        <Card>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Project</TableCell>
                <TableCell>Scheduled Time</TableCell>
                <TableCell>Platform</TableCell>
                <TableCell>Link</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Created By</TableCell>
                {canManage && <TableCell>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {standups.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell>
                    <Typography fontWeight={600}>{s.project.name}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>
                      {new Date(s.scheduledTime).toLocaleDateString()}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(s.scheduledTime).toLocaleTimeString()}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={s.platform} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    {s.link ? (
                      <Button 
                        size="small" 
                        component="a" 
                        href={s.link.startsWith('http') ? s.link : `https://${s.link}`} 
                        target="_blank" 
                        rel="noopener noreferrer"
                      >
                        Join
                      </Button>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        No link
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={s.status}
                      size="small"
                      color={
                        s.status === "Completed" ? "success" : s.status === "Cancelled" ? "error" : "primary"
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{s.createdBy.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {s.createdBy.email}
                    </Typography>
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <IconButton size="small" onClick={() => openEdit(s)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Schedule Stand-up Meeting</DialogTitle>
        <form onSubmit={onCreate}>
          <DialogContent sx={{ display: "grid", gap: 2, pt: 1 }}>
            <TextField
              select
              label="Project"
              value={projectId}
              onChange={(e) => setProjectId(Number(e.target.value))}
              required
            >
              <MenuItem value={0} disabled>
                Select project
              </MenuItem>
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Scheduled Time"
              type="datetime-local"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              InputLabelProps={{ shrink: true }}
              required
            />

            <TextField select label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as "GoogleMeet" | "Zoom" | "Teams")}>
              <MenuItem value="GoogleMeet">Google Meet</MenuItem>
              <MenuItem value="Zoom">Zoom</MenuItem>
              <MenuItem value="Teams">Microsoft Teams</MenuItem>
            </TextField>

            <TextField
              label="Meeting Link (optional)"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://meet.google.com/..."
            />

            <TextField
              label="Agenda (optional)"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              multiline
              minRows={3}
              placeholder="Sprint review, blockers discussion..."
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="text" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!projectId || !scheduledTime || saving}>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit Stand-up Meeting</DialogTitle>
        <form onSubmit={onUpdate}>
          <DialogContent sx={{ display: "grid", gap: 2, pt: 1 }}>
            <TextField
              select
              label="Status"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as "Scheduled" | "Completed" | "Cancelled")}
            >
              <MenuItem value="Scheduled">Scheduled</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
              <MenuItem value="Cancelled">Cancelled</MenuItem>
            </TextField>

            <TextField
              label="Meeting Link"
              value={editLink}
              onChange={(e) => setEditLink(e.target.value)}
              placeholder="https://meet.google.com/..."
            />

            <TextField
              label="Agenda"
              value={editAgenda}
              onChange={(e) => setEditAgenda(e.target.value)}
              multiline
              minRows={3}
              placeholder="Sprint review, blockers discussion..."
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="text" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Updating..." : "Update"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
              {saving ? "Scheduling..." : "Schedule"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
