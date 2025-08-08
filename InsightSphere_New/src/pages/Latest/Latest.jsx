import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'react-hot-toast';
import { TrendingUp, Clock, Filter } from 'lucide-react';
import api, { newsApi } from '../../services/api';
import NewsCard from '../../components/NewsCard/NewsCard';
import Pagination from '../../components/Pagination/Pagination';

function Latest() {
  const [articles, setArticles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [sortMode, setSortMode] = useState('latest'); // 'latest' | 'trending'
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const articlesPerPage = 30;

  useEffect(() => {
    const fetch = async () => {
      if (sortMode === 'trending') {
        await fetchTrendingNews();
      } else {
        await fetchLatestNews();
      }
    };
    fetch();
    checkAuth();
  }, [sortMode, currentPage]);

  const checkAuth = () => {
    const token = localStorage.getItem('token');
    if (token) {
      setUser(JSON.parse(localStorage.getItem('user')));
    }
  };

  const fetchLatestNews = async () => {
    try {
      setIsLoading(true);
      const response = await api.get('/news/latest', {
        params: {
          limit: articlesPerPage,
          page: currentPage
        }
      });
      setArticles(response.data);
      // Calculate total pages based on response
      if (response.data.length < articlesPerPage) {
        setTotalPages(currentPage);
      } else {
        setTotalPages(currentPage + 1);
      }
    } catch (error) {
      toast.error('Failed to fetch latest news');
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTrendingNews = async () => {
    try {
      setIsLoading(true);
      const data = await newsApi.getTrending({
        limit: articlesPerPage,
        page: currentPage
      });
      setArticles(data);
      // Calculate total pages based on response
      if (data.length < articlesPerPage) {
        setTotalPages(currentPage);
      } else {
        setTotalPages(currentPage + 1);
      }
    } catch (error) {
      toast.error('Failed to fetch trending news');
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveNews = async (article) => {
    if (!user) {
      toast.error('Please login to save news!');
      return;
    }
    try {
      await newsApi.saveArticle({ url: article.url, articleId: article.id });
      toast.success('Article saved successfully!');
    } catch (error) {
      toast.error('Failed to save article');
      console.error(error);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="flex items-center justify-center min-h-[50vh]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <div className="text-xl text-gray-600">Loading news...</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-12"
        >
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 mb-6">
            Latest News
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Stay updated with the most recent stories from around the world
          </p>
        </motion.div>

        {/* Sort Controls */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-center mb-12"
        >
          <div className="bg-white rounded-2xl shadow-lg p-2 border border-gray-100">
            <div className="flex items-center space-x-2">
              <Filter className="w-5 h-5 text-gray-500" />
              <span className="text-sm font-medium text-gray-700 mr-4">Sort by:</span>
              
              <button
                onClick={() => {
                  setSortMode('latest');
                  setCurrentPage(1);
                }}
                className={`px-6 py-3 rounded-xl text-sm font-medium transition-all duration-200 flex items-center space-x-2 ${
                  sortMode === 'latest'
                    ? 'bg-blue-600 text-white shadow-lg'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>Latest</span>
              </button>
              
              <button
                onClick={() => {
                  setSortMode('trending');
                  setCurrentPage(1);
                }}
                className={`px-6 py-3 rounded-xl text-sm font-medium transition-all duration-200 flex items-center space-x-2 ${
                  sortMode === 'trending'
                    ? 'bg-purple-600 text-white shadow-lg'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
                <span>Most Saved</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* News Grid */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8"
        >
          {articles.map((article, index) => (
            <NewsCard
              key={article.url}
              article={article}
              index={index}
              onSave={handleSaveNews}
              showSaveButton={!!user}
            />
          ))}
        </motion.div>

        {/* Pagination */}
        {totalPages > 1 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        )}

        {/* Empty State */}
        {articles.length === 0 && !isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16"
          >
            <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <Clock className="w-12 h-12 text-gray-400" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No news available</h3>
            <p className="text-gray-600">Check back later for the latest updates.</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default Latest;
