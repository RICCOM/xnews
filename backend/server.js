// server.js - Node.js Backend for Xnews
// This server handles Twitter/X, NewsAPI, Reddit and RSS calls

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const snoowrap = require('snoowrap');   // ← Added for Reddit
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// API Configuration
const TWITTER_BEARER_TOKEN = process.env.TWITTER_BEARER_TOKEN;
const NEWSAPI_KEY = process.env.NEWSAPI_KEY;

// In-memory cache to reduce API calls
const cache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Helper function to check cache
const getCachedData = (key) => {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data;
  }
  return null;
};

// Helper function to set cache
const setCachedData = (key, data) => {
  cache.set(key, { data, timestamp: Date.now() });
};

// ============================================
// TWITTER/X API ENDPOINTS
// ============================================

// Get trending topics from Twitter
app.get('/api/twitter/trends', async (req, res) => {
  try {
    const cacheKey = 'twitter-trends';
    const cached = getCachedData(cacheKey);
    
    if (cached) {
      return res.json({ trends: cached, cached: true });
    }

    const response = await axios.get('https://api.twitter.com/2/tweets/search/recent', {
      headers: {
        'Authorization': `Bearer ${TWITTER_BEARER_TOKEN}`
      },
      params: {
        query: '(trending OR breaking OR news) -is:retweet lang:en',
        max_results: 20,
        'tweet.fields': 'created_at,public_metrics,entities,author_id',
        'expansions': 'author_id',
        'user.fields': 'username,name,verified'
      }
    });

    const users = response.data.includes?.users || [];
    
    const trends = response.data.data.map(tweet => {
      const author = users.find(u => u.id === tweet.author_id);
      return {
        id: tweet.id,
        text: tweet.text,
        author: author ? {
          username: author.username,
          name: author.name,
          verified: author.verified
        } : null,
        metrics: tweet.public_metrics,
        created_at: tweet.created_at,
        url: `https://twitter.com/i/web/status/${tweet.id}`
      };
    });

    setCachedData(cacheKey, trends);
    res.json({ trends, cached: false });
    
  } catch (error) {
    console.error('Twitter API error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({ 
      error: 'Failed to fetch Twitter trends',
      details: error.response?.data || error.message 
    });
  }
});

// Search Twitter for specific topics
app.get('/api/twitter/search', async (req, res) => {
  try {
    const { query, category } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'Query parameter required' });
    }

    const cacheKey = `twitter-search-${query}-${category}`;
    const cached = getCachedData(cacheKey);
    
    if (cached) {
      return res.json({ results: cached, cached: true });
    }

    const searchQuery = category 
      ? `${query} ${category} -is:retweet lang:en`
      : `${query} -is:retweet lang:en`;

    const response = await axios.get('https://api.twitter.com/2/tweets/search/recent', {
      headers: {
        'Authorization': `Bearer ${TWITTER_BEARER_TOKEN}`
      },
      params: {
        query: searchQuery,
        max_results: 20,
        'tweet.fields': 'created_at,public_metrics',
      }
    });

    const results = response.data.data.map(tweet => ({
      id: tweet.id,
      text: tweet.text,
      metrics: tweet.public_metrics,
      created_at: tweet.created_at,
      url: `https://twitter.com/i/web/status/${tweet.id}`
    }));

    setCachedData(cacheKey, results);
    res.json({ results, cached: false });
    
  } catch (error) {
    console.error('Twitter search error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({ 
      error: 'Failed to search Twitter',
      details: error.response?.data || error.message 
    });
  }
});

// ============================================
// REDDIT ENDPOINT (NEW)
// ============================================

