// ==========================================================================
// Aurora Blog - Frontend SPA Application Engine
// ==========================================================================

// --- State Management ---
let state = {
  currentUser: null,
  posts: [],
  currentPost: null,
  activeTag: 'all',
  searchQuery: '',
  sortBy: 'recent', // 'recent' or 'popular'
  editorSelectedImage: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800&auto=format&fit=crop&q=60'
};

// --- Toast Notifications ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let icon = 'fa-circle-info';
  if (type === 'success') icon = 'fa-circle-check';
  if (type === 'error') icon = 'fa-triangle-exclamation';
  
  toast.innerHTML = `
    <i class="fa-solid ${icon}"></i>
    <span>${message}</span>
  `;
  container.appendChild(toast);
  
  // Remove toast after animation finishes
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

// --- Date Formatter ---
function formatDate(dateString) {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

// --- Simple HTML sanitizer & Markdown Parser for Preview ---
function parseMarkdown(text) {
  if (!text) return '';
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Headings
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Blockquotes
  html = html.replace(/^\> (.*$)/gim, '<blockquote>$1</blockquote>');

  // Code Blocks
  html = html.replace(/```([\s\S]*?)```/gm, '<pre><code>$1</code></pre>');
  
  // Inline Code
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold & Italic
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  // Paragraphs (split by double newline)
  html = html.split(/\n\n+/).map(p => {
    if (p.trim().startsWith('<h') || p.trim().startsWith('<blockquote') || p.trim().startsWith('<pre')) {
      return p;
    }
    return `<p>${p.replace(/\n/g, '<br>')}</p>`;
  }).join('');

  return html;
}

// --- Dynamic Navigation & Auth Header Update ---
function updateNavbar() {
  const userMenu = document.getElementById('user-menu-section');
  const authLinks = document.querySelectorAll('.auth-only');

  if (state.currentUser) {
    // Show authorized links
    authLinks.forEach(link => link.classList.remove('hidden'));
    
    // Set Profile Header Dropdown
    userMenu.innerHTML = `
      <div class="user-profile-badge" id="profile-badge-btn">
        <img src="${state.currentUser.avatar}" alt="${state.currentUser.username}" class="user-avatar-small">
        <span class="user-name-span">${state.currentUser.username}</span>
        <i class="fa-solid fa-angle-down"></i>
      </div>
      <button class="btn btn-outline" id="nav-logout-btn" style="padding: 0.45rem 0.95rem; font-size: 0.85rem;">
        <i class="fa-solid fa-right-from-bracket"></i> Logout
      </button>
    `;
    
    // Wire logout event
    document.getElementById('nav-logout-btn').addEventListener('click', handleLogout);
    document.getElementById('profile-badge-btn').addEventListener('click', () => {
      window.location.hash = '#/dashboard';
    });
  } else {
    // Hide authorized links
    authLinks.forEach(link => link.classList.add('hidden'));
    
    userMenu.innerHTML = `
      <a href="#/auth" class="btn btn-outline" id="nav-login-btn"><i class="fa-solid fa-right-to-bracket"></i> Login</a>
    `;
  }
}

// --- Views Navigation Engine ---
function switchView(viewId) {
  document.querySelectorAll('.view-section').forEach(section => {
    section.classList.remove('active');
    section.classList.add('hidden');
  });

  const activeView = document.getElementById(viewId);
  if (activeView) {
    activeView.classList.remove('hidden');
    activeView.classList.add('active');
  }

  // Update navigation active states
  document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));
  if (viewId === 'home-view') document.getElementById('nav-home').classList.add('active');
  if (viewId === 'dashboard-view') document.getElementById('nav-dashboard').classList.add('active');
}

// ==================== VIEW 1: HOME FEED ====================

async function showHomeView() {
  switchView('home-view');
  document.getElementById('posts-loading').classList.remove('hidden');
  document.getElementById('posts-grid').classList.add('hidden');
  document.getElementById('posts-empty').classList.add('hidden');

  try {
    const posts = await api.posts.getAll(state.searchQuery, state.activeTag);
    state.posts = posts;
    
    renderPopularTags();
    renderPostGrid();
  } catch (err) {
    showToast('Failed to fetch articles. Server might be starting up.', 'error');
  } finally {
    document.getElementById('posts-loading').classList.add('hidden');
  }
}

