import { useEffect, useState, type FormEvent } from "react";
import { Box, Button, Divider, TextField, Typography } from "@mui/material";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type Profile = {
  id: number;
  name: string;
  email: string;
  role: string;
  createdAt: string;
};

export function ProfilePage() {
  const { token, user, refreshMe } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");

  async function load() {
    if (!token) return;
    setError(null);
    setSuccess(null);
    setProfile(null);

    try {
      const p = await apiFetch<Profile>("/profile", { token });
      setProfile(p);
      setName(p.name);
      setEmail(p.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!token) return;

    setError(null);
    setSuccess(null);

    if (password && password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    if (password !== password2) {
      setError("Passwords do not match");
      return;
    }

    setSaving(true);
    try {
      const body: Partial<{ name: string; email: string; password: string }> = {};
      if (profile && name.trim() && name.trim() !== profile.name) body.name = name.trim();
      if (profile && email.trim() && email.trim().toLowerCase() !== profile.email.toLowerCase()) body.email = email.trim();
      if (password) body.password = password;

      await apiFetch("/profile", { token, method: "PUT", body });
      setPassword("");
      setPassword2("");
      setSuccess("Profile updated");
      await refreshMe();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box>
      <PageHeader title="Profile" subtitle="Edit your account details." />

      {error && <ErrorState message={error} />}
      {!error && !profile && <LoadingState label="Loading profile..." />}

      {profile && (
        <Card>
          <Box display="flex" justifyContent="space-between" flexWrap="wrap" gap={2}>
            <Box>
              <Typography variant="h6" fontWeight={900}>
                {user?.name ?? profile.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Role: {profile.role.toUpperCase()} • Created {new Date(profile.createdAt).toLocaleString()}
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ my: 2 }} />

          <Box component="form" onSubmit={onSave} sx={{ display: "grid", gap: 1.2, maxWidth: 520 }}>
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <TextField label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />

            <Divider sx={{ my: 1 }} />

            <TextField
              label="New password (optional)"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <TextField
              label="Confirm new password"
              type="password"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
            />

            {success && <Typography color="success.main">{success}</Typography>}

            <Box display="flex" gap={1} justifyContent="flex-end">
              <Button variant="outlined" onClick={() => void load()}>
                Reset
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </Box>
          </Box>
        </Card>
      )}
    </Box>
  );
}
