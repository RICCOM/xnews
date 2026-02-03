

import { useState, useEffect } from 'react';
import { TrendingUp, Globe, Cpu, Briefcase, Activity, Trophy, RefreshCw, Search, AlertCircle, Wifi, WifiOff } from 'lucide-react';
import './App.css';

// Backend API URL - Vite uses import.meta.env instead of process.env
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// News categories with icons
const CATEGORIES = [
  { id: 'all', name: 'All News', icon: Globe, color: '#FF6B35' },
  { id: 'politics', name: 'Politics', icon: Globe, color: '#004E89' },
  { id: 'sports', name: 'Sports', icon: Trophy, color: '#F77F00' },
  { id: 'technology', name: 'Technology', icon: Cpu, color: '#06FFA5' },
  { id: 'business', name: 'Business', icon: Briefcase, color: '#7209B7' },
  { id: 'health', name: 'Health', icon: Activity, color: '#F72585' }
];

function App() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [news, setNews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sortBy, setSortBy] = useState('trending');
  const [error, setError] = useState(null);
  const [isOnline, setIsOnline] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [backendStatus, setBackendStatus] = useState('checking');

  // Check backend health on mount
  useEffect(() => {
    checkBackendHealth();
  }, []);

  const checkBackendHealth = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/health`);
      if (response.ok) {
        setBackendStatus('connected');
        setIsOnline(true);
      } else {
        setBackendStatus('error');
        setIsOnline(false);
      }
    } catch (err) {
      setBackendStatus('offline');
      setIsOnline(false);
      setError('Cannot connect to backend server. Please ensure the server is running.');
    }
  };

  // Format timestamp
  const formatTimestamp = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  // Fetch news from backend aggregated endpoint
  const fetchAggregatedNews = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const categoryParam = selectedCategory === 'all' ? 'general' : selectedCategory;
      const response = await fetch(
        `${API_BASE_URL}/api/aggregate/news?category=${categoryParam}`
      );

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      const data = await response.json();

      if (data.news && Array.isArray(data.news)) {
        // Transform backend data to frontend format
        const transformedNews = data.news.map((item, index) => ({
          id: item.id || `news-${Date.now()}-${index}`,
          source: item.source,
          sourceName: item.sourceName,
          category: item.category || selectedCategory,
          headline: item.headline,
          subtext: item.subtext || 'No description available',
          trending: item.trending || Math.random() * 100,
          timestamp: formatTimestamp(item.timestamp),
          engagement: calculateEngagement(item),
          url: item.url,
          image: item.image
        }));

        setNews(transformedNews);
        setLastUpdated(new Date());
        setIsOnline(true);
        setBackendStatus('connected');
      } else {
        throw new Error('Invalid response format from backend');
      }
    } catch (err) {
      setError(`Failed to fetch news: ${err.message}`);
      setIsOnline(false);
      console.error('Fetch error:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  // Calculate engagement metric from various sources
  const calculateEngagement = (item) => {
    if (item.source === 'Twitter/X') {
      return item.subtext; // Already formatted with likes/retweets
    }
    // For other sources, generate a simulated engagement number
    return `${Math.floor(Math.random() * 500)}K`;
  };

  // Initial fetch and category change
  useEffect(() => {
    if (backendStatus === 'connected') {
      fetchAggregatedNews();
    }
  }, [selectedCategory, backendStatus]);

  // Auto-refresh every 5 minutes
  useEffect(() => {
    if (backendStatus === 'connected') {
      const interval = setInterval(() => {
        fetchAggregatedNews();
      }, 6000); // 5 minutes

      return () => clearInterval(interval);
    }
  }, [selectedCategory, backendStatus]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchAggregatedNews();
  };

  const filteredNews = news
    .filter(item =>
      item.headline.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.subtext.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === 'trending') return b.trending - a.trending;
      return 0;
    });

  const getCategoryColor = (categoryId) => {
    const category = CATEGORIES.find(c => c.id === categoryId);
    return category ? category.color : '#FF6B35';
  };

  return (
    <div className="app-container">
      {/* Animated background effects */}
      <div className="bg-effect bg-effect-1" />
      <div className="bg-effect bg-effect-2" />

      <div className="content-wrapper">
        {/* Header */}
        <header className="header">
          <div className="header-content">
            <div>
              <h1 className="title">Xnews</h1>
              <p className="subtitle">Live News from Multiple Sources</p>
            </div>

            {/* Status indicator */}
            <div className={`status-indicator ${backendStatus === 'connected' ? 'online' : 'offline'}`}>
              {backendStatus === 'connected' ? (
                <Wifi size={18} />
              ) : (
                <WifiOff size={18} />
              )}
              <div className="status-text">
                <div className="status-label">
                  {backendStatus === 'connected' ? 'Live' : backendStatus === 'checking' ? 'Connecting...' : 'Offline'}
                </div>
                {lastUpdated && (
                  <div className="status-time">
                    Updated {formatTimestamp(lastUpdated.toISOString())}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Error message */}
        {error && (
          <div className="error-banner">
            <AlertCircle size={20} />
            <div>{error}</div>
          </div>
        )}

        {/* Backend Status Notice */}
        {backendStatus !== 'connected' && (
          <div className="backend-notice">
            <div className="notice-title">🔌 Backend Server Not Connected</div>
            <div className="notice-content">
              Please start the backend server:
            </div>
            <code className="notice-code">
              cd backend && npm start
            </code>
            <div className="notice-footer">
              Looking for server at: {API_BASE_URL}
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="controls">
          {/* Search */}
          <div className="search-container">
            <Search size={20} className="search-icon" />
            <input
              type="text"
              placeholder="Search live news..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="sort-select"
          >
            <option value="trending">Most Trending</option>
            <option value="recent">Most Recent</option>
          </select>

          {/* Refresh */}
          <button
            onClick={handleRefresh}
            disabled={isRefreshing || backendStatus !== 'connected'}
            className={`refresh-btn ${isRefreshing ? 'spinning' : ''}`}
          >
            <RefreshCw size={18} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Category Pills */}
        <div className="categories">
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            const isActive = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                onClick={() => setSelectedCategory(category.id)}
                disabled={backendStatus !== 'connected'}
                className={`category-btn ${isActive ? 'active' : ''}`}
                style={{
                  '--category-color': category.color
                }}
              >
                <Icon size={16} />
                {category.name}
              </button>
            );
          })}
        </div>

        {/* Loading State */}
        {isLoading && news.length === 0 ? (
          <div className="loading-container">
            <div className="loading-spinner" />
            <p className="loading-title">Loading live news...</p>
            <p className="loading-subtitle">Fetching from multiple sources</p>
          </div>
        ) : filteredNews.length === 0 ? (
          <div className="empty-state">
            <Search size={48} className="empty-icon" />
            <p>No news found matching your criteria</p>
          </div>
        ) : (
          <>
            {/* News count */}
            <div className="news-count">
              Showing {filteredNews.length} {filteredNews.length === 1 ? 'article' : 'articles'}
            </div>

            {/* News Grid */}
            <div className="news-grid">
              {filteredNews.map((item, index) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="news-card"
                  style={{
                    animationDelay: `${index * 0.05}s`
                  }}
                >
                  {/* Trending indicator */}
                  <div 
                    className="trending-bar"
                    style={{
                      background: `linear-gradient(90deg, ${getCategoryColor(item.category)}, transparent)`,
                      opacity: item.trending / 100
                    }}
                  />

                  {/* Source & Category badges */}
                  <div className="badges">
                    <div 
                      className="badge badge-category"
                      style={{ background: getCategoryColor(item.category) }}
                    >
                      {CATEGORIES.find(c => c.id === item.category)?.name || item.category}
                    </div>
                    <div className="badge badge-source">
                      {item.source}
                    </div>
                  </div>

                  {/* Headline */}
                  <h2 className="headline">{item.headline}</h2>

                  {/* Subtext */}
                  <p className="subtext">{item.subtext}</p>

                  {/* Meta info */}
                  <div className="meta">
                    <div className="meta-left">
                      <TrendingUp size={16} style={{ color: getCategoryColor(item.category) }} />
                      <span style={{ color: getCategoryColor(item.category), fontWeight: 600 }}>
                        {item.trending.toFixed(1)}%
                      </span>
                      <span className="meta-divider">•</span>
                      <span>{item.timestamp}</span>
                    </div>
                    <div className="meta-right">
                      {item.engagement}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </>
        )}

        {/* Footer */}
        <footer className="footer">
          <p>
            Xnews aggregates live news from NewsAPI, RSS Feeds, and Twitter/X • Built with React + Vite
          </p>
          <p className="footer-subtitle">
            Auto-refreshes every 5 minutes • Click any article to read more
          </p>
        </footer>
      </div>
    </div>
  );
}

export default App;