function renderPopularTags() {
  const tagsCarousel = document.getElementById('tags-carousel-list');
  
  // Extract all unique tags across all posts
  const allTags = new Set();
  state.posts.forEach(post => {
    if (post.tags) {
      post.tags.forEach(tag => allTags.add(tag));
    }
  });

  // Keep first default 'All Stories'
  tagsCarousel.innerHTML = `
    <button class="tag-chip ${state.activeTag === 'all' ? 'active' : ''}" data-tag="all">All Stories</button>
  `;

  // Append other unique tags
  allTags.forEach(tag => {
    tagsCarousel.innerHTML += `
      <button class="tag-chip ${state.activeTag === tag ? 'active' : ''}" data-tag="${tag}">#${tag}</button>
    `;
  });

  // Attach event handlers
  document.querySelectorAll('.tag-chip').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.tag-chip').forEach(c => c.classList.remove('active'));
      e.target.classList.add('active');
      state.activeTag = e.target.dataset.tag;
      
      // Update heading text
      const heading = document.getElementById('feed-heading-text');
      heading.innerText = state.activeTag === 'all' 
        ? 'Latest Stories' 
        : `Articles under #${state.activeTag}`;
        
      showHomeView();
    });
  });
}

function renderPostGrid() {
  const grid = document.getElementById('posts-grid');
  const emptyState = document.getElementById('posts-empty');
  
  grid.innerHTML = '';

  if (state.posts.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  grid.classList.remove('hidden');

  // Apply frontend sorting
  let sortedPosts = [...state.posts];
  if (state.sortBy === 'popular') {
    sortedPosts.sort((a, b) => (b.views || 0) - (a.views || 0));
  }

  sortedPosts.forEach(post => {
    const card = document.createElement('div');
    card.className = 'post-card glass-card';
    card.dataset.id = post._id || post.id;
    
    // Format Tags
    const tagsHtml = post.tags && post.tags.length 
      ? post.tags.map(tag => `<span class="post-card-tag">#${tag}</span>`).join(' ') 
      : '<span class="post-card-tag">#story</span>';

    // Format author object
    const authorName = post.author ? post.author.username : 'Unknown Writer';
    const authorAvatar = post.author ? post.author.avatar : 'https://api.dicebear.com/7.x/bottts/svg?seed=fallback';
    const postViews = post.views || 0;
    const postDate = formatDate(post.createdAt);

    card.innerHTML = `
      <div class="post-cover-wrap">
        <img class="post-cover" src="${post.coverImage}" alt="${post.title}" loading="lazy">
      </div>
      <div class="post-card-content">
        <div class="post-card-tags">${tagsHtml}</div>
        <h3 class="post-card-title">${post.title}</h3>
        <p class="post-card-summary">${post.summary || 'Click to view and read this story.'}</p>
        
        <div class="post-card-footer">
          <div class="post-card-author">
            <img class="post-card-avatar" src="${authorAvatar}" alt="${authorName}">
            <span class="post-card-author-name">${authorName}</span>
          </div>
          <div class="post-card-meta">
            <span><i class="fa-solid fa-eye"></i> ${postViews}</span>
            <span><i class="fa-solid fa-calendar-days"></i> ${postDate}</span>
          </div>
        </div>
      </div>
    `;

    card.addEventListener('click', () => {
      window.location.hash = `#/post/${post._id || post.id}`;
    });

    grid.appendChild(card);
  });
}

// ==================== VIEW 2: POST DETAILS & COMMENTS ====================

async function showPostDetailView(id) {
  switchView('post-details-view');
  
  // Set default view loadings
  document.getElementById('comments-loading').classList.remove('hidden');
  document.getElementById('comments-list').innerHTML = '';
  document.getElementById('post-author-actions').classList.add('hidden');

  try {
    // 1. Fetch Post Detail
    const post = await api.posts.getOne(id);
    state.currentPost = post;

    // 2. Render Post Details
    document.getElementById('post-detail-cover').src = post.coverImage;
    document.getElementById('post-detail-title').innerText = post.title;
    document.getElementById('post-detail-views').innerText = post.views || 0;
    
    // Author settings
    const authorName = post.author ? post.author.username : 'Unknown Writer';
    const authorAvatar = post.author ? post.author.avatar : 'https://api.dicebear.com/7.x/bottts/svg?seed=fallback';
    document.getElementById('post-detail-author-avatar').src = authorAvatar;
    document.getElementById('post-detail-author-name').innerText = authorName;
    document.getElementById('post-detail-date').innerText = formatDate(post.createdAt);

    // Tags
    const tagsContainer = document.getElementById('post-detail-tags');
    tagsContainer.innerHTML = post.tags && post.tags.length
      ? post.tags.map(t => `<span class="tag-chip active" style="margin: 0; padding: 0.25rem 0.75rem; font-size:0.75rem;">#${t}</span>`).join('')
      : '';

    // Content Parsing
    document.getElementById('post-detail-content').innerHTML = parseMarkdown(post.content);

    // Edit/Delete options visibility for Authors
    if (state.currentUser && post.author && (post.author._id === state.currentUser._id || post.author.id === state.currentUser.id || post.author === state.currentUser._id || post.author === state.currentUser.id)) {
      document.getElementById('post-author-actions').classList.remove('hidden');
    }

    // 3. Render Comment Form Authentication State
    const commentAuth = document.getElementById('comment-form-auth');
    const commentGuest = document.getElementById('comment-form-guest');

    if (state.currentUser) {
      commentAuth.classList.remove('hidden');
      commentGuest.classList.add('hidden');
      document.getElementById('current-user-comment-avatar').src = state.currentUser.avatar;
    } else {
      commentAuth.classList.add('hidden');
      commentGuest.classList.remove('hidden');
    }

    // 4. Fetch & Render Comments
    await loadComments(id);

  } catch (err) {
    showToast('Failed to load article details', 'error');
    window.location.hash = '#';
  }
}

async function loadComments(postId) {
  try {
    const comments = await api.comments.getByPost(postId);
    
    // Update headers counts
    document.getElementById('post-detail-comments-count').innerText = comments.length;
    document.getElementById('comments-header-count').innerText = comments.length;

    const list = document.getElementById('comments-list');
    list.innerHTML = '';

    if (comments.length === 0) {
      list.innerHTML = `<p class="text-muted" style="text-align: center; padding: 1rem 0;">No thoughts shared yet. Be the first!</p>`;
      return;
    }

    comments.forEach(comment => {
      const card = document.createElement('div');
      card.className = 'comment-card';
      
      const commenterName = comment.author ? comment.author.username : 'Anonymous';
      const commenterAvatar = comment.author ? comment.author.avatar : 'https://api.dicebear.com/7.x/bottts/svg?seed=fallback';
      
      // Determine delete eligibility
      let deleteBtnHtml = '';
      if (state.currentUser && comment.author) {
        const isCommentAuthor = comment.author._id === state.currentUser._id || comment.author.id === state.currentUser.id || comment.author === state.currentUser._id || comment.author === state.currentUser.id;
        const isPostAuthor = state.currentPost.author && (state.currentPost.author._id === state.currentUser._id || state.currentPost.author.id === state.currentUser.id || state.currentPost.author === state.currentUser._id || state.currentPost.author === state.currentUser.id);
        
        if (isCommentAuthor || isPostAuthor) {
          deleteBtnHtml = `
            <div class="comment-actions">
              <button class="btn-delete-comment" data-id="${comment._id || comment.id}"><i class="fa-solid fa-trash-can"></i> Delete</button>
            </div>
          `;
        }
      }

      card.innerHTML = `
        <img src="${commenterAvatar}" alt="${commenterName}" class="author-avatar-small">
        <div class="comment-main">
          <div class="comment-header-info">
            <span class="commenter-name">${commenterName}</span>
            <span class="comment-time">${formatDate(comment.createdAt)}</span>
          </div>
          <div class="comment-content">${comment.content}</div>
          ${deleteBtnHtml}
        </div>
      `;

      list.appendChild(card);
    });

    // Wire up delete events
    document.querySelectorAll('.btn-delete-comment').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const commentId = e.currentTarget.dataset.id;
        if (confirm('Are you sure you want to remove this comment?')) {
          try {
            await api.comments.delete(commentId);
            showToast('Comment deleted successfully', 'success');
            await loadComments(postId);
          } catch (err) {
            showToast('Could not delete comment', 'error');
          }
        }
      });
    });

  } catch (err) {
    console.error('Error loading comments:', err);
  } finally {
    document.getElementById('comments-loading').classList.add('hidden');
  }
}

