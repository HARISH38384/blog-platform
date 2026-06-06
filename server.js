require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { connectDB } = require('./db');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Serve static assets from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Mount API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/comments', require('./routes/comments'));

// Fallback for SPA routing: serve index.html for any other requests
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;

// Initialize db and start server
const startServer = async () => {
  // Connect to database (with automatic JSON database failover)
  await connectDB();
  
  app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 Server running in production/dev on port ${PORT}`);
    console.log(`🌐 Accessible locally at: http://localhost:${PORT}`);
    console.log(`=======================================================`);
  });
};

startServer().catch(err => {
  console.error('Fatal server startup error:', err);
});