app.get('/api/reddit/trending', async (req, res) => {
  try {
    const reddit = new snoowrap({
      userAgent: 'Xnews',
      clientId: process.env.REDDIT_CLIENT_ID,
      clientSecret: process.env.REDDIT_CLIENT_SECRET,
      refreshToken: process.env.REDDIT_REFRESH_TOKEN
    });

    const trending = await reddit.getSubreddit('news').getHot({ limit: 20 });
   
    const news = trending.map(post => ({
      id: post.id,
      title: post.title,
      url: post.url,
      score: post.score,
      created: post.created_utc,
      source: 'Reddit'
    }));

    res.json({ news });
  } catch (error) {
    console.error('Reddit API error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// NEWSAPI ENDPOINTS (Proxy)
// ============================================

// Get top headlines from NewsAPI
app.get('/api/news/headlines', async (req, res) => {
  try {
    const { category = 'general', country = 'us', pageSize = 20 } = req.query;
    
    const cacheKey = `newsapi-${category}-${country}`;
    const cached = getCachedData(cacheKey);
    
    if (cached) {
      return res.json({ articles: cached, cached: true });
    }

    const response = await axios.get('https://newsapi.org/v2/top-headlines', {
      params: {
        country,
        category,
        pageSize,
        apiKey: NEWSAPI_KEY
      }
    });

    if (response.data.status === 'ok') {
      setCachedData(cacheKey, response.data.articles);
      res.json({ articles: response.data.articles, cached: false });
    } else {
      res.status(400).json({ error: 'NewsAPI returned an error' });
    }
    
  } catch (error) {
    console.error('NewsAPI error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({ 
      error: 'Failed to fetch news',
      details: error.response?.data || error.message 
    });
  }
});

// Search news articles
app.get('/api/news/search', async (req, res) => {
  try {
    const { query, from, sortBy = 'publishedAt' } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'Query parameter required' });
    }

    const cacheKey = `newsapi-search-${query}`;
    const cached = getCachedData(cacheKey);
    
    if (cached) {
      return res.json({ articles: cached, cached: true });
    }

    const response = await axios.get('https://newsapi.org/v2/everything', {
      params: {
        q: query,
        from,
        sortBy,
        pageSize: 20,
        apiKey: NEWSAPI_KEY
      }
    });

    if (response.data.status === 'ok') {
      setCachedData(cacheKey, response.data.articles);
      res.json({ articles: response.data.articles, cached: false });
    } else {
      res.status(400).json({ error: 'NewsAPI returned an error' });
    }
    
  } catch (error) {
    console.error('NewsAPI search error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({ 
      error: 'Failed to search news',
      details: error.response?.data || error.message 
    });
  }
});

// ============================================
// RSS FEED ENDPOINTS
// ============================================

// Parse RSS feed and return as JSON
app.get('/api/rss/parse', async (req, res) => {
  try {
    const { url } = req.query;
    
    if (!url) {
      return res.status(400).json({ error: 'URL parameter required' });
    }

    const cacheKey = `rss-${url}`;
    const cached = getCachedData(cacheKey);
    
    if (cached) {
      return res.json({ items: cached, cached: true });
    }

    // Using RSS2JSON API
    const response = await axios.get('https://api.rss2json.com/v1/api.json', {
      params: {
        rss_url: url,
        api_key: process.env.RSS2JSON_KEY,
        count: 20
      }
    });

    if (response.data.status === 'ok') {
      setCachedData(cacheKey, response.data.items);
      res.json({ items: response.data.items, cached: false });
    } else {
      res.status(400).json({ error: 'Failed to parse RSS feed' });
    }
    
  } catch (error) {
    console.error('RSS parse error:', error.response?.data || error.message);
    res.status(error.response?.status || 500).json({ 
      error: 'Failed to parse RSS feed',
      details: error.response?.data || error.message 
    });
  }
});

// ============================================
// AGGREGATED ENDPOINTS
// ============================================