// ==================== VIEW 3: WRITE/EDIT ARTICLE ====================

let editingPostId = null;

function showEditorView(id = null) {
  if (!state.currentUser) {
    showToast('Please sign in to publish articles.', 'info');
    window.location.hash = '#/auth';
    return;
  }

  switchView('post-editor-view');
  
  const form = document.getElementById('post-editor-form');
  form.reset();

  editingPostId = id;
  const pageTitle = document.getElementById('editor-title');
  const submitBtn = document.getElementById('editor-btn-submit');
  
  // Set default cover image
  state.editorSelectedImage = 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800&auto=format&fit=crop&q=60';
  document.getElementById('editor-image-preview').src = state.editorSelectedImage;
  document.querySelectorAll('.picker-thumb').forEach((thumb, index) => {
    if (index === 0) thumb.classList.add('active');
    else thumb.classList.remove('active');
  });

  if (id) {
    // Edit Mode
    pageTitle.innerText = 'Edit Article';
    submitBtn.innerText = 'Save Changes';
    
    // Fill form fields
    const post = state.posts.find(p => (p._id || p.id) === id) || state.currentPost;
    if (post) {
      document.getElementById('editor-input-title').value = post.title;
      document.getElementById('editor-input-image').value = post.coverImage;
      document.getElementById('editor-input-tags').value = post.tags ? post.tags.join(', ') : '';
      document.getElementById('editor-textarea-content').value = post.content;
      
      state.editorSelectedImage = post.coverImage;
      document.getElementById('editor-image-preview').src = post.coverImage;
      
      // Update quick picker highlights
      document.querySelectorAll('.picker-thumb').forEach(thumb => {
        if (thumb.src === post.coverImage) thumb.classList.add('active');
        else thumb.classList.remove('active');
      });
    }
  } else {
    // Create Mode
    pageTitle.innerText = 'Create New Article';
    submitBtn.innerText = 'Publish Article';
  }
}

