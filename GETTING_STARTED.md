# EYEVISTA - Getting Started Guide

## Prerequisites

- **Node.js** (version 18 or higher)
- **MySQL** database (XAMPP or standalone)
- **Web browser** (Chrome, Edge, Firefox)

---

## First Time Setup

### 1. Install Dependencies

Open two terminal windows:

**Terminal 1 - Backend (API):**

```bash
cd api
npm install
```

**Terminal 2 - Frontend (Web):**

```bash
cd web
npm install
```

---

### 2. Setup Database

1. Start **MySQL** (if using XAMPP, start MySQL service)
2. Create a new database named `eyevista`
3. Configure database connection in `api/.env` file:

```env
DATABASE_URL="mysql://root:@localhost:3306/eyevista"
JWT_SECRET="your-secret-key-here"
```

4. Run database migrations:

```bash
cd api
npx prisma migrate dev
```

---

### 3. Start the Application

**Terminal 1 - Start Backend:**

```bash
cd api
npm run dev
```

Backend will run on: `http://localhost:3000`

**Terminal 2 - Start Frontend:**

```bash
cd web
npm run dev
```

Frontend will run on: `http://localhost:5173`

---

### 4. First Login

**Default Admin Account:**

- Email: `admin@example.com`
- Password: `admin123`

Open browser and go to: `http://localhost:5173`

---

## Quick Tour

### For Admins/Managers:

1. **Dashboard** - View tasks, projects, and online users
2. **Tasks** - Assign and manage tasks
3. **Projects** - Create and track projects
4. **Stand-ups** - Schedule team meetings
5. **Admin Panel** - Manage users, view audit logs, system settings

### For Employees:

1. **Dashboard** - See your assigned tasks and deadlines
2. **Tasks** - View and update your tasks
3. **Projects** - View project details
4. **Stand-ups** - View scheduled meetings
5. **Profile** - Update your information

---

## Key Features

✅ **Task Management** - Create, assign, and track tasks  
✅ **Project Tracking** - Organize work into projects  
✅ **Real-time Notifications** - Get alerts for important updates  
✅ **Online User Tracking** - See who's currently active  
✅ **Stand-up Meetings** - Schedule and track team meetings  
✅ **Reports & Analytics** - Export reports and view charts  
✅ **Audit Logs** - Track all system activities  
✅ **Role-Based Access** - Admin, Manager, Lead, Employee roles

---

## Common Issues

### Database Connection Error

- Check if MySQL is running
- Verify database name is `eyevista`
- Check `api/.env` file has correct credentials

### Port Already in Use

- Backend: Change port in `api/src/index.ts` (line with `app.listen(3000)`)
- Frontend: Port will auto-increment if 5173 is busy

### Migration Error

```bash
cd api
npx prisma migrate reset
npx prisma migrate dev
```

---

## Support

For questions or issues, contact your system administrator.

**System Version:** 1.0  
**Last Updated:** February 2026
