# Real-Time Collaborative Document Editor

<div align="center">

A modern, high-concurrency, full-stack collaborative rich-text editor powered by **Operational Transformation (OT)**, **Socket.IO**, and the **MERN** stack.

<br />

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Visit%20App-2563eb?style=for-the-badge&logo=render&logoColor=white)]([https://real-time-collaborative-document-editor.onrender.com](https://real-time-collaborative-document-editor-sxt4.onrender.com))
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github)](https://github.com/darshan8970/Real_time_collaborative_document_editor)

<br />

![React 18](https://img.shields.io/badge/React%2018-Vite-61dafb?style=flat-square&logo=react)
![Socket.io](https://img.shields.io/badge/Socket.io-v4.7-010101?style=flat-square&logo=socketdotio)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=nodedotjs)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS%20v4-38bdf8?style=flat-square&logo=tailwindcss)
![License](https://img.shields.io/badge/License-ISC-blue?style=flat-square)

</div>

---

## 🌐 Live Application

> 🚀 **Live URL**: **[https://real-time-collaborative-document-editor.onrender.com](https://real-time-collaborative-document-editor.onrender.com)**  
> *(Open in two browser windows or share the link with peers to test real-time collaboration)*

---

## ✨ Features

- **⚡ Real-Time Collaboration**: Sub-millisecond bi-directional sync powered by WebSockets (`Socket.IO`).
- **🧠 Conflict-Free OT Engine**: Server-side Operational Transformation resolves concurrent edits and ensures document convergence.
- **✨ AI Writing Assistant (Roadmap Feature)**:
  - **Inline Predictive Autocomplete**: Ghost text suggestions as you type with one-press <kbd>Tab</kbd> acceptance.
  - **Contextual Grammar & Spell Checker**: In-depth scanning with one-click replacements and diff previews.
  - **Tone & Rewrite Tools**: Polish, condense, summarize, or instruct AI via custom prompts.
  - **Synchronized via OT**: AI insertions and grammar fixes seamlessly propagate across all collaborators in real-time.
  - **Multi-Provider Support**: Built-in intelligent engine (zero setup/offline), Google Gemini, OpenAI, or Groq.
- **👥 Multi-User Presence & Cursors**: Live visual caret markers, text selections, and user labels in real-time (`quill-cursors`).
- **🔒 Secure Authentication**: Stateless JWT auth with bcrypt-hashed credentials and protected routes.
- **🕒 Version History & Snapshot Auditing**: Auto-save mechanism with an interactive revision timeline viewer.
- **📝 Rich-Text Editing**: Comprehensive Quill toolbar (headers, formatting, lists, code blocks, quotes, alignments, and links).
- **📁 Document Workspace**: Create, rename, search, share, and delete collaborative documents.
- **📤 Export Formats**: Instant download as Plain Text (`.txt`) or structured **HTML**.

---

## 🛠️ Tech Stack

| Area | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Quill.js, `quill-cursors`, Tailwind CSS, Lucide Icons, Axios |
| **Backend** | Node.js, Express.js, Socket.IO v4, Operational Transformation (OT) Engine |
| **Database** | MongoDB Atlas / Mongoose (with in-memory storage fallback) |
| **Authentication** | JSON Web Tokens (JWT), Bcrypt.js |

---

## 🚀 Quick Start (Local Setup)

### 1. Clone & Install
```bash
git clone https://github.com/darshan8970/Real_time_collaborative_document_editor.git
cd Real_time_collaborative_document_editor
npm run install-all
```

### 2. Start Development Servers
```bash
npm run dev
```

- **Frontend App**: [http://localhost:5173](http://localhost:5173)
- **Backend API & WebSockets**: [http://localhost:5000](http://localhost:5000)

*(Zero setup needed — falls back to local memory storage automatically if no database URI is provided).*

---

## ☁️ Deployment

### Single-Service (Render - Recommended)
1. Create a **Web Service** on [Render](https://dashboard.render.com/) linked to your repo.
2. Settings:
   - **Build Command**: `npm run build`
   - **Start Command**: `npm start`
3. Add Environment Variables:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = `mongodb+srv://<username>:<password>@cluster.mongodb.net/collab-editor?retryWrites=true&w=majority`
   - `JWT_SECRET` = `<your-secure-secret>`
   - `CLIENT_URL` = `*`

### Decoupled (Vercel Frontend + Render Backend)
- **Backend (Render)**: Root directory `server`, Build: `npm install`, Start: `npm start`.
- **Frontend (Vercel)**: Root directory `client`, Preset: `Vite`, Env: `VITE_SERVER_URL=https://your-backend.onrender.com`.

---

## 📁 Project Structure

```text
Real_time_collaborative_document_editor/
├── client/              # React (Vite) Frontend + Quill Editor
│   ├── src/
│   │   ├── components/  # Navbar, RevisionHistoryModal
│   │   ├── context/     # Auth Context & Axios API setup
│   │   └── pages/       # Login, Register, Dashboard, EditorPage
├── server/              # Express Backend & Real-Time Engine
│   ├── models/          # MongoDB Schemas (User, Document, Revision)
│   ├── routes/          # REST APIs (/api/auth, /api/documents)
│   └── socket/          # OT Transformation Engine & Socket Handlers
└── package.json         # Root scripts & build orchestration
```

---

## 📜 License

This project is licensed under the **ISC License**.