// Custom rich text formatting triggers
function initEditorToolbar() {
  const textarea = document.getElementById('editor-textarea-content');
  const previewBox = document.getElementById('editor-live-preview-box');
  const renderBox = document.getElementById('preview-render-content');

  // Live preview toggling
  document.getElementById('editor-btn-preview').addEventListener('click', () => {
    const isHidden = previewBox.classList.contains('hidden');
    if (isHidden) {
      previewBox.classList.remove('hidden');
      renderBox.innerHTML = parseMarkdown(textarea.value);
    } else {
      previewBox.classList.add('hidden');
    }
  });

  // Update live preview during typing if open
  textarea.addEventListener('input', () => {
    if (!previewBox.classList.contains('hidden')) {
      renderBox.innerHTML = parseMarkdown(textarea.value);
    }
  });

  // Formatting Buttons
  document.querySelectorAll('.format-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const formatType = btn.dataset.tag;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;
      const selectedText = text.substring(start, end);
      
      let replacement = '';
      switch (formatType) {
        case 'b':
          replacement = `**${selectedText || 'bold text'}**`;
          break;
        case 'i':
          replacement = `*${selectedText || 'italic text'}*`;
          break;
        case 'h2':
          replacement = `\n## ${selectedText || 'Heading'}\n`;
          break;
        case 'quote':
          replacement = `\n> ${selectedText || 'Blockquote'}\n`;
          break;
        case 'code':
          replacement = selectedText.includes('\n') 
            ? `\n\`\`\`\n${selectedText || '// code block'}\n\`\`\`\n` 
            : `\`${selectedText || 'code'}\``;
          break;
        case 'link':
          replacement = `[${selectedText || 'Link text'}](https://example.com)`;
          break;
      }
      
      textarea.value = text.substring(0, start) + replacement + text.substring(end);
      textarea.focus();
      
      // Select inserted text
      textarea.setSelectionRange(start + replacement.length, start + replacement.length);
      
      if (!previewBox.classList.contains('hidden')) {
        renderBox.innerHTML = parseMarkdown(textarea.value);
      }
    });
  });

  // Cover image URL inputs preview trigger
  document.getElementById('editor-input-image').addEventListener('input', (e) => {
    const url = e.target.value;
    if (url.trim().startsWith('http')) {
      state.editorSelectedImage = url;
      document.getElementById('editor-image-preview').src = url;
      // Remove any thumbnail highlights
      document.querySelectorAll('.picker-thumb').forEach(thumb => thumb.classList.remove('active'));
    }
  });

  // Cover image quick thumbnails clicking
  document.querySelectorAll('.picker-thumb').forEach(thumb => {
    thumb.addEventListener('click', (e) => {
      document.querySelectorAll('.picker-thumb').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      
      const url = e.target.src;
      state.editorSelectedImage = url;
      document.getElementById('editor-image-preview').src = url;
      document.getElementById('editor-input-image').value = url;
    });
  });
}

