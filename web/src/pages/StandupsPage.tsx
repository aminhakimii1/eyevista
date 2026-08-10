import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import EventRepeatIcon from "@mui/icons-material/EventRepeat";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type ActionItem = {
  id: number;
  description: string;
  done: boolean;
  assignedTo: { id: number; name: string; email: string } | null;
};

type Standup = {
  id: number;
  scheduledTime: string;
  platform: "GoogleMeet" | "Zoom" | "Teams";
  link: string | null;
  agenda: string | null;
  notes: string | null;
  status: "Scheduled" | "Completed" | "Cancelled";
  recurrence: "None" | "Daily" | "Weekly";
  seriesId: string | null;
  createdAt: string;
  project: { id: number; name: string };
  createdBy: { id: number; email: string; name: string };
  actionItems: ActionItem[];
};

type Project = {
  id: number;
  name: string;
};

type UserOption = { id: number; name: string; email: string };

export function StandupsPage() {
  const { token, user } = useAuth();
  const [standups, setStandups] = useState<Standup[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [projectId, setProjectId] = useState<number>(0);
  const [scheduledTime, setScheduledTime] = useState("");
  const [platform, setPlatform] = useState<"GoogleMeet" | "Zoom" | "Teams">("GoogleMeet");
  const [link, setLink] = useState("");
  const [agenda, setAgenda] = useState("");
  const [recurrence, setRecurrence] = useState<"None" | "Daily" | "Weekly">("None");
  const [occurrences, setOccurrences] = useState(5);
  const [saving, setSaving] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editingStandup, setEditingStandup] = useState<Standup | null>(null);
  const [editStatus, setEditStatus] = useState<"Scheduled" | "Completed" | "Cancelled">("Scheduled");
  const [editLink, setEditLink] = useState("");
  const [editAgenda, setEditAgenda] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [newItemDescription, setNewItemDescription] = useState("");
  const [newItemAssignee, setNewItemAssignee] = useState<number | "">("");
  const [itemSaving, setItemSaving] = useState(false);

  const [itemsViewStandupId, setItemsViewStandupId] = useState<number | null>(null);
  const itemsViewStandup = useMemo(
    () => standups?.find((s) => s.id === itemsViewStandupId) ?? null,
    [standups, itemsViewStandupId]
  );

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

  async function loadUsers() {
    if (!token || !canManage) return;
    try {
      const list = await apiFetch<UserOption[]>("/users", { token });
      setUsers(list);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void load();
    void loadProjects();
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Keep the dialog open on the freshly reloaded copy of the standup being edited.
  useEffect(() => {
    if (!editingStandup || !standups) return;
    const refreshed = standups.find((s) => s.id === editingStandup.id);
    if (refreshed) setEditingStandup(refreshed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standups]);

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
          recurrence,
          occurrences: recurrence === "None" ? 1 : occurrences,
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
      setRecurrence("None");
      setOccurrences(5);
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
    setEditNotes(standup.notes || "");
    setNewItemDescription("");
    setNewItemAssignee("");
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
          notes: editNotes.trim() || undefined,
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

  async function onCancelSeries(seriesId: string) {
    if (!token) return;
    setError(null);
    try {
      await apiFetch(`/standups/series/${seriesId}/cancel`, { token, method: "PATCH" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel series");
    }
  }

  async function onAddActionItem() {
    if (!token || !editingStandup || !newItemDescription.trim()) return;
    setItemSaving(true);
    setError(null);
    try {
      await apiFetch(`/standups/${editingStandup.id}/action-items`, {
        token,
        body: {
          description: newItemDescription.trim(),
          ...(newItemAssignee ? { assignedToUserId: newItemAssignee } : {}),
        },
      });
      setNewItemDescription("");
      setNewItemAssignee("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add action item");
    } finally {
      setItemSaving(false);
    }
  }

  async function onToggleActionItem(standupId: number, item: ActionItem) {
    if (!token) return;
    setError(null);
    try {
      await apiFetch(`/standups/${standupId}/action-items/${item.id}`, {
        token,
        method: "PATCH",
        body: { done: !item.done },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update action item");
    }
  }

  async function onDeleteActionItem(standupId: number, item: ActionItem) {
    if (!token) return;
    setError(null);
    try {
      await apiFetch(`/standups/${standupId}/action-items/${item.id}`, {
        token,
        method: "DELETE",
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete action item");
    }
  }

  function canToggleItem(item: ActionItem) {
    return canManage || item.assignedTo?.id === user?.id;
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
                <TableCell>Action Items</TableCell>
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
                    {s.recurrence !== "None" && (
                      <Box mt={0.5}>
                        <Chip
                          icon={<EventRepeatIcon fontSize="small" />}
                          label={s.recurrence}
                          size="small"
                          variant="outlined"
                          color="secondary"
                        />
                      </Box>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip label={s.platform} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    {s.link ? (
                      <Button
                        size="small"
                        component="a"
                        href={s.link.startsWith("http") ? s.link : `https://${s.link}`}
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
                    {s.actionItems.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        None
                      </Typography>
                    ) : (
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => setItemsViewStandupId(s.id)}
                        sx={{ textTransform: "none", minWidth: 0, px: 0.5 }}
                      >
                        {s.actionItems.filter((i) => i.done).length}/{s.actionItems.length} done
                      </Button>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{s.createdBy.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {s.createdBy.email}
                    </Typography>
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <Box display="flex" gap={0.5}>
                        <IconButton size="small" onClick={() => openEdit(s)} title="Edit / notes / action items">
                          <EditIcon fontSize="small" />
                        </IconButton>
                        {s.seriesId && s.status === "Scheduled" && (
                          <IconButton
                            size="small"
                            onClick={() => void onCancelSeries(s.seriesId!)}
                            title="Cancel this and all future occurrences in the series"
                          >
                            <EventRepeatIcon fontSize="small" color="error" />
                          </IconButton>
                        )}
                      </Box>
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
              helperText={recurrence !== "None" ? "First occurrence — later ones repeat from this time." : " "}
            />

            <TextField select label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as "GoogleMeet" | "Zoom" | "Teams")}>
              <MenuItem value="GoogleMeet">Google Meet</MenuItem>
              <MenuItem value="Zoom">Zoom</MenuItem>
              <MenuItem value="Teams">Microsoft Teams</MenuItem>
            </TextField>

            <Box display="flex" gap={2}>
              <TextField
                select
                label="Repeats"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as "None" | "Daily" | "Weekly")}
                fullWidth
              >
                <MenuItem value="None">Does not repeat</MenuItem>
                <MenuItem value="Daily">Daily</MenuItem>
                <MenuItem value="Weekly">Weekly</MenuItem>
              </TextField>
              {recurrence !== "None" && (
                <TextField
                  label="Occurrences"
                  type="number"
                  inputProps={{ min: 1, max: 24 }}
                  value={occurrences}
                  onChange={(e) => setOccurrences(Math.min(24, Math.max(1, Number(e.target.value))))}
                  fullWidth
                />
              )}
            </Box>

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
              {saving ? "Scheduling..." : recurrence === "None" ? "Schedule" : `Schedule ${occurrences} occurrences`}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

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

            <TextField
              label="Notes / minutes"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              multiline
              minRows={3}
              placeholder="What was discussed, blockers raised, decisions made..."
            />

            <Divider />

            <Box>
              <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                Action items
              </Typography>

              {editingStandup?.actionItems.length ? (
                <Stack spacing={0.5} mb={1.5}>
                  {editingStandup.actionItems.map((item) => (
                    <Box key={item.id} display="flex" alignItems="center" gap={0.5}>
                      <Checkbox
                        size="small"
                        checked={item.done}
                        onChange={() => void onToggleActionItem(editingStandup!.id, item)}
                      />
                      <Typography
                        variant="body2"
                        sx={{ flex: 1, textDecoration: item.done ? "line-through" : "none" }}
                        color={item.done ? "text.secondary" : "text.primary"}
                      >
                        {item.description}
                        {item.assignedTo ? ` — ${item.assignedTo.name}` : ""}
                      </Typography>
                      <IconButton size="small" onClick={() => void onDeleteActionItem(editingStandup!.id, item)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary" mb={1.5}>
                  No action items yet.
                </Typography>
              )}

              <Box display="flex" gap={1} alignItems="center">
                <TextField
                  size="small"
                  placeholder="New action item..."
                  value={newItemDescription}
                  onChange={(e) => setNewItemDescription(e.target.value)}
                  fullWidth
                />
                <TextField
                  select
                  size="small"
                  label="Assignee"
                  value={newItemAssignee}
                  onChange={(e) => setNewItemAssignee(e.target.value ? Number(e.target.value) : "")}
                  sx={{ minWidth: 160 }}
                >
                  <MenuItem value="">Unassigned</MenuItem>
                  {users.map((u) => (
                    <MenuItem key={u.id} value={u.id}>
                      {u.name}
                    </MenuItem>
                  ))}
                </TextField>
                <Button
                  variant="outlined"
                  onClick={() => void onAddActionItem()}
                  disabled={!newItemDescription.trim() || itemSaving}
                >
                  Add
                </Button>
              </Box>
            </Box>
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

      <Dialog open={itemsViewStandup != null} onClose={() => setItemsViewStandupId(null)} fullWidth maxWidth="xs">
        <DialogTitle>
          Action items
          {itemsViewStandup ? ` — ${itemsViewStandup.project.name}` : ""}
        </DialogTitle>
        <DialogContent>
          {itemsViewStandup?.actionItems.length ? (
            <Stack spacing={0.5} mt={0.5}>
              {itemsViewStandup.actionItems.map((item) => {
                const mine = item.assignedTo?.id === user?.id;
                return (
                  <Box key={item.id} display="flex" alignItems="center" gap={0.5}>
                    <Checkbox
                      size="small"
                      checked={item.done}
                      disabled={!canToggleItem(item)}
                      onChange={() => void onToggleActionItem(itemsViewStandup.id, item)}
                    />
                    <Typography
                      variant="body2"
                      sx={{ flex: 1, textDecoration: item.done ? "line-through" : "none" }}
                      color={item.done ? "text.secondary" : "text.primary"}
                    >
                      {item.description}
                      {item.assignedTo ? ` — ${item.assignedTo.name}` : ""}
                    </Typography>
                    {mine && <Chip label="You" size="small" color="primary" variant="outlined" />}
                  </Box>
                );
              })}
            </Stack>
          ) : (
            <Typography variant="body2" color="text.secondary">
              No action items yet.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setItemsViewStandupId(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
