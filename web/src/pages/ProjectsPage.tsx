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
  TextField,
  Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { Link as RouterLink } from "react-router-dom";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type ProjectListItem = {
  id: number;
  name: string;
  description: string | null;
  status: string;
  createdAt: string;
  createdBy: { id: number; email: string; name: string };
  tasksCount: number;
};

export function ProjectsPage() {
  const { token, user } = useAuth();
  const [projects, setProjects] = useState<ProjectListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectListItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStatus, setEditStatus] = useState<"Active" | "Completed" | "OnHold">("Active");

  const canManage = useMemo(() => user?.role === "admin" || user?.role === "manager" || user?.role === "lead", [user]);

  async function load() {
    if (!token) return;
    setError(null);
    setProjects(null);
    try {
      const list = await apiFetch<ProjectListItem[]>("/projects", { token });
      setProjects(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await apiFetch("/projects", {
        token,
        body: { name, description: description || undefined },
      });
      setCreateOpen(false);
      setName("");
      setDescription("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    }
  }

  function openEdit(project: ProjectListItem) {
    setEditingProject(project);
    setEditName(project.name);
    setEditDescription(project.description || "");
    setEditStatus(project.status as "Active" | "Completed" | "OnHold");
    setEditOpen(true);
  }

  async function onUpdate(e: FormEvent) {
    e.preventDefault();
    if (!token || !editingProject) return;
    setError(null);
    try {
      await apiFetch(`/projects/${editingProject.id}`, {
        token,
        method: "PATCH",
        body: {
          name: editName,
          description: editDescription || undefined,
          status: editStatus,
        },
      });
      setEditOpen(false);
      setEditingProject(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update project");
    }
  }

  if (!canManage) {
    return (
      <Box>
        <PageHeader title="Projects" subtitle="Not available for this role." />
        <ErrorState message="Projects page is for admin/manager/lead." />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Projects"
        subtitle="Create projects and manage tasks with real database data."
        right={
          <Box display="flex" gap={1}>
            <Button variant="outlined" onClick={() => void load()}>
              Refresh
            </Button>
            <Button onClick={() => setCreateOpen(true)}>New Project</Button>
          </Box>
        }
      />

      {error && <ErrorState message={error} />}
      {!error && !projects && <LoadingState label="Loading projects..." />}

      {projects && (
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: { xs: "1fr", md: "repeat(12, 1fr)" },
          }}
        >
          {projects.map((p) => (
            <Box key={p.id} sx={{ gridColumn: { xs: "1 / -1", md: "span 6", lg: "span 4" } }}>
              <Card>
                <Box display="flex" justifyContent="space-between" gap={2}>
                  <Box flex={1}>
                    <Box display="flex" alignItems="center" gap={1} mb={1}>
                      <Typography variant="h6" fontWeight={900}>
                        {p.name}
                      </Typography>
                      <Chip label={p.status} size="small" color={p.status === "Completed" ? "success" : p.status === "OnHold" ? "warning" : "primary"} />
                    </Box>
                    <Typography variant="body2" color="text.secondary">
                      {p.description || "No description"}
                    </Typography>
                  </Box>
                  <Box textAlign="right">
                    <Typography variant="overline" color="text.secondary">
                      Tasks
                    </Typography>
                    <Typography variant="h6" fontWeight={900}>
                      {p.tasksCount}
                    </Typography>
                  </Box>
                </Box>

                <Box mt={2} display="flex" justifyContent="space-between" alignItems="center">
                  <Typography variant="caption" color="text.secondary">
                    Created by {p.createdBy.email}
                  </Typography>
                  <Box display="flex" gap={1}>
                    <IconButton size="small" onClick={() => openEdit(p)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                    <Button component={RouterLink} to={`/projects/${p.id}`} variant="outlined" size="small">
                      Open
                    </Button>
                  </Box>
                </Box>
              </Card>
            </Box>
          ))}
        </Box>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>New Project</DialogTitle>
        <form onSubmit={onCreate}>
          <DialogContent sx={{ display: "grid", gap: 2, pt: 1 }}>
            <TextField label="Project name" value={name} onChange={(e) => setName(e.target.value)} required />
            <TextField
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              multiline
              minRows={3}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="text" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Create
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit Project</DialogTitle>
        <form onSubmit={onUpdate}>
          <DialogContent sx={{ display: "grid", gap: 2, pt: 1 }}>
            <TextField label="Project name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            <TextField
              label="Description"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              multiline
              minRows={3}
            />
            <TextField select label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as "Active" | "Completed" | "OnHold")}>
              <MenuItem value="Active">Active</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
              <MenuItem value="OnHold">On Hold</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="text" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!editName.trim()}>
              Update
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
