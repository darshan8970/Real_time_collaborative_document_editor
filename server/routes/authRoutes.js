const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { authMiddleware, JWT_SECRET } = require('../middleware/auth');
const fileStore = require('../services/fileStore');

const router = express.Router();

const getRandomColor = () => {
  const colors = [
    '#F87171', '#FBBF24', '#34D399', '#60A5FA', 
    '#A78BFA', '#F472B6', '#38BDF8', '#4ADE80'
  ];
  return colors[Math.floor(Math.random() * colors.length)];
};

// Register new user
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Please provide all required fields' });
  }

  const normalizedEmail = email.toLowerCase().trim();

  try {
    if (mongoose.connection.readyState === 1) {
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const user = new User({
        name,
        email: normalizedEmail,
        password: hashedPassword,
        avatarColor: getRandomColor(),
      });
      await user.save();

      const token = jwt.sign(
        { id: user._id, name: user.name, email: user.email, avatarColor: user.avatarColor },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.status(201).json({
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          avatarColor: user.avatarColor,
        },
      });
    }
  } catch (error) {
    console.warn('MongoDB register warning (using memory fallback):', error.message);
  }

  // Persistent file-store fallback
  if (fileStore.getUserByEmail(normalizedEmail)) {
    return res.status(400).json({ message: 'User with this email already exists' });
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const user = {
    _id: 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    name,
    email: normalizedEmail,
    password: hashedPassword,
    avatarColor: getRandomColor(),
  };
  fileStore.setUser(normalizedEmail, user);
  fileStore.saveNow();

  const token = jwt.sign(
    { id: user._id, name: user.name, email: user.email, avatarColor: user.avatarColor },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  return res.status(201).json({
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      avatarColor: user.avatarColor,
    },
  });
});

// Login user
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Please provide email and password' });
  }

  const normalizedEmail = email.toLowerCase().trim();

  let user = null;

  try {
    if (mongoose.connection.readyState === 1) {
      user = await User.findOne({ email: normalizedEmail });
    }
  } catch (error) {
    console.warn('MongoDB login warning (using memory fallback):', error.message);
  }

  if (!user) {
    user = fileStore.getUserByEmail(normalizedEmail);
  }

  if (!user) {
    return res.status(400).json({ message: 'Invalid credentials' });
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return res.status(400).json({ message: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { id: user._id || user.id, name: user.name, email: user.email, avatarColor: user.avatarColor },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  return res.json({
    token,
    user: {
      id: user._id || user.id,
      name: user.name,
      email: user.email,
      avatarColor: user.avatarColor,
    },
  });
});

// Get current authenticated user
router.get('/me', authMiddleware, async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const user = await User.findById(req.user.id).select('-password');
      if (user) return res.json(user);
    }
  } catch (error) {
    console.warn('MongoDB me query warning:', error.message);
  }

  return res.json({
    _id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    avatarColor: req.user.avatarColor,
  });
});

module.exports = router;
