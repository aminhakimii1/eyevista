import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";

type AuditLog = {
  id: number;
  createdAt: string;
  actionType: string;
  description: string;
  user: { id: number; email: string; role: string } | null;
};

const actionColors: Record<string, "default" | "primary" | "secondary" | "success" | "warning" | "error"> = {
  Login: "primary",
  UserCreated: "success",
  UserUpdated: "secondary",
  UserDeleted: "error",
  SettingsUpdated: "warning",
  TaskCreated: "success",
  TaskUpdated: "secondary",
  TaskProgressUpdated: "secondary",
  ActivityPing: "default",
};

export function AdminAuditLogsPage() {
  const { token } = useAuth();
  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!token) return;
    setError(null);
    setLogs(null);
    try {
      const list = await apiFetch<AuditLog[]>("/admin/audit-logs?take=100", { token });
      setLogs(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load logs");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <Box>
      <PageHeader
        title="Audit Logs"
        subtitle="Monitor all system activities, user actions, and security events."
        right={
          <Button variant="outlined" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} />}
      {!error && !logs && <LoadingState label="Loading audit logs..." />}

      {logs && logs.length === 0 && (
        <Card>
          <Typography color="text.secondary">No activity logs yet.</Typography>
        </Card>
      )}

      {logs && logs.length > 0 && (
        <Card>
          <Box sx={{ overflowX: "auto" }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Time</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Action</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>User</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Description</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {logs.map((l) => (
                  <TableRow key={l.id} hover>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      <Typography variant="body2" fontWeight={600}>
                        {new Date(l.createdAt).toLocaleDateString()}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(l.createdAt).toLocaleTimeString()}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={l.actionType}
                        size="small"
                        color={actionColors[l.actionType] ?? "default"}
                        sx={{ fontWeight: 600 }}
                      />
                    </TableCell>
                    <TableCell>
                      {l.user ? (
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            {l.user.email}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {l.user.role.toUpperCase()}
                          </Typography>
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          System
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{l.description}</Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Card>
      )}
    </Box>
  );
}
