// ==========================================================================
// Aurora Blog - Frontend API Client
// ==========================================================================

const API_BASE = '/api';

class ApiClient {
  constructor() {
    this.token = localStorage.getItem('token') || null;
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }

  getToken() {
    return this.token;
  }

  logout() {
    this.setToken(null);
    localStorage.removeItem('user');
  }

  async request(endpoint, method = 'GET', data = null, requiresAuth = false) {
    const url = `${API_BASE}${endpoint}`;
    
    const headers = {
      'Content-Type': 'application/json'
    };

    if (requiresAuth && this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const config = {
      method,
      headers
    };

    if (data && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
      config.body = JSON.stringify(data);
    }

    try {
      const response = await fetch(url, config);
      const resData = await response.json();

      if (!response.ok) {
        throw new Error(resData.message || 'Something went wrong');
      }

      return resData;
    } catch (err) {
      console.error(`API Error on ${method} ${endpoint}:`, err.message);
      throw err;
    }
  }

  // Auth Operations
  auth = {
    register: async (username, email, password) => {
      const res = await this.request('/auth/register', 'POST', { username, email, password });
      if (res.token) this.setToken(res.token);
      return res;
    },
    login: async (email, password) => {
      const res = await this.request('/auth/login', 'POST', { email, password });
      if (res.token) this.setToken(res.token);
      return res;
    },
    me: async () => {
      if (!this.token) return null;
      try {
        return await this.request('/auth/me', 'GET', null, true);
      } catch (err) {
        this.logout();
        return null;
      }
    }
  };

  // Posts Operations
  posts = {
    getAll: async (search = '', tag = '') => {
      let query = [];
      if (search) query.push(`search=${encodeURIComponent(search)}`);
      if (tag && tag !== 'all') query.push(`tag=${encodeURIComponent(tag)}`);
      const queryString = query.length ? `?${query.join('&')}` : '';
      return await this.request(`/posts${queryString}`, 'GET');
    },
    getMyPosts: async () => {
      return await this.request('/posts/my-posts', 'GET', null, true);
    },
    getOne: async (id) => {
      return await this.request(`/posts/${id}`, 'GET');
    },
    create: async (postData) => {
      return await this.request('/posts', 'POST', postData, true);
    },
    update: async (id, postData) => {
      return await this.request(`/posts/${id}`, 'PUT', postData, true);
    },
    delete: async (id) => {
      return await this.request(`/posts/${id}`, 'DELETE', null, true);
    }
  };

  // Comments Operations
  comments = {
    getByPost: async (postId) => {
      return await this.request(`/comments/post/${postId}`, 'GET');
    },
    create: async (postId, content) => {
      return await this.request(`/comments/post/${postId}`, 'POST', { content }, true);
    },
    delete: async (id) => {
      return await this.request(`/comments/${id}`, 'DELETE', null, true);
    }
  };
}

const api = new ApiClient();
window.api = api;
