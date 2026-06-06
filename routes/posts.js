const express = require('express');
const router = express.Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Helper to check authorship
const isAuthor = (post, user) => {
  const authorId = post.author._id || post.author;
  const userId = user._id || user.id;
  return authorId.toString() === userId.toString();
};

// @route   GET api/posts
// @desc    Get all blog posts with optional search/tag filter
// @access  Public
router.get('/', async (req, res) => {
  try {
    const { search, tag } = req.query;
    let query = {};

    let posts;
    if (db.isMongoMode()) {
      if (search) {
        query.$or = [
          { title: { $regex: search, $options: 'i' } },
          { content: { $regex: search, $options: 'i' } }
        ];
      }
      if (tag) {
        query.tags = tag;
      }
      posts = await db.Post.find(query).populate('author', 'username email avatar').sort({ createdAt: -1 });
    } else {
      // Local JSON DB Mode
      const result = await db.Post.find();
      let rawPosts = result.populate('author');
      
      // Manual filter for JSON mode
      if (search) {
        const searchLower = search.toLowerCase();
        rawPosts = rawPosts.filter(p => 
          p.title.toLowerCase().includes(searchLower) || 
          p.content.toLowerCase().includes(searchLower)
        );
      }
      if (tag) {
        rawPosts = rawPosts.filter(p => p.tags && p.tags.includes(tag));
      }
      
      // Sort desc
      rawPosts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      posts = rawPosts;
    }

    res.json(posts);
  } catch (err) {
    console.error('Fetch posts error:', err);
    res.status(500).json({ message: 'Server error fetching posts' });
  }
});

// @route   GET api/posts/my-posts
// @desc    Get current user's posts
// @access  Private
router.get('/my-posts', auth, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    let posts;

    if (db.isMongoMode()) {
      posts = await db.Post.find({ author: userId }).populate('author', 'username email avatar').sort({ createdAt: -1 });
    } else {
      const result = await db.Post.find({ author: userId.toString() });
      const populated = result.populate('author');
      populated.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      posts = populated;
    }

    res.json(posts);
  } catch (err) {
    console.error('Fetch user posts error:', err);
    res.status(500).json({ message: 'Server error fetching user posts' });
  }
});

// @route   GET api/posts/:id
// @desc    Get a single post details & increment views
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const post = await db.Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Increment view count
    post.views = (post.views || 0) + 1;
    await post.save();

    // Populate author details
    let populatedPost;
    if (db.isMongoMode()) {
      populatedPost = await db.Post.findById(req.params.id).populate('author', 'username email avatar');
    } else {
      populatedPost = post.populate('author');
    }

    res.json(populatedPost);
  } catch (err) {
    console.error('Fetch single post error:', err);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ message: 'Post not found' });
    }
    res.status(500).json({ message: 'Server error fetching post' });
  }
});

// @route   POST api/posts
// @desc    Create a blog post
// @access  Private
router.post('/', auth, async (req, res) => {
  const { title, content, coverImage, tags } = req.body;

  if (!title || !content) {
    return res.status(400).json({ message: 'Title and content are required' });
  }

  // Create a clean summary from the content (first 150 chars followed by ...)
  const summary = content.replace(/<[^>]*>/g, '').substring(0, 150) + (content.length > 150 ? '...' : '');

  // Parse tags (split by comma, trim whitespace, filter out empty)
  const processedTags = tags 
    ? tags.split(',').map(tag => tag.trim().toLowerCase()).filter(tag => tag.length > 0)
    : [];

  const defaultImages = [
    'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800&auto=format&fit=crop&q=60',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&auto=format&fit=crop&q=60',
    'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=800&auto=format&fit=crop&q=60',
    'https://images.unsplash.com/photo-1488590528505-98d2b5aba04b?w=800&auto=format&fit=crop&q=60'
  ];

  // Set default cover image if not provided
  const finalCoverImage = coverImage && coverImage.trim().startsWith('http')
    ? coverImage
    : defaultImages[Math.floor(Math.random() * defaultImages.length)];

  try {
    const authorId = req.user._id || req.user.id;
    const newPost = await db.Post.create({
      title,
      content,
      summary,
      coverImage: finalCoverImage,
      tags: processedTags,
      author: authorId,
      views: 0
    });

    res.status(201).json(newPost);
  } catch (err) {
    console.error('Create post error:', err);
    res.status(500).json({ message: 'Server error creating post' });
  }
});

// @route   PUT api/posts/:id
// @desc    Update a blog post
// @access  Private
router.put('/:id', auth, async (req, res) => {
  const { title, content, coverImage, tags } = req.body;

  try {
    let post = await db.Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check ownership
    if (!isAuthor(post, req.user)) {
      return res.status(403).json({ message: 'Unauthorized: You did not write this post' });
    }

    const processedTags = tags
      ? (Array.isArray(tags) ? tags : tags.split(',').map(tag => tag.trim().toLowerCase()).filter(tag => tag.length > 0))
      : post.tags;

    const summary = content 
      ? content.replace(/<[^>]*>/g, '').substring(0, 150) + (content.length > 150 ? '...' : '')
      : post.summary;

    const updateData = {
      title: title || post.title,
      content: content || post.content,
      summary,
      coverImage: coverImage || post.coverImage,
      tags: processedTags,
      updatedAt: Date.now()
    };

    const updatedPost = await db.Post.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true }
    );

    res.json(updatedPost);
  } catch (err) {
    console.error('Update post error:', err);
    res.status(500).json({ message: 'Server error updating post' });
  }
});

// @route   DELETE api/posts/:id
// @desc    Delete a blog post
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const post = await db.Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check ownership
    if (!isAuthor(post, req.user)) {
      return res.status(403).json({ message: 'Unauthorized: You did not write this post' });
    }

    // Delete post
    await db.Post.findByIdAndDelete(req.params.id);

    // Delete associated comments
    const postId = req.params.id;
    if (db.isMongoMode()) {
      await db.Comment.deleteMany({ post: postId });
    } else {
      await db.Comment.deleteMany({ post: postId.toString() });
    }

    res.json({ message: 'Post and associated comments successfully deleted' });
  } catch (err) {
    console.error('Delete post error:', err);
    res.status(500).json({ message: 'Server error deleting post' });
  }
});

module.exports = router;
