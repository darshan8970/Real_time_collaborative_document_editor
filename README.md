# Real-Time Collaborative Document Editor

<div align="center">

![MERN Stack](https://img.shields.io/badge/Stack-MERN-green.svg)
![React](https://img.shields.io/badge/Frontend-React%2018%20(Vite)-blue.svg)
![Socket.IO](https://img.shields.io/badge/RealTime-Socket.IO%20v4-black.svg)
![Operational Transformation](https://img.shields.io/badge/Concurrency-OT%20Engine-orange.svg)
![MongoDB](https://img.shields.io/badge/Database-MongoDB%20%2F%20Atlas-brightgreen.svg)
![License](https://img.shields.io/badge/License-ISC-purple.svg)

**Ghousia College of Engineering, Ramanagaram**  
**Department of Computer Science & Engineering**  
*Project Phase-I | BCG685 | Academic Year 2025–26*

</div>

---

## 📌 Overview

The **Real-Time Collaborative Document Editor** is a modern, high-concurrency, full-stack collaborative editing platform built on the **MERN** stack (MongoDB, Express.js, React.js, Node.js), **Socket.IO**, and **Quill.js**.

It enables multiple distributed users to simultaneously edit rich-text documents with **zero data conflicts**, powered by a custom **Operational Transformation (OT) Engine**, live multi-user cursor flags, and automatic snapshot persistence.

---

## ✨ Key Features

- **⚡ Multi-User Real-Time Synchronization**: Bi-directional WebSocket communication via Socket.IO for sub-millisecond document synchronization.
- **🧠 Server-Side Operational Transformation (OT)**: Resolves concurrent edit conflicts and guarantees eventual document consistency across all active clients.
- **👥 Multi-User Presence & Live Colored Cursors**: Visualizes collaborator carets and text selections with distinct user name tags and avatar colors (`quill-cursors`).
- **🔒 JWT Authentication**: Secure, stateless user registration and login with bcrypt password hashing and token-based API authentication.
- **🕒 Revision Timeline & Snapshot Auditing**: Auto-saves document snapshots and provides an interactive modal to inspect previous document versions.
- **📝 Rich-Text Formatting Engine**: Full-featured Quill toolbar with headers, bold, italics, underline, strike, text colors, lists, code blocks, blockquotes, and link insertion.
- **📁 Document Dashboard & Management**: Searchable workspace to create, view, rename, share, and delete collaborative documents.
- **📤 Instant Export**: Export documents on demand as formatted **HTML** or **Plain Text (.txt)**.
- **🛡️ In-Memory Fallback & Atlas Support**: Seamless zero-configuration startup with local memory fallback, with full production support for MongoDB Atlas.

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                CLIENT LAYER                                 │
│    React.js (Vite) + Quill.js Rich Editor + quill-cursors + Tailwind CSS     │
└───────────────────────┬─────────────────────────────▲───────────────────────┘
                        │ REST API (JSON / JWT)       │ WebSocket (Deltas / Cursors)
                        ▼                             │
┌─────────────────────────────────────────────────────┴───────────────────────┐
│                                SERVER LAYER                                 │
│        Node.js + Express.js + Socket.IO + Operational Transformation        │
└───────────────────────┬─────────────────────────────────────────────────────┘
                        │ Mongoose ODM
                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                               DATABASE LAYER                                │
│          MongoDB Atlas / Local MongoDB (Users, Documents, Revisions)        │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## ⚙️ Operational Transformation (OT) Engine

The system leverages **Quill Delta format** to represent text edits as compact operation sequences:
- `insert`: Adds text or embed elements at cursor position.
- `delete`: Deletes a specified length of characters.
- `retain`: Preserves a range of characters with optional formatting attributes.

### Transformation Rule
When client $A$ submits delta $\Delta_A$ at document version $V$, while server is already at version $V' > V$:

$$\Delta'_A = \text{transform}(\Delta_{server}, \Delta_A, \text{priority})$$

The transformed delta $\Delta'_A$ is composed into the master server document state and broadcast to all other collaborators in the document room, ensuring document state convergence with zero divergence.

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | React 18 (Vite) | High-performance component rendering & hot reload |
| **Editor Core** | Quill.js v1.3.7 | Rich-text document DOM manipulation & Delta engine |
| **Collaborator Cursors**| quill-cursors | Multi-user colored caret positioning & selection |
| **Styling** | Tailwind CSS v4 | Responsive, modern UI design system |
| **Icons** | Lucide React | Clean, scalable vector interface icons |
| **Backend Runtime** | Node.js (v18+) | Non-blocking asynchronous event loop |
| **Web Server** | Express.js v4 | RESTful routing, authentication & static asset serving |
| **Real-Time Transport**| Socket.IO v4 | Low-latency WebSockets with polling fallback |
| **Database** | MongoDB / Mongoose | Document storage, user accounts & revision history |
| **Authentication** | JWT & Bcrypt.js | Stateless JSON Web Tokens & salted password hashing |

---

## 📂 Project Directory Structure

```text
Real_time_collaborative_document_editor/
├── .env.example                     # Environment variables template (Root)
├── .gitignore                       # Git ignore rules for node_modules, build, env
├── package.json                     # Root scripts for build, server, client, dev
├── README.md                        # Project documentation
│
├── server/                          # Backend Application
│   ├── .env.example                 # Server environment template
│   ├── package.json                 # Server dependencies & scripts
│   ├── server.js                    # Express app, Socket.IO & DB initialization
│   ├── middleware/
│   │   └── auth.js                  # JWT authorization middleware
│   ├── models/
│   │   ├── Document.js              # Document schema & delta storage
│   │   ├── Revision.js              # Revision snapshot schema
│   │   └── User.js                  # User profile & credentials schema
│   ├── routes/
│   │   ├── authRoutes.js            # /api/auth (register, login, me)
│   │   └── docRoutes.js             # /api/documents (CRUD & revisions)
│   └── socket/
│       ├── otEngine.js              # Operational Transformation engine
│       └── socketHandler.js         # Socket.IO room events & cursor broadcasting
│
└── client/                          # Frontend Application (React + Vite)
    ├── .env.example                 # Client environment template
    ├── index.html                   # HTML entry point & Google Fonts
    ├── package.json                 # Client dependencies (React, Quill, Tailwind)
    ├── vite.config.js               # Vite build configuration & development proxy
    └── src/
        ├── App.jsx                  # Root router & protected route guards
        ├── main.jsx                 # React DOM mount point
        ├── index.css                # Global Tailwind CSS styles
        ├── context/
        │   └── AuthContext.jsx      # Authentication provider & Axios base config
        ├── components/
        │   ├── Navbar.jsx           # App navigation bar & user profile badge
        │   └── RevisionHistoryModal.jsx # Version history timeline viewer
        └── pages/
            ├── Dashboard.jsx        # Document management dashboard
            ├── EditorPage.jsx       # Collaborative editor with live presence
            ├── Login.jsx            # User login page
            └── Register.jsx         # User registration page
```

---

## 🔌 API & WebSocket Protocol Reference

### REST API Endpoints

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `POST` | `/api/auth/register` | Register a new user account | No |
| `POST` | `/api/auth/login` | Authenticate user & receive JWT token | No |
| `GET` | `/api/auth/me` | Fetch authenticated user profile | **Yes** |
| `GET` | `/api/documents` | List user's documents | **Yes** |
| `POST` | `/api/documents` | Create a new collaborative document | **Yes** |
| `GET` | `/api/documents/:id` | Fetch document content & metadata | **Yes** |
| `PUT` | `/api/documents/:id` | Update document title or visibility | **Yes** |
| `DELETE`| `/api/documents/:id` | Delete document & revision logs | **Yes** |
| `GET` | `/api/documents/:id/revisions` | Fetch revision history snapshots | **Yes** |
| `GET` | `/api/health` | Server & database diagnostic health check | No |

### WebSocket Event Protocol (Socket.IO)

| Event Name | Direction | Payload Description |
| :--- | :--- | :--- |
| `join-document` | Client $\rightarrow$ Server | Joins document room with user metadata |
| `load-document` | Server $\rightarrow$ Client | Transmits initial document Delta and version |
| `send-changes` | Client $\rightarrow$ Server | Sends local Delta operations to OT engine |
| `receive-changes`| Server $\rightarrow$ Client | Broadcasts transformed Delta & incremented version |
| `change-ack` | Server $\rightarrow$ Client | Acknowledges Delta application to origin client |
| `cursor-move` | Client $\rightarrow$ Server | Transmits live selection/caret index |
| `cursor-update` | Server $\rightarrow$ Client | Broadcasts collaborator cursor positions |
| `presence-update`| Server $\rightarrow$ Client | Updates active collaborator roster |
| `title-update` | Client $\rightarrow$ Server | Renames document live across all clients |

---

## 🚀 Quick Start & Local Development

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- [npm](https://www.npmjs.com/) (v9 or higher)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/darshan8970/Real_time_collaborative_document_editor.git
cd Real_time_collaborative_document_editor
npm run install-all
```

### 2. Configure Environment (Optional for Local Dev)
```bash
cp .env.example server/.env
```
*(If no `MONGODB_URI` is provided, the server operates automatically in high-speed local memory mode for immediate zero-config testing).*

### 3. Run Development Servers
```bash
npm run dev
```
- **Frontend App**: `http://localhost:5173`
- **Backend API & WebSockets**: `http://localhost:5000`

---

## 🌐 Production Cloud Deployment Guide

### Option 1: Unified Monolith Deployment on Render (Recommended)

1. Push your repository to **GitHub**.
2. Log in to [Render Dashboard](https://dashboard.render.com/) -> Click **New +** -> **Web Service**.
3. Connect your repository and configure:
   - **Environment**: `Node`
   - **Build Command**: `npm run build`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
4. Add **Environment Variables**:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = `mongodb+srv://<username>:<password>@cluster.mongodb.net/collab-editor?retryWrites=true&w=majority`
   - `JWT_SECRET` = `<your-secure-random-secret>`
   - `CLIENT_URL` = `*`
5. Click **Deploy Web Service**.

---

### Option 2: Decoupled Deployment (Vercel Frontend + Render Backend)

#### A. Backend on Render
- **Root Directory**: `server`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Environment Variables**: `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, `CLIENT_URL=https://your-app.vercel.app`

#### B. Frontend on Vercel
- **Framework Preset**: `Vite`
- **Root Directory**: `client`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**: `VITE_SERVER_URL=https://your-backend.onrender.com`

---

## 📜 License

This project is licensed under the **ISC License**.

---

<div align="center">
Developed as part of <b>Project Phase-I (BCG685)</b> • Ghousia College of Engineering, Ramanagaram
</div>
