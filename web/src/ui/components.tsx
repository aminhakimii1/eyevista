import { Alert, Box, CircularProgress, Paper, Typography } from "@mui/material";

export function PageHeader(props: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <Box display="flex" alignItems="flex-start" justifyContent="space-between" gap={2} mb={3}>
      <Box>
        <Typography variant="h4" fontWeight={800} gutterBottom sx={{ background: "linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
          {props.title}
        </Typography>
        {props.subtitle && (
          <Typography variant="body1" color="text.secondary" sx={{ mt: 0.5 }}>
            {props.subtitle}
          </Typography>
        )}
      </Box>
      {props.right}
    </Box>
  );
}

export function Card(props: { children: React.ReactNode }) {
  return (
    <Paper
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 4,
        p: 3,
        backgroundImage: "none",
        boxShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)",
        transition: "box-shadow 0.2s ease-in-out, transform 0.2s ease-in-out",
        "&:hover": {
          boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
        },
      }}
    >
      {props.children}
    </Paper>
  );
}

export function LoadingState(props: { label?: string }) {
  return (
    <Box display="flex" alignItems="center" justifyContent="center" gap={2} py={6}>
      <CircularProgress size={24} thickness={4} />
      <Typography variant="body1" color="text.secondary" fontWeight={500}>
        {props.label ?? "Loading..."}
      </Typography>
    </Box>
  );
}

export function ErrorState(props: { message: string }) {
  return (
    <Alert
      severity="error"
      sx={{
        borderRadius: 3,
        "& .MuiAlert-icon": {
          fontSize: "1.5rem",
        },
      }}
    >
      {props.message}
    </Alert>
  );
}
