const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let isMongo = false;
const JSON_DB_PATH = path.join(__dirname, 'db.json');

// Mongoose Schemas
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  avatar: { type: String },
  createdAt: { type: Date, default: Date.now }
});

const postSchema = new mongoose.Schema({
  title: { type: String, required: true },
  content: { type: String, required: true },
  summary: { type: String },
  coverImage: { type: String },
  tags: [{ type: String }],
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  views: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const commentSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
  content: { type: String, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now }
});

let MongoUser, MongoPost, MongoComment;

try {
  MongoUser = mongoose.model('User', userSchema);
  MongoPost = mongoose.model('Post', postSchema);
  MongoComment = mongoose.model('Comment', commentSchema);
} catch (e) {
  MongoUser = mongoose.models.User;
  MongoPost = mongoose.models.Post;
  MongoComment = mongoose.models.Comment;
}

// JSON Database Fallback Implementation
class JsonModel {
  constructor(collectionName) {
    this.collectionName = collectionName;
  }

  read() {
    if (!fs.existsSync(JSON_DB_PATH)) {
      fs.writeFileSync(JSON_DB_PATH, JSON.stringify({ users: [], posts: [], comments: [] }, null, 2));
    }
    try {
      const data = fs.readFileSync(JSON_DB_PATH, 'utf8');
      return JSON.parse(data);
    } catch (err) {
      return { users: [], posts: [], comments: [] };
    }
  }

  write(data) {
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(data, null, 2));
  }

  getCollection() {
    const data = this.read();
    return data[this.collectionName] || [];
  }

  saveCollection(items) {
    const data = this.read();
    data[this.collectionName] = items;
    this.write(data);
  }

  generateId() {
    return crypto.randomBytes(12).toString('hex');
  }

  async find(query = {}) {
    let items = this.getCollection();
    
    // Simple query filtering
    items = items.filter(item => {
      for (const key in query) {
        if (query[key] !== undefined && item[key] !== query[key]) {
          // If query key is an object (like $or, etc), this is a simplified simulation
          if (typeof query[key] === 'object' && query[key] !== null) {
            // we ignore for simple fallback or implement basic matches if needed
            continue;
          }
          return false;
        }
      }
      return true;
    });

    // Populate simulation if needed in business logic
    return {
      populate: (fields) => {
        const fullData = this.read();
        return items.map(item => this._populateItem(item, fields, fullData));
      },
      sort: (sortOption) => {
        // Simple sort simulation (e.g. { createdAt: -1 })
        const sorted = [...items];
        const field = Object.keys(sortOption)[0];
        const order = sortOption[field];
        sorted.sort((a, b) => {
          if (a[field] < b[field]) return order === -1 ? 1 : -1;
          if (a[field] > b[field]) return order === -1 ? -1 : 1;
          return 0;
        });
        return {
          populate: (fields) => {
            const fullData = this.read();
            return sorted.map(item => this._populateItem(item, fields, fullData));
          }
        };
      }
    };
  }

  async findOne(query) {
    const items = this.getCollection();
    const item = items.find(item => {
      for (const key in query) {
        if (item[key] !== query[key]) return false;
      }
      return true;
    });
    if (!item) return null;
    
    return {
      ...item,
      populate: (fields) => {
        const fullData = this.read();
        return this._populateItem(item, fields, fullData);
      }
    };
  }

  async findById(id) {
    const items = this.getCollection();
    const item = items.find(item => item._id === id || item.id === id);
    if (!item) return null;

    const self = this;
    return {
      ...item,
      save: async function() {
        const data = self.getCollection();
        const index = data.findIndex(d => d._id === item._id);
        if (index !== -1) {
          data[index] = { ...data[index], ...this };
          self.saveCollection(data);
        }
        return this;
      },
      populate: (fields) => {
        const fullData = this.read();
        return this._populateItem(item, fields, fullData);
      }
    };
  }

  async create(doc) {
    const items = this.getCollection();
    const newDoc = {
      _id: this.generateId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...doc
    };
    items.push(newDoc);
    this.saveCollection(items);
    return newDoc;
  }

  async findByIdAndUpdate(id, update, options = {}) {
    const items = this.getCollection();
    const index = items.findIndex(item => item._id === id);
    if (index === -1) return null;

    const updated = {
      ...items[index],
      ...update,
      updatedAt: new Date().toISOString()
    };
    items[index] = updated;
    this.saveCollection(items);
    return updated;
  }

  async findByIdAndDelete(id) {
    const items = this.getCollection();
    const index = items.findIndex(item => item._id === id);
    if (index === -1) return null;
    const deleted = items.splice(index, 1)[0];
    this.saveCollection(items);
    return deleted;
  }

  async deleteMany(query) {
    let items = this.getCollection();
    const beforeLength = items.length;
    items = items.filter(item => {
      for (const key in query) {
        if (item[key] === query[key]) return false;
      }
      return true;
    });
    this.saveCollection(items);
    return { deletedCount: beforeLength - items.length };
  }

  _populateItem(item, fields, fullData) {
    const populated = { ...item };
    const fieldArr = typeof fields === 'string' ? fields.split(' ') : [];
    
    fieldArr.forEach(field => {
      // Clean field name (remove '-' if select projection is combined, which we ignore for simplicity)
      const cleanField = field.replace('-', '');
      
      if (cleanField === 'author' && populated.author) {
        const user = fullData.users.find(u => u._id === populated.author);
        if (user) {
          const { password, ...safeUser } = user;
          populated.author = safeUser;
        }
      }
      if (cleanField === 'post' && populated.post) {
        const post = fullData.posts.find(p => p._id === populated.post);
        if (post) {
          populated.post = post;
        }
      }
    });
    return populated;
  }
}

const JsonUser = new JsonModel('users');
const JsonPost = new JsonModel('posts');
const JsonComment = new JsonModel('comments');

// Database Connection Manager
const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aurora_blog';
  
  console.log('Attempting to connect to MongoDB...');
  try {
    // Set a short timeout for quick failover if MongoDB isn't running
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 2500,
      connectTimeoutMS: 2500
    });
    isMongo = true;
    console.log('✅ MongoDB Connected successfully!');
  } catch (error) {
    isMongo = false;
    console.warn('⚠️ MongoDB connection failed or timed out. Falling back to local JSON database.');
    console.log(`📁 Local JSON database loaded at: ${JSON_DB_PATH}`);
  }
};

module.exports = {
  connectDB,
  isMongoMode: () => isMongo,
  get User() { return isMongo ? MongoUser : JsonUser; },
  get Post() { return isMongo ? MongoPost : JsonPost; },
  get Comment() { return isMongo ? MongoComment : JsonComment; }
};