// ==================== VIEW 4: DASHBOARD ====================

async function showDashboardView() {
  if (!state.currentUser) {
    window.location.hash = '#/auth';
    return;
  }

  switchView('dashboard-view');
  document.getElementById('dashboard-username').innerText = state.currentUser.username;
  
  document.getElementById('dashboard-loading').classList.remove('hidden');
  document.getElementById('dashboard-table').classList.add('hidden');
  document.getElementById('dashboard-empty').classList.add('hidden');

  try {
    const myPosts = await api.posts.getMyPosts();
    
    // Calculate Stats
    let totalViews = 0;
    myPosts.forEach(p => totalViews += (p.views || 0));
    
    // We make parallel requests or simple counts
    document.getElementById('stat-articles-count').innerText = myPosts.length;
    document.getElementById('stat-views-count').innerText = totalViews;

    // Load comments stats - For simplicity we can count all comments under user posts
    let totalComments = 0;
    // We will render table rows and count as we go
    const tbody = document.getElementById('dashboard-posts-body');
    tbody.innerHTML = '';

    if (myPosts.length === 0) {
      document.getElementById('dashboard-empty').classList.remove('hidden');
      document.getElementById('stat-comments-count').innerText = 0;
      return;
    }

    // Query comments counts for stats dynamically
    const commentsPromises = myPosts.map(post => api.comments.getByPost(post._id || post.id));
    const commentsList = await Promise.all(commentsPromises);
    
    commentsList.forEach(list => totalComments += list.length);
    document.getElementById('stat-comments-count').innerText = totalComments;

    myPosts.forEach((post, index) => {
      const tr = document.createElement('tr');
      const tags = post.tags && post.tags.length 
        ? post.tags.map(t => `<span class="post-card-tag" style="font-size:0.75rem">#${t}</span>`).join(' ') 
        : 'None';
      
      tr.innerHTML = `
        <td><a href="#/post/${post._id || post.id}" class="dashboard-table-title">${post.title}</a></td>
        <td><i class="fa-solid fa-eye text-muted"></i> ${post.views || 0}</td>
        <td>${tags}</td>
        <td>${formatDate(post.createdAt)}</td>
        <td>
          <div class="dashboard-actions">
            <button class="action-btn btn-edit" data-id="${post._id || post.id}" title="Edit"><i class="fa-solid fa-pen-to-square"></i></button>
            <button class="action-btn btn-delete" data-id="${post._id || post.id}" title="Delete"><i class="fa-solid fa-trash-can"></i></button>
          </div>
        </td>
      `;

      tbody.appendChild(tr);
    });

    // Attach actions events
    document.querySelectorAll('.dashboard-actions .btn-edit').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        window.location.hash = `#/edit/${id}`;
      });
    });

    document.querySelectorAll('.dashboard-actions .btn-delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        if (confirm('Are you sure you want to permanently delete this article? All comments will be removed.')) {
          try {
            await api.posts.delete(id);
            showToast('Article deleted successfully', 'success');
            await showDashboardView();
          } catch (err) {
            showToast('Failed to delete article', 'error');
          }
        }
      });
    });

    document.getElementById('dashboard-table').classList.remove('hidden');

  } catch (err) {
    showToast('Failed to load dashboard statistics', 'error');
  } finally {
    document.getElementById('dashboard-loading').classList.add('hidden');
  }
}

// ==================== VIEW 5: AUTHENTICATION ====================

function showAuthView() {
  if (state.currentUser) {
    window.location.hash = '#/dashboard';
    return;
  }
  switchView('auth-view');
  switchAuthTab('login');
}

function switchAuthTab(tab) {
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const panelLogin = document.getElementById('panel-login');
  const panelRegister = document.getElementById('panel-register');

  if (tab === 'login') {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    panelLogin.classList.remove('hidden');
    panelRegister.classList.add('hidden');
  } else {
    tabLogin.classList.remove('active');
    tabRegister.classList.add('active');
    panelLogin.classList.add('hidden');
    panelRegister.classList.remove('hidden');
  }
}
window.switchAuthTab = switchAuthTab; // Expose globally for onclick

