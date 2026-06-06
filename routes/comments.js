const express = require('express');
const router = express.Router();
const db = require('../db');
const auth = require('../middleware/auth');

// @route   GET api/comments/post/:postId
// @desc    Get comments for a specific post
// @access  Public
router.get('/post/:postId', async (req, res) => {
  try {
    const postId = req.params.postId;
    let comments;

    if (db.isMongoMode()) {
      comments = await db.Comment.find({ post: postId }).populate('author', 'username email avatar').sort({ createdAt: 1 });
    } else {
      const result = await db.Comment.find({ post: postId.toString() });
      const populated = result.populate('author');
      populated.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      comments = populated;
    }

    res.json(comments);
  } catch (err) {
    console.error('Fetch comments error:', err);
    res.status(500).json({ message: 'Server error fetching comments' });
  }
});

// @route   POST api/comments/post/:postId
// @desc    Create a comment on a post
// @access  Private
router.post('/post/:postId', auth, async (req, res) => {
  const { content } = req.body;
  const postId = req.params.postId;

  if (!content || !content.trim()) {
    return res.status(400).json({ message: 'Comment content cannot be empty' });
  }

  try {
    // Verify post exists
    const post = await db.Post.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const authorId = req.user._id || req.user.id;
    const newComment = await db.Comment.create({
      content,
      post: postId,
      author: authorId
    });

    // Populate author details before returning
    let populatedComment;
    if (db.isMongoMode()) {
      populatedComment = await db.Comment.findById(newComment._id).populate('author', 'username email avatar');
    } else {
      populatedComment = newComment.populate('author');
    }

    res.status(201).json(populatedComment);
  } catch (err) {
    console.error('Create comment error:', err);
    res.status(500).json({ message: 'Server error adding comment' });
  }
});

// @route   DELETE api/comments/:id
// @desc    Delete a comment
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const comment = await db.Comment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    // Get post to check post author
    const post = await db.Post.findById(comment.post);

    const commentAuthorId = comment.author._id || comment.author;
    const postAuthorId = post ? (post.author._id || post.author) : null;
    const userId = req.user._id || req.user.id;

    const isCommentOwner = commentAuthorId.toString() === userId.toString();
    const isPostOwner = postAuthorId && postAuthorId.toString() === userId.toString();

    // Author of comment or author of post can delete comment
    if (!isCommentOwner && !isPostOwner) {
      return res.status(403).json({ message: 'Unauthorized comment deletion' });
    }

    await db.Comment.findByIdAndDelete(req.params.id);
    res.json({ message: 'Comment deleted successfully' });
  } catch (err) {
    console.error('Delete comment error:', err);
    res.status(500).json({ message: 'Server error deleting comment' });
  }
});

module.exports = router;
