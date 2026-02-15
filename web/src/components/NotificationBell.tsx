import { useEffect, useState } from "react";
import {
  Badge,
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Menu,
  Typography,
} from "@mui/material";
import NotificationsIcon from "@mui/icons-material/Notifications";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api";
import { useAuth } from "../auth";

type Notification = {
  id: number;
  type: string;
  message: string;
  link: string | null;
  status: "Unread" | "Read" | "Dismissed";
  createdAt: string;
  task: { id: number; name: string } | null;
};

export function NotificationBell() {
  const { token } = useAuth();
  const nav = useNavigate();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  async function load() {
    if (!token) return;
    try {
      const list = await apiFetch<Notification[]>("/notifications?take=20", { token });
      setNotifications(list);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 30000); // Poll every 30s
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const unreadCount = notifications.filter((n) => n.status === "Unread").length;

  async function markAsRead(id: number) {
    if (!token) return;
    try {
      await apiFetch(`/notifications/${id}/read`, { token, method: "PATCH" });
      await load();
    } catch {
      // ignore
    }
  }

  async function markAllRead() {
    if (!token) return;
    try {
      await apiFetch("/notifications/mark-all-read", { token, method: "POST" });
      await load();
    } catch {
      // ignore
    }
  }

  function handleClick(n: Notification) {
    void markAsRead(n.id);
    if (n.link) nav(n.link);
    setAnchorEl(null);
  }

  return (
    <>
      <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} sx={{ color: "text.primary" }}>
        <Badge badgeContent={unreadCount} color="error">
          <NotificationsIcon />
        </Badge>
      </IconButton>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        PaperProps={{
          sx: {
            width: 400,
            maxWidth: "90vw",
            maxHeight: 500,
            borderRadius: 3,
            boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
          },
        }}
      >
        <Box sx={{ px: 2.5, py: 1.5, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Typography variant="h6" fontWeight={800}>
            Notifications
          </Typography>
          {unreadCount > 0 && (
            <IconButton size="small" onClick={() => void markAllRead()} title="Mark all as read">
              <CheckCircleIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
        <Divider />

        {notifications.length === 0 && (
          <Box sx={{ px: 2.5, py: 3, textAlign: "center" }}>
            <Typography color="text.secondary">No notifications</Typography>
          </Box>
        )}

        <List sx={{ p: 0 }}>
          {notifications.map((n) => (
            <ListItemButton
              key={n.id}
              onClick={() => handleClick(n)}
              sx={{
                py: 1.5,
                px: 2.5,
                bgcolor: n.status === "Unread" ? "action.hover" : "transparent",
                borderLeft: n.status === "Unread" ? "3px solid" : "3px solid transparent",
                borderLeftColor: n.status === "Unread" ? "primary.main" : "transparent",
              }}
            >
              <ListItemText
                primary={
                  <Typography variant="body2" fontWeight={n.status === "Unread" ? 700 : 400}>
                    {n.message}
                  </Typography>
                }
                secondary={
                  <Typography variant="caption" color="text.secondary">
                    {new Date(n.createdAt).toLocaleString()} • {n.type}
                  </Typography>
                }
              />
            </ListItemButton>
          ))}
        </List>
      </Menu>
    </>
  );
}
