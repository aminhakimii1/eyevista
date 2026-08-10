import { useEffect, useState } from "react";
import { Box, Chip, List, ListItem, ListItemText, Typography } from "@mui/material";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card } from "../ui/components";

type OnlineUser = {
  id: number;
  name: string;
  email: string;
  lastActivity: string;
  role: { name: string };
};

type OnlineUsersResponse = {
  idleTimeoutMinutes: number;
  users: OnlineUser[];
};

export function OnlineUsers() {
  const { token } = useAuth();
  const [users, setUsers] = useState<OnlineUser[]>([]);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(5);

  async function load() {
    if (!token) return;
    try {
      const res = await apiFetch<OnlineUsersResponse>("/activity/online-users", { token });
      setUsers(res.users);
      setIdleTimeoutMinutes(res.idleTimeoutMinutes);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (users.length === 0) {
    return (
      <Card>
        <Typography variant="h6" fontWeight={800} gutterBottom>
          Online Users
        </Typography>
        <Typography variant="body2" color="text.secondary">
          No users currently active
        </Typography>
      </Card>
    );
  }

  return (
    <Card>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <Typography variant="h6" fontWeight={800}>
          Online Users
        </Typography>
        <Chip
          label={users.length}
          size="small"
          color="success"
          icon={<FiberManualRecordIcon sx={{ fontSize: 12 }} />}
        />
      </Box>
      <Typography variant="body2" color="text.secondary" mb={1.5}>
        Users active in the last {idleTimeoutMinutes} minute{idleTimeoutMinutes === 1 ? "" : "s"}
      </Typography>
      <List dense>
        {users.map((u) => (
          <ListItem
            key={u.id}
            sx={{
              borderRadius: 1,
              mb: 0.5,
              border: "1px solid",
              borderColor: "divider",
              "&:hover": { bgcolor: "action.hover" },
            }}
          >
            <FiberManualRecordIcon
              sx={{ fontSize: 12, color: "success.main", mr: 1.5 }}
            />
            <ListItemText
              primary={
                <Box display="flex" alignItems="center" gap={1}>
                  <Typography variant="body2" fontWeight={600}>
                    {u.name}
                  </Typography>
                  <Chip label={u.role.name} size="small" variant="outlined" />
                </Box>
              }
              secondary={
                <Typography variant="caption" color="text.secondary">
                  {u.email} • {new Date(u.lastActivity).toLocaleTimeString()}
                </Typography>
              }
            />
          </ListItem>
        ))}
      </List>
    </Card>
  );
}
