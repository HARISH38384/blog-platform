const jwt = require('jsonwebtoken');
const db = require('../db');

module.exports = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const token = authHeader.split(' ')[1];

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'aurora_blog_secret_jwt_key_9988');
    
    // Get user from database
    const user = await db.User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: 'Token is not valid or user does not exist' });
    }

    // Remove password from user object
    const userObj = db.isMongoMode() ? user.toObject() : user;
    if (userObj.password) delete userObj.password;

    req.user = userObj;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err.message);
    res.status(401).json({ message: 'Token is not valid' });
  }
};
