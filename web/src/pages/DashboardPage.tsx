import { useEffect, useState } from "react";
import { Box, Button, MenuItem, TextField, Typography } from "@mui/material";
import { BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip, Legend } from "recharts";
import GetAppIcon from "@mui/icons-material/GetApp";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { Card, ErrorState, LoadingState, PageHeader } from "../ui/components";
import { OnlineUsers } from "../components/OnlineUsers";

type Summary = {
  projectsCount: number;
  tasksCount: number;
  byStatus: {
    pending: number;
    inProgress: number;
    completed: number;
    blocked: number;
  };
  byPriority: {
    low: number;
    medium: number;
    high: number;
    urgent: number;
  };
  workload: Array<{
    user: { id: number; name: string; email: string };
    taskCount: number;
  }>;
};

type User = {
  id: number;
  name: string;
  email: string;
  role: string;
};

type Project = {
  id: number;
  name: string;
};

const STATUS_COLORS = {
  pending: "#f59e0b",
  inProgress: "#3b82f6",
  completed: "#10b981",
  blocked: "#ef4444",
};

export function DashboardPage() {
  const { token, user } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [employees, setEmployees] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<number>(0);
  const [selectedProject, setSelectedProject] = useState<number>(0);
  const [selectedPriority, setSelectedPriority] = useState<string>("");

  async function load() {
    if (!token) return;
    setError(null);
    setSummary(null);
    try {
      const params = new URLSearchParams();
      if (selectedEmployee) params.append("employeeId", String(selectedEmployee));
      if (selectedProject) params.append("projectId", String(selectedProject));
      if (selectedPriority) params.append("priority", selectedPriority);

      const s = await apiFetch<Summary>(`/dashboard/summary-advanced?${params.toString()}`, { token });
      setSummary(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    }
  }

  async function loadFilters() {
    if (!token) return;

    try {
      const [u, p] = await Promise.all([
        apiFetch<User[]>("/users", { token }),
        apiFetch<Project[]>("/projects", { token }),
      ]);

      let filteredUsers = u;

      // Admin → See All
      if (user?.role === "admin") {
        filteredUsers = u;
      }

      // Manager → Cannot see Admin
      if (user?.role === "manager") {
        filteredUsers = u.filter((x) => x.role !== "admin");
      }

      // Lead → Only Employee
      if (user?.role === "lead") {
        filteredUsers = u.filter((x) => x.role === "employee");
      }

      setEmployees(filteredUsers);
      setProjects(p);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, selectedEmployee, selectedProject, selectedPriority]);

  useEffect(() => {
    void loadFilters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function exportPDF() {
    if (!summary) return;

    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text("EyeVista Dashboard Report", 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 28);

    autoTable(doc, {
      startY: 35,
      head: [["Metric", "Value"]],
      body: [
        ["Total Projects", String(summary.projectsCount)],
        ["Total Tasks", String(summary.tasksCount)],
        ["Pending", String(summary.byStatus.pending)],
        ["In Progress", String(summary.byStatus.inProgress)],
        ["Completed", String(summary.byStatus.completed)],
        ["Blocked", String(summary.byStatus.blocked)],
      ],
    });

    if (summary.workload.length > 0) {
      const docWithTable = doc as jsPDF & { lastAutoTable: { finalY: number } };
      autoTable(doc, {
        startY: docWithTable.lastAutoTable.finalY + 10,
        head: [["Employee", "Active Tasks"]],
        body: summary.workload.map((w) => [w.user.name, String(w.taskCount)]),
      });
    }

    doc.save(`eyevista-dashboard-${Date.now()}.pdf`);
  }

  if (user?.role !== "admin" && user?.role !== "manager" && user?.role !== "lead") {
    return (
      <Box>
        <PageHeader title="Dashboard" subtitle="Not available for this role." />
        <ErrorState message="This page is for admin/manager/lead." />
      </Box>
    );
  }

  const statusData = summary
    ? [
        { name: "Pending", value: summary.byStatus.pending, color: STATUS_COLORS.pending },
        { name: "In Progress", value: summary.byStatus.inProgress, color: STATUS_COLORS.inProgress },
        { name: "Completed", value: summary.byStatus.completed, color: STATUS_COLORS.completed },
        { name: "Blocked", value: summary.byStatus.blocked, color: STATUS_COLORS.blocked },
      ]
    : [];

  const priorityData = summary
    ? [
        { name: "Low", value: summary.byPriority.low },
        { name: "Medium", value: summary.byPriority.medium },
        { name: "High", value: summary.byPriority.high },
        { name: "Urgent", value: summary.byPriority.urgent },
      ]
    : [];

  return (
    <Box>
      <PageHeader
        title="Dashboard"
        subtitle="Live insights, workload tracking, and visual analytics."
        right={
          <Button variant="outlined" onClick={() => void exportPDF()} startIcon={<GetAppIcon />}>
            Export PDF
          </Button>
        }
      />

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr)" }, mb: 3 }}>
        <TextField
          select
          label="Filter by Employee"
          value={selectedEmployee}
          onChange={(e) => setSelectedEmployee(Number(e.target.value))}
          size="small"
        >
          <MenuItem value={0}>All Employees</MenuItem>
          {employees.map((e) => (
            <MenuItem key={e.id} value={e.id}>
              {e.name}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          label="Filter by Project"
          value={selectedProject}
          onChange={(e) => setSelectedProject(Number(e.target.value))}
          size="small"
        >
          <MenuItem value={0}>All Projects</MenuItem>
          {projects.map((p) => (
            <MenuItem key={p.id} value={p.id}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          label="Filter by Priority"
          value={selectedPriority}
          onChange={(e) => setSelectedPriority(e.target.value)}
          size="small"
        >
          <MenuItem value="">All Priorities</MenuItem>
          <MenuItem value="Low">Low</MenuItem>
          <MenuItem value="Medium">Medium</MenuItem>
          <MenuItem value="High">High</MenuItem>
          <MenuItem value="Urgent">Urgent</MenuItem>
        </TextField>

        <Button variant="outlined" onClick={() => void load()}>
          Refresh
        </Button>
      </Box>

      {error && <ErrorState message={error} />}
      {!error && !summary && <LoadingState label="Loading summary..." />}

      {summary && (
        <Box sx={{ display: "grid", gap: 3 }}>
          <OnlineUsers />

          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "1fr", md: "repeat(12, 1fr)" },
            }}
          >
            <Box sx={{ gridColumn: { xs: "1 / -1", md: "span 3" } }}>
              <Card>
                <Typography variant="overline" color="text.secondary">
                  Projects
                </Typography>
                <Typography variant="h4" fontWeight={900}>
                  {summary.projectsCount}
                </Typography>
              </Card>
            </Box>

            <Box sx={{ gridColumn: { xs: "1 / -1", md: "span 3" } }}>
              <Card>
                <Typography variant="overline" color="text.secondary">
                  Tasks
                </Typography>
                <Typography variant="h4" fontWeight={900}>
                  {summary.tasksCount}
                </Typography>
              </Card>
            </Box>

            <Box sx={{ gridColumn: { xs: "1 / -1", md: "span 3" } }}>
              <Card>
                <Typography variant="overline" color="text.secondary">
                  In Progress
                </Typography>
                <Typography variant="h4" fontWeight={900} color="primary.main">
                  {summary.byStatus.inProgress}
                </Typography>
              </Card>
            </Box>

            <Box sx={{ gridColumn: { xs: "1 / -1", md: "span 3" } }}>
              <Card>
                <Typography variant="overline" color="text.secondary">
                  Blocked
                </Typography>
                <Typography variant="h4" fontWeight={900} color="error.main">
                  {summary.byStatus.blocked}
                </Typography>
              </Card>
            </Box>
          </Box>

          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" } }}>
            <Card>
              <Typography variant="h6" fontWeight={800} gutterBottom>
                Tasks by Status
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Card>

            <Card>
              <Typography variant="h6" fontWeight={800} gutterBottom>
                Tasks by Priority
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={priorityData}>
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="value" fill="#4f46e5" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Box>

          {summary.workload.length > 0 && (
            <Card>
              <Typography variant="h6" fontWeight={800} gutterBottom>
                Workload Heatmap (Active Tasks per Employee)
              </Typography>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Employees with most active (pending/in-progress) tasks
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={summary.workload}>
                  <XAxis dataKey="user.name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="taskCount" fill="#06b6d4" name="Active Tasks" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}
        </Box>
      )}
    </Box>
  );
}
