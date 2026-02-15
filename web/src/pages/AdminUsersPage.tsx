import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, PageHeader } from "../ui/components";

type AdminUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  createdAt: string;
};

type RoleName = "admin" | "manager" | "lead" | "employee";

export function AdminUsersPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<RoleName>("employee");
  const [editPassword, setEditPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<RoleName>("employee");

  async function load() {
    if (!token) return;
    setError(null);
    try {
      const list = await apiFetch<AdminUser[]>("/admin/users", { token });
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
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
      await apiFetch("/admin/users", {
        token,
        body: { name, email, password, role },
      });
      setName("");
      setEmail("");
      setPassword("");
      setRole("employee");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  }

  function openEdit(u: AdminUser) {
    setEditUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditRole(u.role as RoleName);
    setEditPassword("");
    setEditOpen(true);
  }

  const editChanged = useMemo(() => {
    if (!editUser) return false;
    return (
      editName.trim() !== editUser.name ||
      editEmail.trim().toLowerCase() !== editUser.email.toLowerCase() ||
      editRole !== (editUser.role as RoleName) ||
      !!editPassword
    );
  }, [editEmail, editName, editPassword, editRole, editUser]);

  async function saveEdit() {
    if (!token || !editUser) return;
    setError(null);

    const body: Partial<{ name: string; email: string; role: RoleName; password: string }> = {};
    if (editName.trim() && editName.trim() !== editUser.name) body.name = editName.trim();
    if (editEmail.trim() && editEmail.trim().toLowerCase() !== editUser.email.toLowerCase()) body.email = editEmail.trim();
    if (editRole !== (editUser.role as RoleName)) body.role = editRole;
    if (editPassword) body.password = editPassword;

    if (Object.keys(body).length === 0) {
      setEditOpen(false);
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/admin/users/${editUser.id}`, { token, method: "PATCH", body });
      setEditOpen(false);
      setEditUser(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <PageHeader title="Users & Roles" subtitle="Create accounts and manage user roles." right={<Button variant="outlined" onClick={() => void load()}>Refresh</Button>} />

      {error && <ErrorState message={error} />}

      <Card>
        <Typography variant="subtitle1" fontWeight={900}>
          Create user
        </Typography>
        <Typography variant="body2" color="text.secondary" mt={0.5}>
          Admin can create managers, leads, and employees.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Box component="form" onSubmit={onCreate} sx={{ display: "grid", gap: 1.2, maxWidth: 620 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 1.2 }}>
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <TextField select label="Role" value={role} onChange={(e) => setRole(e.target.value as RoleName)}>
              <MenuItem value="manager">manager</MenuItem>
              <MenuItem value="lead">lead</MenuItem>
              <MenuItem value="employee">employee</MenuItem>
            </TextField>
          </Box>

          <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

          <Box display="flex" justifyContent="flex-end" gap={1}>
            <Button type="submit" disabled={!name.trim() || !email.trim() || !password}>
              Create
            </Button>
          </Box>
        </Box>
      </Card>

      <Card>
        <Typography variant="subtitle1" fontWeight={900}>
          All users
        </Typography>
        <Typography variant="body2" color="text.secondary" mt={0.5}>
          Click Edit to update name/email/role or reset password.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Email</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Created</TableCell>
              <TableCell align="right">Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} hover>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.name}</TableCell>
                <TableCell>{u.role}</TableCell>
                <TableCell>{new Date(u.createdAt).toLocaleString()}</TableCell>
                <TableCell align="right">
                  <Button size="small" variant="outlined" onClick={() => openEdit(u)}>
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit user</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 1.2, pt: 1 }}>
          <TextField label="Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
          <TextField label="Email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
          <TextField select label="Role" value={editRole} onChange={(e) => setEditRole(e.target.value as RoleName)}>
            <MenuItem value="admin">admin</MenuItem>
            <MenuItem value="manager">manager</MenuItem>
            <MenuItem value="lead">lead</MenuItem>
            <MenuItem value="employee">employee</MenuItem>
          </TextField>
          <TextField
            label="Reset password (optional)"
            type="password"
            value={editPassword}
            onChange={(e) => setEditPassword(e.target.value)}
            helperText="Leave blank to keep existing password"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="text" onClick={() => setEditOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void saveEdit()} disabled={!editUser || saving || !editChanged}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
