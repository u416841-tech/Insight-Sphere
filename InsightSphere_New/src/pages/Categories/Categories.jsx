import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'react-hot-toast';
import { Search, Grid3X3, Newspaper } from 'lucide-react';
import api, { newsApi } from '../../services/api';
import NewsCard from '../../components/NewsCard/NewsCard';
import { cleanHtmlTags } from '../../utils/textUtils';

function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [newsArticles, setNewsArticles] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [isLoadingNews, setIsLoadingNews] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    fetchCategories();
    checkAuth();
  }, []);

  const checkAuth = () => {
    const token = localStorage.getItem('token');
    if (token) {
      setUser(JSON.parse(localStorage.getItem('user')));
    }
  };

  const fetchCategories = async () => {
    try {
      setIsLoadingCategories(true);
      const response = await api.get('/news/categories');
      console.log('Categories response:', response.data);
      
      const categoriesData = Array.isArray(response.data)
        ? response.data
        : response.data.categories;
      
      if (!categoriesData) {
        console.error('No categories data in response:', response.data);
        toast.error('Invalid categories data received');
        return;
      }
      setCategories(categoriesData);
    } catch (error) {
      console.error('Error fetching categories:', error);
      toast.error(error.response?.data?.detail || 'Failed to fetch categories');
    } finally {
      setIsLoadingCategories(false);
    }
  };

  const normalizedCategories = categories.map((category) =>
    typeof category === 'string'
      ? { id: category, name: category, description: '' }
      : category
  );

  const filteredCategories = normalizedCategories.filter((category) =>
    (category.name || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const fetchNewsByCategory = async (categoryId) => {
    try {
      setIsLoadingNews(true);
      const response = await api.get(`/news/category/${categoryId}`);
      setNewsArticles(response.data);
    } catch (error) {
      console.error('Error fetching news articles:', error);
      toast.error(error.response?.data?.detail || 'Failed to fetch news articles');
    } finally {
      setIsLoadingNews(false);
    }
  };

  const handleCategoryClick = (category) => {
    setSelectedCategory(category);
    fetchNewsByCategory(category.id);
  };

  const handleSaveNews = async (article) => {
    if (!user) {
      toast.error('Please login to save news!');
      return;
    }
    try {
      await newsApi.saveArticle({ url: article.url, articleId: article.id || article._id });
      toast.success('Article saved successfully!');
    } catch (error) {
      toast.error('Failed to save article');
      console.error(error);
    }
  };

  const getCategoryBackground = (name) => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes('politics'))
      return "url('https://source.unsplash.com/500x300/?politics')";
    if (lowerName.includes('sports'))
      return "url('https://source.unsplash.com/500x300/?sports')";
    if (lowerName.includes('business'))
      return "url('https://source.unsplash.com/500x300/?business')";
    if (lowerName.includes('entertainment'))
      return "url('https://source.unsplash.com/500x300/?entertainment')";
    if (lowerName.includes('technology'))
      return "url('https://source.unsplash.com/500x300/?technology')";
    if (lowerName.includes('health'))
      return "url('https://source.unsplash.com/500x300/?health')";
    return "url('https://source.unsplash.com/500x300/?news')";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-16"
        >
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 mb-6">
            News Categories
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto mb-8">
            Explore news by category and discover stories that matter to you
          </p>
          
          {/* Search Bar */}
          <div className="relative max-w-md mx-auto">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-4 border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base bg-white shadow-sm"
            />
          </div>
        </motion.div>

        {/* Categories Grid */}
        {isLoadingCategories ? (
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <div className="text-xl text-gray-600">Loading categories...</div>
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 mb-16"
          >
            {filteredCategories.map((category, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                onClick={() => handleCategoryClick(category)}
                whileHover={{ scale: 1.02, y: -5 }}
                className="group bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300 cursor-pointer overflow-hidden border border-gray-100"
                style={{
                  backgroundImage: getCategoryBackground(category.name),
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <div className="relative h-48 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-end">
                  <div className="p-6 text-white">
                    <h2 className="text-2xl font-bold mb-2">{category.name}</h2>
                    <p className="text-gray-200 text-sm mb-4">
                      {category.description || 'Explore more news in this category.'}
                    </p>
                    <div className="flex items-center space-x-2 text-blue-200 group-hover:text-blue-100 transition-colors">
                      <span className="font-medium">Explore More</span>
                      <Grid3X3 className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}

        {/* News Articles Section */}
        {selectedCategory && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-16"
          >
            <div className="flex items-center space-x-4 mb-8">
              <div className="w-1 h-8 bg-gradient-to-b from-blue-600 to-purple-600 rounded-full"></div>
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">
                News in "{selectedCategory.name}"
              </h2>
            </div>
            
            {isLoadingNews ? (
              <div className="flex items-center justify-center min-h-[200px]">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                  <div className="text-xl text-gray-600">Loading news...</div>
                </div>
              </div>
            ) : newsArticles && newsArticles.length > 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8"
              >
                {newsArticles.map((news, index) => (
                  <NewsCard
                    key={news._id || news.id || index}
                    article={news}
                    index={index}
                    onSave={handleSaveNews}
                    showSaveButton={!!user}
                  />
                ))}
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-16"
              >
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Newspaper className="w-12 h-12 text-gray-400" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">No news found</h3>
                <p className="text-gray-600">No articles available for this category at the moment.</p>
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default CategoriesPage;
