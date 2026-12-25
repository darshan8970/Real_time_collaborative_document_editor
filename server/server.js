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
const aiRoutes = require('./routes/aiRoutes');
const setupSocketIO = require('./socket/socketHandler');

dotenv.config();
mongoose.set('bufferCommands', false);

const app = express();
const server = http.createServer(app);

const allowedOrigins = process.env.CLIENT_URL || process.env.CORS_ORIGIN || '*';
const corsOptions = {
  origin: allowedOrigins === '*' ? '*' : allowedOrigins.split(',').map((o) => o.trim()),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/documents', docRoutes);
app.use('/api/ai', aiRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'memory-fallback',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date(),
  });
});

const possibleDistPaths = [
  path.join(__dirname, '../client/dist'),
  path.join(process.cwd(), 'client/dist'),
  path.join(__dirname, 'client/dist'),
  path.join(process.cwd(), '../client/dist'),
];

const clientDistPath = possibleDistPaths.find((p) => fs.existsSync(path.join(p, 'index.html')));

if (clientDistPath) {
  console.log(`Serving static client assets from: ${clientDistPath}`);
  app.use(express.static(clientDistPath));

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
        <h1 style="color: #2563eb;">Collaborative Editor Server is Running!</h1>
        <p>WebSocket &amp; REST API are operational.</p>
        <p><a href="/api/health" style="color: #059669; font-weight: bold;">Check /api/health Status</a></p>
      </div>
    `);
  });
}

const io = new Server(server, {
  cors: {
    origin: allowedOrigins === '*' ? '*' : allowedOrigins.split(',').map((o) => o.trim()),
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

setupSocketIO(io);

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

async function startServer() {
  if (MONGODB_URI) {
    try {
      console.log('Connecting to MongoDB database...');
      await mongoose.connect(MONGODB_URI, {
        serverSelectionTimeoutMS: 5000,
      });
      console.log('Connected to MongoDB database successfully.');
    } catch (error) {
      console.warn('MongoDB URI connection failed:', error.message);
      console.warn('Operating in local memory fallback storage mode.');
    }
  } else {
    console.log('No MONGODB_URI specified. Operating in local memory fallback storage mode.');
  }

  server.listen(PORT, () => {
    console.log(`Real-Time Collaborative Document Server running on port ${PORT}`);
    console.log(`WebSocket & REST API ready at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exitCode = 1;
});