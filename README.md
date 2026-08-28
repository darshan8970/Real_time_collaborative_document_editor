# Real-Time Collaborative Document Editor

<div align="center">

![MERN](https://img.shields.io/badge/MERN-Fullstack-22c55e?style=for-the-badge)
![Socket.io](https://img.shields.io/badge/Socket.io-Realtime-010101?style=for-the-badge&logo=socketdotio)
![React](https://img.shields.io/badge/React%2018-Vite-61dafb?style=for-the-badge&logo=react)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS%20v4-38bdf8?style=for-the-badge&logo=tailwindcss)

**Ghousia College of Engineering, Ramanagaram**  
*Department of Computer Science & Engineering • Project Phase-I (BCG685)*

<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit_Website-2563eb?style=for-the-badge&logo=render&logoColor=white)](https://real-time-collaborative-document-editor.onrender.com)

</div>

---

## ⚡ Highlights

- **Multi-User Editing**: Seamless concurrent rich-text editing with sub-millisecond synchronization.
- **Operational Transformation (OT)**: Conflict-free real-time Delta merging guaranteeing document convergence.
- **Live Cursors & Presence**: Visualizes collaborator carets and selections with custom colored name tags.
- **User Authentication**: Secure JWT signup/login with bcrypt password hashing.
- **Revision History**: Auto-saves document snapshots with an interactive timeline viewer.
- **Export Formats**: Instant download as Plain Text (`.txt`) or HTML (`.html`).

---

## 🛠️ Tech Stack

| Area | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Quill.js, `quill-cursors`, Tailwind CSS, Lucide Icons |
| **Backend** | Node.js, Express.js, Socket.IO v4, OT Transformation Engine |
| **Database** | MongoDB Atlas / Mongoose (with instant local memory fallback) |
| **Auth & Security** | JSON Web Tokens (JWT), Bcrypt.js |

---

## 🚀 Quick Start (Local Setup)

### 1. Install Dependencies
```bash
git clone https://github.com/darshan8970/Real_time_collaborative_document_editor.git
cd Real_time_collaborative_document_editor
npm run install-all
```

### 2. Start Application
```bash
npm run dev
```

- **Frontend**: [http://localhost:5173](http://localhost:5173)
- **Backend API & Sockets**: [http://localhost:5000](http://localhost:5000)

*(Note: Zero configuration required! The backend automatically uses local memory storage if no MongoDB URI is provided).*

---

## ☁️ Deployment Guide

### Option 1: Render (Unified - Recommended)

1. Create a **Web Service** on [Render](https://dashboard.render.com/) connected to your GitHub repo.
2. Set:
   - **Build Command**: `npm run build`
   - **Start Command**: `npm start`
3. Add **Environment Variables**:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = `mongodb+srv://<username>:<password>@cluster.mongodb.net/collab-editor?retryWrites=true&w=majority`
   - `JWT_SECRET` = `<your-jwt-secret>`
   - `CLIENT_URL` = `*`
4. Click **Deploy**.

---

### Option 2: Decoupled (Vercel Frontend + Render Backend)

- **Backend (Render)**: Set Root Directory to `server`, Build: `npm install`, Start: `npm start`.
- **Frontend (Vercel)**: Set Root Directory to `client`, Framework: `Vite`, and add environment variable: `VITE_SERVER_URL=https://your-backend.onrender.com`.

---

## 📁 Project Structure

```text
├── client/              # React (Vite) Frontend + Quill Editor
│   ├── src/
│   │   ├── components/  # Navbar & Revision History Modal
│   │   ├── context/     # Auth Context & State
│   │   └── pages/       # Login, Register, Dashboard, Editor
├── server/              # Express Backend & Socket.IO
│   ├── models/          # MongoDB Schemas (User, Document, Revision)
│   ├── routes/          # REST APIs (/api/auth, /api/documents)
│   └── socket/          # OT Engine & Real-time Handlers
└── package.json         # Root scripts & build orchestration
```

---

## 📜 License

This project is open source and available under the **ISC License**.
