import { useEffect, useState } from "react";
import {
  Box,
  Card,
  CardContent,
  Chip,
  Grid,
  LinearProgress,
  Stack,
  Typography,
  Alert,
  Paper,
} from "@mui/material";
import {
  Assignment as AssignmentIcon,
  CheckCircle as CheckCircleIcon,
  HourglassEmpty as HourglassEmptyIcon,
  TrendingUp as TrendingUpIcon,
  Warning as WarningIcon,
  AccessTime as AccessTimeIcon,
} from "@mui/icons-material";
import { apiFetch } from "../api";
import { useAuth } from "../auth";
import { useNavigate } from "react-router";

type TaskStats = {
  totalTasks: number;
  byStatus: {
    pending: number;
    inProgress: number;
    completed: number;
  };
  overdueTasks: number;
  tasks: Array<{
    id: number;
    name: string;
    description: string;
    status: string;
    priority: string;
    dueDate: string | null;
    progress: number;
    isOverdue: boolean;
    daysUntilDue: number | null;
    project: { id: number; name: string; status: string } | null;
    createdAt: string;
    updatedAt: string;
  }>;
};

export function EmployeeHome() {
  const { token } = useAuth();
  const nav = useNavigate();
  const [stats, setStats] = useState<TaskStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadStats() {
    if (!token) return;
    setError(null);
    try {
      const data = await apiFetch<TaskStats>("/tasks/my-stats", { token });
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load statistics");
    }
  }

  useEffect(() => {
    void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function getProgressColor(progress: number, isOverdue: boolean): "error" | "warning" | "success" {
    if (isOverdue || progress < 30) return "error";
    if (progress < 70) return "warning";
    return "success";
  }

  function getDeadlineText(daysUntilDue: number | null, isOverdue: boolean): string {
    if (isOverdue) return "OVERDUE";
    if (daysUntilDue === null) return "No deadline";
    if (daysUntilDue === 0) return "Due TODAY";
    if (daysUntilDue === 1) return "Due tomorrow";
    if (daysUntilDue < 0) return "OVERDUE";
    if (daysUntilDue <= 3) return `Due in ${daysUntilDue} days ⚠️`;
    return `Due in ${daysUntilDue} days`;
  }

  function getDeadlineColor(daysUntilDue: number | null, isOverdue: boolean): "error" | "warning" | "info" {
    if (isOverdue) return "error";
    if (daysUntilDue !== null && daysUntilDue <= 3) return "warning";
    return "info";
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  if (!stats) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  const completionPercentage =
    stats.totalTasks > 0 ? Math.round((stats.byStatus.completed / stats.totalTasks) * 100) : 0;

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" fontWeight={700} gutterBottom>
        My Dashboard
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Track your tasks, deadlines, and progress
      </Typography>

      {/* Overview Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Total Tasks
                  </Typography>
                  <Typography variant="h4" fontWeight={700}>
                    {stats.totalTasks}
                  </Typography>
                </Box>
                <AssignmentIcon sx={{ fontSize: 40, color: "primary.main", opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    In Progress
                  </Typography>
                  <Typography variant="h4" fontWeight={700} color="warning.main">
                    {stats.byStatus.inProgress}
                  </Typography>
                </Box>
                <TrendingUpIcon sx={{ fontSize: 40, color: "warning.main", opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Completed
                  </Typography>
                  <Typography variant="h4" fontWeight={700} color="success.main">
                    {stats.byStatus.completed}
                  </Typography>
                </Box>
                <CheckCircleIcon sx={{ fontSize: 40, color: "success.main", opacity: 0.7 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card sx={{ bgcolor: stats.overdueTasks > 0 ? "error.main" : "background.paper" }}>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography
                    variant="body2"
                    color={stats.overdueTasks > 0 ? "white" : "text.secondary"}
                  >
                    Overdue
                  </Typography>
                  <Typography
                    variant="h4"
                    fontWeight={700}
                    color={stats.overdueTasks > 0 ? "white" : "error.main"}
                  >
                    {stats.overdueTasks}
                  </Typography>
                </Box>
                <WarningIcon
                  sx={{ fontSize: 40, color: stats.overdueTasks > 0 ? "white" : "error.main", opacity: 0.7 }}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Overall Completion Progress */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" fontWeight={600} gutterBottom>
            Overall Completion
          </Typography>
          <Box display="flex" alignItems="center" gap={2}>
            <Box flex={1}>
              <LinearProgress
                variant="determinate"
                value={completionPercentage}
                sx={{ height: 12, borderRadius: 1 }}
                color={completionPercentage < 30 ? "error" : completionPercentage < 70 ? "warning" : "success"}
              />
            </Box>
            <Typography variant="h6" fontWeight={700}>
              {completionPercentage}%
            </Typography>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
            {stats.byStatus.completed} of {stats.totalTasks} tasks completed
          </Typography>
        </CardContent>
      </Card>

      {/* Task Status Breakdown */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" fontWeight={600} gutterBottom>
            Task Overview by Status
          </Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Paper sx={{ p: 2, textAlign: "center", bgcolor: "grey.100" }}>
                <HourglassEmptyIcon sx={{ fontSize: 32, color: "text.secondary", mb: 1 }} />
                <Typography variant="h5" fontWeight={700}>
                  {stats.byStatus.pending}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Pending
                </Typography>
              </Paper>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Paper sx={{ p: 2, textAlign: "center", bgcolor: "warning.lighter" }}>
                <TrendingUpIcon sx={{ fontSize: 32, color: "warning.main", mb: 1 }} />
                <Typography variant="h5" fontWeight={700} color="warning.main">
                  {stats.byStatus.inProgress}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  In Progress
                </Typography>
              </Paper>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Paper sx={{ p: 2, textAlign: "center", bgcolor: "success.lighter" }}>
                <CheckCircleIcon sx={{ fontSize: 32, color: "success.main", mb: 1 }} />
                <Typography variant="h5" fontWeight={700} color="success.main">
                  {stats.byStatus.completed}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Completed
                </Typography>
              </Paper>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Task List with Progress Bars */}
      <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
        My Tasks ({stats.tasks.length})
      </Typography>

      {stats.tasks.length === 0 ? (
        <Card>
          <CardContent>
            <Typography color="text.secondary" align="center">
              No tasks assigned yet
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={2}>
          {stats.tasks.map((task) => (
            <Card
              key={task.id}
              sx={{
                cursor: "pointer",
                transition: "all 0.2s",
                "&:hover": { boxShadow: 4, transform: "translateY(-2px)" },
                border: task.isOverdue ? "2px solid" : "1px solid",
                borderColor: task.isOverdue ? "error.main" : "divider",
              }}
              onClick={() => nav(`/tasks/${task.id}`)}
            >
              <CardContent>
                <Box display="flex" justifyContent="space-between" alignItems="start" mb={1}>
                  <Box flex={1}>
                    <Typography variant="h6" fontWeight={600} gutterBottom>
                      {task.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      {task.description || "No description"}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1}>
                    <Chip
                      label={task.status}
                      size="small"
                      color={
                        task.status === "Completed"
                          ? "success"
                          : task.status === "InProgress"
                            ? "warning"
                            : "default"
                      }
                    />
                    <Chip
                      label={task.priority}
                      size="small"
                      color={task.priority === "High" ? "error" : task.priority === "Medium" ? "warning" : "info"}
                      variant="outlined"
                    />
                  </Stack>
                </Box>

                {task.project && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
                    📁 {task.project.name}
                  </Typography>
                )}

                {/* Progress Bar */}
                <Box sx={{ mb: 1 }}>
                  <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5}>
                    <Typography variant="caption" fontWeight={600}>
                      Progress
                    </Typography>
                    <Typography variant="caption" fontWeight={700}>
                      {task.progress}%
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={task.progress}
                    color={getProgressColor(task.progress, task.isOverdue)}
                    sx={{ height: 8, borderRadius: 1 }}
                  />
                </Box>

                {/* Deadline Countdown */}
                {task.dueDate && (
                  <Box display="flex" alignItems="center" gap={1}>
                    <AccessTimeIcon sx={{ fontSize: 16 }} />
                    <Chip
                      label={getDeadlineText(task.daysUntilDue, task.isOverdue)}
                      size="small"
                      color={getDeadlineColor(task.daysUntilDue, task.isOverdue)}
                      icon={task.isOverdue ? <WarningIcon /> : undefined}
                    />
                    <Typography variant="caption" color="text.secondary">
                      {new Date(task.dueDate).toLocaleDateString()}
                    </Typography>
                  </Box>
                )}
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
    </Box>
  );
}
