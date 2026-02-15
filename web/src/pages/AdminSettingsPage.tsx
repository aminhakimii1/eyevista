import { useEffect, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type Settings = {
  id: number;
  enableInsights: boolean;
  enableEmailReminders: boolean;
  enableStandups: boolean;
  idleTimeoutMinutes: number;
  updatedAt: string;
};

export function AdminSettingsPage() {
  const { token } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  async function load() {
    if (!token) return;
    setError(null);
    setSuccess(false);
    try {
      const s = await apiFetch<Settings>("/admin/settings", { token });
      setSettings(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!token || !settings) return;
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const updated = await apiFetch<Settings>("/admin/settings", { token, method: "PUT", body: settings });
      setSettings(updated);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box>
      <PageHeader
        title="System Settings"
        subtitle="Configure insights, reminders, stand-ups, and idle detection."
        right={
          <Button variant="outlined" onClick={() => void load()}>
            Reload
          </Button>
        }
      />

      {error && <ErrorState message={error} />}
      {!error && !settings && <LoadingState label="Loading settings..." />}

      {settings && (
        <Card>
          <Box component="form" onSubmit={onSave} sx={{ display: "grid", gap: 3, maxWidth: 720 }}>
            <Box>
              <Typography variant="h6" fontWeight={800} gutterBottom>
                Feature Toggles
              </Typography>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Enable or disable system-wide features.
              </Typography>

              <Box sx={{ display: "grid", gap: 1.5 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={settings.enableInsights}
                      onChange={(e) => setSettings({ ...settings, enableInsights: e.target.checked })}
                    />
                  }
                  label={
                    <Box>
                      <Typography fontWeight={600}>Enable Insights</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Task and project analytics
                      </Typography>
                    </Box>
                  }
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={settings.enableEmailReminders}
                      onChange={(e) => setSettings({ ...settings, enableEmailReminders: e.target.checked })}
                    />
                  }
                  label={
                    <Box>
                      <Typography fontWeight={600}>Enable Email Reminders</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Send email notifications for deadlines
                      </Typography>
                    </Box>
                  }
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={settings.enableStandups}
                      onChange={(e) => setSettings({ ...settings, enableStandups: e.target.checked })}
                    />
                  }
                  label={
                    <Box>
                      <Typography fontWeight={600}>Enable Stand-ups</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Daily stand-up meeting scheduling
                      </Typography>
                    </Box>
                  }
                />
              </Box>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" fontWeight={800} gutterBottom>
                Idle Detection
              </Typography>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Configure browser inactivity timeout for employee reminders.
              </Typography>

              <TextField
                label="Idle timeout (minutes)"
                type="number"
                inputProps={{ min: 1, max: 120 }}
                value={settings.idleTimeoutMinutes}
                onChange={(e) => setSettings({ ...settings, idleTimeoutMinutes: Number(e.target.value) })}
                sx={{ maxWidth: 280 }}
                helperText="Between 1 and 120 minutes"
              />
            </Box>

            <Divider />

            <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
              <Box display="flex" alignItems="center" gap={1.5}>
                <Typography variant="caption" color="text.secondary">
                  Last updated: {new Date(settings.updatedAt).toLocaleString()}
                </Typography>
                {success && (
                  <Chip
                    icon={<CheckCircleOutlineIcon />}
                    label="Saved successfully"
                    size="small"
                    color="success"
                  />
                )}
              </Box>

              <Button type="submit" disabled={saving} size="large">
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </Box>
          </Box>
        </Card>
      )}
    </Box>
  );
}
