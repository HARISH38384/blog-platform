const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const auth = require('../middleware/auth');

// @route   POST api/auth/register
// @desc    Register a user
// @access  Public
router.post('/register', async (req, res) => {
  const { username, email, password } = req.body;

  // Simple validation
  if (!username || !email || !password) {
    return res.status(400).json({ message: 'Please enter all fields' });
  }

  try {
    // Check for existing user by username
    const existingUsername = await db.User.findOne({ username });
    if (existingUsername) {
      return res.status(400).json({ message: 'Username is already taken' });
    }

    // Check for existing user by email
    const existingEmail = await db.User.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({ message: 'Email is already registered' });
    }

    // Generate avatar URL using a public initials avatar generator
    const avatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(username)}`;

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user
    const newUser = await db.User.create({
      username,
      email,
      password: hashedPassword,
      avatar
    });

    // Sign Token
    const payload = { id: newUser._id || newUser.id };
    jwt.sign(
      payload,
      process.env.JWT_SECRET || 'aurora_blog_secret_jwt_key_9988',
      { expiresIn: '7d' },
      (err, token) => {
        if (err) throw err;
        
        // Remove password from returned user info
        const userResponse = {
          _id: newUser._id || newUser.id,
          username: newUser.username,
          email: newUser.email,
          avatar: newUser.avatar,
          createdAt: newUser.createdAt
        };

        res.json({
          token,
          user: userResponse
        });
      }
    );
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ message: 'Server error during registration' });
  }
});

// @route   POST api/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  // Simple validation
  if (!email || !password) {
    return res.status(400).json({ message: 'Please enter all fields' });
  }

  try {
    // Check for user
    const user = await db.User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Validate password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Sign Token
    const payload = { id: user._id || user.id };
    jwt.sign(
      payload,
      process.env.JWT_SECRET || 'aurora_blog_secret_jwt_key_9988',
      { expiresIn: '7d' },
      (err, token) => {
        if (err) throw err;
        
        const userResponse = {
          _id: user._id || user.id,
          username: user.username,
          email: user.email,
          avatar: user.avatar,
          createdAt: user.createdAt
        };

        res.json({
          token,
          user: userResponse
        });
      }
    );
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error during login' });
  }
});

// @route   GET api/auth/me
// @desc    Get current user details
// @access  Private
router.get('/me', auth, async (req, res) => {
  res.json(req.user);
});

module.exports = router;