// ==================== CONTROLLERS & FORM SUBMIT HANDLERS ====================

// --- Handle Logout ---
function handleLogout() {
  api.logout();
  state.currentUser = null;
  updateNavbar();
  showToast('Logged out successfully. See you again!', 'success');
  window.location.hash = '#';
}

// --- Init Event Listeners ---
function initEventListeners() {
  
  // Navigation Logo and Links
  document.getElementById('nav-logo').addEventListener('click', (e) => {
    e.preventDefault();
    window.location.hash = '#';
  });
  
  document.getElementById('nav-home').addEventListener('click', (e) => {
    e.preventDefault();
    window.location.hash = '#';
  });
  
  document.getElementById('nav-dashboard').addEventListener('click', (e) => {
    e.preventDefault();
    window.location.hash = '#/dashboard';
  });
  
  document.getElementById('nav-create').addEventListener('click', (e) => {
    e.preventDefault();
    window.location.hash = '#/create';
  });

  // Search Features
  const searchInput = document.getElementById('search-input');
  const triggerSearch = () => {
    state.searchQuery = searchInput.value;
    showHomeView();
  };

  document.getElementById('search-btn').addEventListener('click', triggerSearch);
  searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') triggerSearch();
  });

  // Sorting
  document.getElementById('sort-recent').addEventListener('click', (e) => {
    document.getElementById('sort-popular').classList.remove('active');
    e.target.classList.add('active');
    state.sortBy = 'recent';
    renderPostGrid();
  });
  
  document.getElementById('sort-popular').addEventListener('click', (e) => {
    document.getElementById('sort-recent').classList.remove('active');
    e.target.classList.add('active');
    state.sortBy = 'popular';
    renderPostGrid();
  });

  // Empty state writing triggers
  document.getElementById('empty-create-btn').addEventListener('click', () => {
    window.location.hash = '#/create';
  });
  document.getElementById('dashboard-write-btn').addEventListener('click', () => {
    window.location.hash = '#/create';
  });
  document.getElementById('dashboard-empty-write-btn').addEventListener('click', () => {
    window.location.hash = '#/create';
  });

  // Back Navigation
  document.getElementById('btn-back-to-list').addEventListener('click', () => {
    window.location.hash = '#';
  });
  document.getElementById('btn-cancel-editor').addEventListener('click', () => {
    window.location.hash = editingPostId ? `#/post/${editingPostId}` : '#/dashboard';
  });

  // Edit/Delete Post (View page buttons)
  document.getElementById('btn-edit-post').addEventListener('click', () => {
    if (state.currentPost) {
      window.location.hash = `#/edit/${state.currentPost._id || state.currentPost.id}`;
    }
  });

  document.getElementById('btn-delete-post').addEventListener('click', async () => {
    if (state.currentPost && confirm('Are you sure you want to delete this article?')) {
      try {
        await api.posts.delete(state.currentPost._id || state.currentPost.id);
        showToast('Article deleted successfully', 'success');
        window.location.hash = '#';
      } catch (err) {
        showToast('Failed to delete article', 'error');
      }
    }
  });

  // Comment prompt redirecting
  document.getElementById('comment-login-btn').addEventListener('click', () => {
    window.location.hash = '#/auth';
  });

  // Textarea counter
  const commentTextarea = document.getElementById('comment-textarea');
  commentTextarea.addEventListener('input', (e) => {
    document.getElementById('comment-chars').innerText = e.target.value.length;
  });

  // Comment Form Submit
  document.getElementById('comment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = commentTextarea.value;
    if (!content.trim()) return;

    const btnSubmit = document.getElementById('btn-submit-comment');
    btnSubmit.disabled = true;

    try {
      await api.comments.create(state.currentPost._id || state.currentPost.id, content);
      showToast('Comment published', 'success');
      commentTextarea.value = '';
      document.getElementById('comment-chars').innerText = 0;
      await loadComments(state.currentPost._id || state.currentPost.id);
    } catch (err) {
      showToast('Failed to post comment', 'error');
    } finally {
      btnSubmit.disabled = false;
    }
  });

  // Auth Forms Submit
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    const btn = document.getElementById('btn-login-submit');
    btn.innerText = 'Signing In...';
    btn.disabled = true;

    try {
      const res = await api.auth.login(email, password);
      state.currentUser = res.user;
      localStorage.setItem('user', JSON.stringify(res.user));
      
      updateNavbar();
      showToast(`Welcome back, ${res.user.username}!`, 'success');
      
      // Redirect
      window.location.hash = '#/dashboard';
    } catch (err) {
      showToast(err.message || 'Login failed', 'error');
    } finally {
      btn.innerText = 'Sign In';
      btn.disabled = false;
    }
  });

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('register-username').value;
    const email = document.getElementById('register-email').value;
    const password = document.getElementById('register-password').value;

    const btn = document.getElementById('btn-register-submit');
    btn.innerText = 'Creating Profile...';
    btn.disabled = true;

    try {
      const res = await api.auth.register(username, email, password);
      state.currentUser = res.user;
      localStorage.setItem('user', JSON.stringify(res.user));
      
      updateNavbar();
      showToast(`Welcome to Aurora, ${res.user.username}!`, 'success');
      
      // Redirect
      window.location.hash = '#';
    } catch (err) {
      showToast(err.message || 'Registration failed', 'error');
    } finally {
      btn.innerText = 'Create Account';
      btn.disabled = false;
    }
  });

  // Post Editor Form Submit
  document.getElementById('post-editor-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const title = document.getElementById('editor-input-title').value;
    const coverImage = document.getElementById('editor-input-image').value;
    const tags = document.getElementById('editor-input-tags').value;
    const content = document.getElementById('editor-textarea-content').value;

    if (!title.trim() || !content.trim()) {
      showToast('Title and content are required.', 'error');
      return;
    }

    const btn = document.getElementById('editor-btn-submit');
    btn.disabled = true;

    const postData = {
      title,
      coverImage: coverImage || state.editorSelectedImage,
      tags,
      content
    };

    try {
      if (editingPostId) {
        // Update
        const updated = await api.posts.update(editingPostId, postData);
        showToast('Article updated successfully', 'success');
        window.location.hash = `#/post/${editingPostId}`;
      } else {
        // Create
        const created = await api.posts.create(postData);
        showToast('Article published!', 'success');
        window.location.hash = `#/post/${created._id || created.id}`;
      }
    } catch (err) {
      showToast(err.message || 'Failed to save post', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Footer navigation items links
  document.querySelectorAll('.footer-link-item').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = link.dataset.target;
      if (target === 'home') window.location.hash = '#';
      if (target === 'login') {
        if (state.currentUser) window.location.hash = '#/dashboard';
        else {
          window.location.hash = '#/auth';
          setTimeout(() => switchAuthTab('login'), 50);
        }
      }
      if (target === 'register') {
        if (state.currentUser) window.location.hash = '#/dashboard';
        else {
          window.location.hash = '#/auth';
          setTimeout(() => switchAuthTab('register'), 50);
        }
      }
    });
  });
}

