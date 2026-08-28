const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'realtime_collaborative_secret_key_2026';

const authMiddleware = (req, res, next) => {
  const tokenHeader = req.header('Authorization');

  if (!tokenHeader) {
    return res.status(401).json({ message: 'No authorization token provided' });
  }

  try {
    const token = tokenHeader.startsWith('Bearer ')
      ? tokenHeader.substring(7)
      : tokenHeader;

    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

module.exports = { authMiddleware, JWT_SECRET };
