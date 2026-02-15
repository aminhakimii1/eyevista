import {
  AppBar,
  Avatar,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import FolderIcon from "@mui/icons-material/Folder";
import TaskIcon from "@mui/icons-material/Task";
import SettingsIcon from "@mui/icons-material/Settings";
import PeopleIcon from "@mui/icons-material/People";
import HistoryIcon from "@mui/icons-material/History";
import AccountCircleIcon from "@mui/icons-material/AccountCircle";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/Menu";
import EventIcon from "@mui/icons-material/Event";
import { useMemo, useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { NotificationBell } from "../components/NotificationBell";
import { apiFetch } from "../api";

const drawerWidth = 280;

type NavItem = { to: string; label: string; icon: React.ReactNode; roles?: string[] };

export function AppShell(props: { children: React.ReactNode }) {
  const { user, logout, token } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const lastPingRef = useRef<number>(0);

  // Global activity tracking with heartbeat
  // - Sends ping on mouse/keyboard activity (throttled to once per minute)
  // - Sends automatic heartbeat every 60 seconds even when browser is in background
  // - This ensures users stay "online" even when working in AutoCAD, VS Code, etc.
  useEffect(() => {
    if (!token) return;

    const sendPing = () => {
      lastPingRef.current = Date.now();
      void apiFetch("/activity/ping", { method: "POST", token }).catch(() => undefined);
    };

    const handleActivity = () => {
      const now = Date.now();
      const timeSinceLastPing = now - lastPingRef.current;
      
      // Only ping if more than 1 minute since last ping (activity-based)
      if (timeSinceLastPing > 60000) {
        sendPing();
      }
    };

    // Activity listeners (only fire when browser tab is active)
    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "wheel"];
    for (const ev of events) {
      window.addEventListener(ev, handleActivity, { passive: true });
    }

    // Initial ping on mount
    sendPing();

    // Heartbeat: send ping every 60 seconds regardless of activity
    // This keeps users online even when browser is in background
    const heartbeat = setInterval(sendPing, 60000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, handleActivity);
      }
      clearInterval(heartbeat);
    };
  }, [token]);

  const items = useMemo<NavItem[]>(() => {
    return [
      { to: "/dashboard", label: "Dashboard", icon: <DashboardIcon />, roles: ["admin", "manager", "lead"] },
      { to: "/employee-dashboard", label: "Dashboard", icon: <DashboardIcon />, roles: ["employee"] },
      { to: "/projects", label: "Projects", icon: <FolderIcon />, roles: ["manager", "lead"] },
      { to: "/tasks", label: "My Tasks", icon: <TaskIcon /> , roles: ["manager", "lead", "employee"]},
      { to: "/standups", label: "Stand-ups", icon: <EventIcon /> , roles: ["manager", "lead", "employee"] },
      { to: "/profile", label: "Profile", icon: <AccountCircleIcon /> },
      { to: "/admin/users", label: "Admin: Users", icon: <PeopleIcon />, roles: ["admin"] },
      { to: "/admin/settings", label: "Admin: Settings", icon: <SettingsIcon />, roles: ["admin"] },
      { to: "/admin/audit-logs", label: "Admin: Audit Logs", icon: <HistoryIcon />, roles: ["admin"] },
    ];
  }, []);

  const visibleItems = items.filter((i) => !i.roles || (user?.role ? i.roles.includes(user.role) : false));

  function isActive(to: string) {
    return location.pathname === to || location.pathname.startsWith(to + "/");
  }

  const drawer = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: "#fafbfc" }}>
      <Box sx={{ p: 3 }}>
        <Typography
          variant="h5"
          fontWeight={900}
          sx={{
            background: "linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
          }}
        >
          EyeVista
        </Typography>
        <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ mt: 0.5, display: "block" }}>
          {user?.role?.toUpperCase()} • {user?.name}
        </Typography>
      </Box>
      <Divider />

      <List sx={{ px: 1.5, py: 1.5, flex: 1 }}>
        {visibleItems.map((i) => (
          <ListItemButton
            key={i.to}
            component={Link}
            to={i.to}
            selected={isActive(i.to)}
            onClick={() => setMobileOpen(false)}
            sx={{
              borderRadius: 2.5,
              mb: 0.5,
              transition: "all 0.2s ease-in-out",
              "&.Mui-selected": {
                background: "linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)",
                color: "white",
                fontWeight: 700,
                boxShadow: "0 4px 6px -1px rgba(79, 70, 229, 0.3)",
                "&:hover": {
                  background: "linear-gradient(135deg, #4338ca 0%, #0891b2 100%)",
                },
                "& .MuiListItemIcon-root": {
                  color: "white",
                },
              },
              "&:hover": {
                bgcolor: "rgba(79, 70, 229, 0.08)",
                transform: "translateX(4px)",
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 40, transition: "color 0.2s" }}>{i.icon}</ListItemIcon>
            <ListItemText
              primary={i.label}
              primaryTypographyProps={{
                fontWeight: isActive(i.to) ? 700 : 600,
                fontSize: "0.9375rem",
              }}
            />
          </ListItemButton>
        ))}
      </List>

      <Divider />
      <Box sx={{ p: 1.5 }}>
        <ListItemButton
          onClick={() => {
            logout();
            nav("/login");
          }}
          sx={{
            borderRadius: 2.5,
            transition: "all 0.2s ease-in-out",
            "&:hover": {
              bgcolor: "rgba(239, 68, 68, 0.08)",
              color: "error.main",
              "& .MuiListItemIcon-root": {
                color: "error.main",
              },
            },
          }}
        >
          <ListItemIcon sx={{ minWidth: 40, transition: "color 0.2s" }}>
            <LogoutIcon />
          </ListItemIcon>
          <ListItemText primary="Logout" primaryTypographyProps={{ fontWeight: 600, fontSize: "0.9375rem" }} />
        </ListItemButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar
        position="fixed"
        color="inherit"
        sx={{
          borderBottom: "1px solid",
          borderColor: "divider",
          boxShadow: "none",
          zIndex: (t) => t.zIndex.drawer + 1,
          backdropFilter: "blur(10px)",
          backgroundColor: "rgba(255, 255, 255, 0.85)",
        }}
      >
        <Toolbar sx={{ gap: 1.5 }}>
          <IconButton
            onClick={() => setMobileOpen((v) => !v)}
            sx={{ display: { md: "none" } }}
            aria-label="Open menu"
          >
            <MenuIcon />
          </IconButton>

          <Typography fontWeight={800} fontSize="1.125rem" sx={{ flex: 1 }}>
            {visibleItems.find((i) => isActive(i.to))?.label ?? "EyeVista"}
          </Typography>

          <NotificationBell />

          <Avatar
            sx={{
              width: 38,
              height: 38,
              background: "linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)",
              fontWeight: 700,
              boxShadow: "0 2px 4px rgba(79, 70, 229, 0.3)",
            }}
          >
            {(user?.name ?? "U").slice(0, 1).toUpperCase()}
          </Avatar>
        </Toolbar>
      </AppBar>

      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: "none", md: "block" },
          width: drawerWidth,
          flexShrink: 0,
          [`& .MuiDrawer-paper`]: {
            width: drawerWidth,
            boxSizing: "border-box",
            borderRight: "1px solid",
            borderColor: "divider",
          },
        }}
      >
        <Toolbar />
        {drawer}
      </Drawer>

      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", md: "none" },
          [`& .MuiDrawer-paper`]: { width: drawerWidth },
        }}
      >
        <Toolbar />
        {drawer}
      </Drawer>

      <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3 }, pt: { xs: 10, md: 11 } }}>
        {props.children}
      </Box>
    </Box>
  );
}