// --- Hash Router Engine ---
async function router() {
  const hash = window.location.hash || '';
  
  if (hash.startsWith('#/post/')) {
    const id = hash.replace('#/post/', '');
    await showPostDetailView(id);
  } else if (hash.startsWith('#/edit/')) {
    const id = hash.replace('#/edit/', '');
    await showEditorView(id);
  } else if (hash === '#/dashboard') {
    await showDashboardView();
  } else if (hash === '#/create') {
    await showEditorView(null);
  } else if (hash === '#/auth') {
    showAuthView();
  } else {
    // Default Home Feed
    await showHomeView();
  }
}

// --- Init Application ---
async function initApp() {
  // Load cached user profile if exists
  const cachedUser = localStorage.getItem('user');
  if (cachedUser) {
    try {
      state.currentUser = JSON.parse(cachedUser);
    } catch (e) {
      localStorage.removeItem('user');
    }
  }

  // Update navbar layout
  updateNavbar();

  // Try checking profile freshness on backend
  if (api.getToken()) {
    try {
      const user = await api.auth.me();
      if (user) {
        state.currentUser = user;
        localStorage.setItem('user', JSON.stringify(user));
        updateNavbar();
      }
    } catch (e) {
      // Token expired, logout already handled
    }
  }

  // Initialize page interactions & events
  initEventListeners();
  initEditorToolbar();

  // Listen for hash changes
  window.addEventListener('hashchange', router);

  // Trigger initial route
  await router();
}

// Bootstrapper
document.addEventListener('DOMContentLoaded', initApp);