// Get aggregated news from all sources
app.get('/api/aggregate/news', async (req, res) => {
  try {
    const { category = 'all' } = req.query;
    
    const cacheKey = `aggregate-${category}`;
    const cached = getCachedData(cacheKey);
    
    if (cached) {
      return res.json({ news: cached, cached: true });
    }

    // Fetch from multiple sources in parallel
    const [newsApiData, twitterData] = await Promise.allSettled([
      axios.get(`http://localhost:${PORT}/api/news/headlines?category=${category}`),
      axios.get(`http://localhost:${PORT}/api/twitter/trends`)
    ]);

    const aggregatedNews = [];

    // Process NewsAPI results
    if (newsApiData.status === 'fulfilled' && newsApiData.value.data.articles) {
      const newsArticles = newsApiData.value.data.articles.map(article => ({
        id: `newsapi-${article.publishedAt}-${article.title.substring(0, 20)}`,
        source: 'NewsAPI',
        sourceName: article.source.name,
        category: category === 'all' ? 'general' : category,
        headline: article.title,
        subtext: article.description || '',
        url: article.url,
        image: article.urlToImage,
        timestamp: article.publishedAt,
        trending: Math.random() * 100 // NewsAPI doesn't provide trending scores
      }));
      aggregatedNews.push(...newsArticles);
    }

    // Process Twitter results
    if (twitterData.status === 'fulfilled' && twitterData.value.data.trends) {
      const twitterTrends = twitterData.value.data.trends.map(tweet => ({
        id: `twitter-${tweet.id}`,
        source: 'Twitter/X',
        sourceName: tweet.author?.username || 'Twitter',
        category: 'trending',
        headline: tweet.text.substring(0, 100) + (tweet.text.length > 100 ? '...' : ''),
        subtext: `${tweet.metrics.like_count} likes • ${tweet.metrics.retweet_count} retweets`,
        url: tweet.url,
        timestamp: tweet.created_at,
        trending: Math.min((tweet.metrics.like_count / 1000) * 10, 100)
      }));
      aggregatedNews.push(...twitterTrends);
    }

    // Sort by trending score
    aggregatedNews.sort((a, b) => b.trending - a.trending);

    setCachedData(cacheKey, aggregatedNews);
    res.json({ news: aggregatedNews, cached: false, count: aggregatedNews.length });
    
  } catch (error) {
    console.error('Aggregation error:', error);
    res.status(500).json({ 
      error: 'Failed to aggregate news',
      details: error.message 
    });
  }
});

// ============================================
// UTILITY ENDPOINTS
// ============================================

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    cache_size: cache.size
  });
});

// Clear cache
app.post('/api/cache/clear', (req, res) => {
  cache.clear();
  res.json({ message: 'Cache cleared successfully' });
});

// Get cache stats
app.get('/api/cache/stats', (req, res) => {
  const stats = {
    size: cache.size,
    keys: Array.from(cache.keys()),
    duration_ms: CACHE_DURATION
  };
  res.json(stats);
});

// ============================================
// ERROR HANDLING
// ============================================

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message 
  });
});

// ============================================
// START SERVER
// ============================================

app.listen(PORT, () => {
  console.log(`🚀 Xnews Backend Server running on port ${PORT}`);
  console.log(`📡 API endpoints available at http://localhost:${PORT}/api`);
  console.log(`✅ Health check: http://localhost:${PORT}/api/health`);
  console.log(`\n🔑 Required environment variables:`);
  console.log(`   - TWITTER_BEARER_TOKEN: ${TWITTER_BEARER_TOKEN ? '✓ Set' : '✗ Missing'}`);
  console.log(`   - NEWSAPI_KEY: ${NEWSAPI_KEY ? '✓ Set' : '✗ Missing'}`);
  console.log(`   - RSS2JSON_KEY: ${process.env.RSS2JSON_KEY ? '✓ Set' : '✗ Missing (optional)'}`);
  console.log(`   - REDDIT_CLIENT_ID:     ${process.env.REDDIT_CLIENT_ID ? '✓ Set' : '✗ Missing'}`);
  console.log(`   - REDDIT_CLIENT_SECRET: ${process.env.REDDIT_CLIENT_SECRET ? '✓ Set' : '✗ Missing'}`);
  console.log(`   - REDDIT_REFRESH_TOKEN: ${process.env.REDDIT_REFRESH_TOKEN ? '✓ Set' : '✗ Missing'}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  cache.clear();
  process.exit(0);
});