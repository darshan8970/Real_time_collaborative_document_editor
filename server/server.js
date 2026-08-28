const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

const authRoutes = require('./routes/authRoutes');
const docRoutes = require('./routes/docRoutes');
const setupSocketIO = require('./socket/socketHandler');

dotenv.config();
mongoose.set('bufferCommands', false);

const app = express();
const server = http.createServer(app);

// CORS configuration
const allowedOrigins = process.env.CLIENT_URL || process.env.CORS_ORIGIN || '*';
const corsOptions = {
  origin: allowedOrigins === '*' ? '*' : allowedOrigins.split(',').map((o) => o.trim()),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));

// REST API routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', docRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'memory-fallback',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date(),
  });
});

// Serve Client Static Build Assets in Production
const possibleDistPaths = [
  path.join(__dirname, '../client/dist'),
  path.join(process.cwd(), 'client/dist'),
  path.join(__dirname, 'client/dist'),
  path.join(process.cwd(), '../client/dist'),
];

let clientDistPath = possibleDistPaths.find((p) => fs.existsSync(path.join(p, 'index.html')));

if (clientDistPath) {
  console.log(`Serving static client assets from: ${clientDistPath}`);
  app.use(express.static(clientDistPath));

  // SPA fallback: Return index.html for all frontend routes not matching /api
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  console.log('No client/dist directory found. Operating in API/WebSocket backend-only mode.');
  app.get('/', (req, res) => {
    res.send(`
      <div style="font-family: system-ui, sans-serif; text-align: center; padding: 40px; line-height: 1.6;">
        <h1 style="color: #2563eb;">🚀 Collaborative Editor Server is Running!</h1>
        <p>WebSocket & REST API are operational.</p>
        <p><a href="/api/health" style="color: #059669; font-weight: bold;">Check /api/health Status</a></p>
        <hr style="max-width: 400px; margin: 20px auto; border: 0; border-top: 1px solid #e5e7eb;" />
        <p style="font-size: 14px; color: #6b7280;">
          If you are deploying frontend on <b>Vercel</b>, use this URL as your <code>VITE_SERVER_URL</code>.<br/>
          If you want fullstack on <b>Render</b>, ensure your Build Command is <code>npm run build</code> with empty Root Directory.
        </p>
      </div>
    `);
  });
}

// Socket.IO Server setup
const io = new Server(server, {
  cors: {
    origin: allowedOrigins === '*' ? '*' : allowedOrigins.split(',').map((o) => o.trim()),
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

setupSocketIO(io);

// Database Connection with in-memory fallback
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

async function startServer() {
  const dbUrl = MONGODB_URI;

  if (dbUrl) {
    try {
      console.log('Connecting to MongoDB database...');
      await mongoose.connect(dbUrl, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        serverSelectionTimeoutMS: 5000,
      });
      console.log('✅ Connected to MongoDB database successfully.');
    } catch (error) {
      console.warn('⚠️ MongoDB URI connection failed:', error.message);
      console.warn('⚠️ Operating in local memory fallback storage mode.');
    }
  } else {
    console.log('ℹ️ No MONGODB_URI specified. Operating in local memory fallback storage mode.');
  }

  server.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(` Real-Time Collaborative Document Server running on port ${PORT}`);
    console.log(` Mode: ${process.env.NODE_ENV || 'development'}`);
    console.log(` WebSocket & REST API ready at http://localhost:${PORT}`);
    console.log(`====================================================`);
  });
}

startServer();

