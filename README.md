# Real-Time Collaborative Document Editor

**Ghousia College of Engineering, Ramanagar**  
**Department of Computer Science & Engineering**  
**Project Phase-I | BCG685 | Academic Year 2025–26**

A modern, full-stack, browser-based **Real-Time Collaborative Document Editor** built on the MERN stack (MongoDB, Express.js, React.js, Node.js), Socket.IO, Quill.js rich text editor, Operational Transformation (OT) engine, and live presence tracking.

---

## Key Features

1. **Multi-User Real-Time Collaboration**: Concurrent document editing powered by bi-directional WebSocket communication (`Socket.IO`).
2. **Operational Transformation (OT) Engine**: Server-side Delta transformation resolving concurrent edit conflicts and guaranteeing document convergence.
3. **Live Presence & Colored Multi-User Cursors**: Visualizes collaborator carets and text selections with custom colored flags in real-time (`quill-cursors`).
4. **JWT Stateless Authentication**: User registration, login, and token-based route protection.
5. **Persistent Auto-Save & Revision Timeline**: Periodically saves document deltas to MongoDB and logs revision history for snapshot auditing.
6. **Rich-Text Formatting**: Full toolbar with Headings, Bold, Italic, Underline, Strikethrough, Text Colors, Lists, Blockquotes, Code Blocks, Alignments, and Links.
7. **Document Workspace Dashboard**: Document management, search filtering, shareable room links, and document deletion.
8. **Export Capabilities**: Export documents instantly to Plain Text (`.txt`) and HTML (`.html`).

---

## System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                              │
│  React.js (Vite) + Quill.js + quill-cursors + Socket.IO Client + Tailwind │
└───────────────────┬────────────────────────────────▲───────────────────┘
                    │ REST API (Auth/Docs)           │ WebSocket (Deltas/Cursors)
                    ▼                                │
┌────────────────────────────────────────────────────┴───────────────────┐
│                              SERVER LAYER                              │
│     Node.js + Express.js + Socket.IO + OT Transformation Engine        │
└───────────────────┬────────────────────────────────────────────────────┘
                    │ Mongoose ODM
                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                             DATABASE LAYER                             │
│       MongoDB / In-Memory MongoDB (Users, Documents, Revision Logs)    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Operational Transformation (OT) & Delta Synchronisation

The system uses Quill's **Delta** format to represent document changes as compact arrays of operations (`retain`, `insert`, `delete`).

When a client submits an edit with version $V_{client}$ while the server is at version $V_{server}$:
- If $V_{client} < V_{server}$, the OT engine transforms the incoming delta against missed server operations using Delta transformation rules:
$$\text{Delta}_{transformed} = \text{Delta}_{server}.\text{transform}(\text{Delta}_{client}, \text{priority})$$
- The transformed delta is composed into the master server document state, guaranteeing that all connected clients converge to identical document content without data loss.

---

## Tech Stack & Software Requirements

| Category | Technology | Version |
| :--- | :--- | :--- |
| **Runtime** | Node.js | v18+ / v24 |
| **Frontend** | React.js (Vite) | v18 |
| **Rich-Text Editor** | Quill.js + quill-cursors | v1.3.7 |
| **Real-Time Layer** | Socket.IO | v4.x |
| **Backend Framework** | Express.js | v4.x |
| **Database** | MongoDB / Mongoose | v7 |
| **Authentication** | JWT (jsonwebtoken) + bcryptjs | - |
| **Styling** | Tailwind CSS | v4 |

---

## Getting Started & Running Locally

### 1. Installation
Install root, server, and client dependencies with one command:
```bash
npm run install-all
```

### 2. Environment Setup (Optional)
Create a `.env` file in the `server/` directory if you wish to connect to a remote MongoDB instance:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/collaborative_editor
JWT_SECRET=your_secret_key_here
```
*Note: If no `MONGODB_URI` is supplied, the backend will automatically spin up an in-memory MongoDB server instance for instant local development out-of-the-box!*

### 3. Start Development Servers
Run both client and server concurrently:
```bash
npm run dev
```

- **Frontend App**: `http://localhost:5173`
- **Backend API & WebSockets**: `http://localhost:5000`

---

## Project Directory Structure

```
Real_time_collaborator/
├── package.json                   # Root package & scripts (concurrently)
├── README.md                      # Academic & technical documentation
├── server/                        # Backend Node.js / Express / Socket.IO
│   ├── server.js                  # Main server entry & MongoDB setup
│   ├── models/                    # Mongoose schemas (User, Document, Revision)
│   ├── middleware/                # JWT Auth middleware
│   ├── routes/                    # REST routes (/api/auth, /api/documents)
│   └── socket/                    # OT Engine & Socket.IO handlers
└── client/                        # Frontend React.js / Vite / Tailwind
    ├── index.html                 # HTML container & Google Fonts
    ├── vite.config.js             # Vite configuration & API proxy
    └── src/
        ├── App.jsx                # Routing & Auth protection
        ├── main.jsx               # React DOM root
        ├── context/AuthContext.jsx# Authentication state
```

---

## Cloud Deployment Guide

This project is configured for seamless deployment to modern cloud hosting platforms.

### Option 1: Unified Deployment on Render (Recommended)

1. Push your repository to **GitHub**.
2. Go to [Render Dashboard](https://dashboard.render.com/) and click **New +** -> **Web Service**.
3. Connect your GitHub repository.
4. Configure the settings:
   - **Environment**: `Node`
   - **Build Command**: `npm run build`
   - **Start Command**: `npm start`
5. In **Environment Variables**, add:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = `mongodb+srv://<username>:<password>@cluster.mongodb.net/collab-editor?retryWrites=true&w=majority`
   - `JWT_SECRET` = `<your-secure-random-secret>`
   - `CLIENT_URL` = `*`
6. Click **Deploy Web Service**. Render will automatically build the client, host the backend, and serve both on a single URL!

---

### Option 2: Decoupled Deployment (Vercel Frontend + Render Backend)

#### A. Backend (Render / Railway)
- **Root Directory**: `server` (or run from root with build command `npm install --prefix server` and start command `npm run server`)
- **Environment Variables**:
  - `MONGODB_URI` = `<your-mongodb-atlas-uri>`
  - `JWT_SECRET` = `<your-jwt-secret>`
  - `CLIENT_URL` = `https://your-frontend.vercel.app`

#### B. Frontend (Vercel)
- **Framework Preset**: `Vite`
- **Root Directory**: `client`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_SERVER_URL` = `https://your-backend.onrender.com`

---

### Option 3: Docker / VPS Deployment

You can run the production server directly with:
```bash
npm run build
npm start
```
The server will bind to `process.env.PORT` (default `5000`) and serve the full React application with real-time WebSockets and API routes.

