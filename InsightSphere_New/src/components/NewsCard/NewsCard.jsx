import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, ExternalLink, FileText, Clock, User } from 'lucide-react';
import { cleanHtmlTags, truncateText, getTimeAgo } from '../../utils/textUtils';
import SummaryModal from '../SummaryModal/SummaryModal';

const NewsCard = ({ article, index, onSave, onViewSummary, showSaveButton = true }) => {
  const [isImageError, setIsImageError] = useState(false);
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [summary, setSummary] = useState('');

  const handleImageError = () => {
    setIsImageError(true);
  };

  const handleViewSummary = async () => {
    if (onViewSummary) {
      await onViewSummary(article);
    } else {
      // Default implementation
      try {
        const { summary } = await import('../../services/api').then(m => m.newsApi.getSummary({ 
          url: article.url, 
          articleId: article.id || article._id 
        }));
        setSummary(summary);
        setIsSummaryModalOpen(true);
      } catch (error) {
        console.error('Failed to fetch summary:', error);
      }
    }
  };

  const handleSave = async () => {
    if (onSave) {
      await onSave(article);
    }
  };

  const imageUrl = article.urlToImage || article.image_url;
  const cleanedDescription = cleanHtmlTags(article.description);
  const truncatedDescription = truncateText(cleanedDescription, 120);

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.1 }}
        whileHover={{ y: -5 }}
        className="group bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300 overflow-hidden border border-gray-100"
      >
        {/* Image Section */}
        <div className="relative h-48 overflow-hidden">
          {imageUrl && !isImageError ? (
            <img
              src={imageUrl}
              alt={article.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              onError={handleImageError}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-blue-100 to-purple-100 flex items-center justify-center">
              <FileText className="w-12 h-12 text-gray-400" />
            </div>
          )}
          
          {/* Category Badge */}
          {article.category && (
            <div className="absolute top-3 left-3">
              <span className="px-3 py-1 bg-blue-600 text-white text-xs font-medium rounded-full">
                {article.category}
              </span>
            </div>
          )}

          {/* Save Button Overlay */}
          {showSaveButton && (
            <button
              onClick={handleSave}
              className="absolute top-3 right-3 p-2 bg-white/90 hover:bg-white rounded-full shadow-lg transition-all duration-200 group-hover:scale-110"
            >
              <Bookmark className="w-4 h-4 text-gray-600" />
            </button>
          )}
        </div>

        {/* Content Section */}
        <div className="p-6">
          {/* Title */}
          <h3 className="text-lg font-bold text-gray-900 mb-3 line-clamp-2 group-hover:text-blue-600 transition-colors">
            {article.title}
          </h3>

          {/* Description */}
          <p className="text-gray-600 text-sm mb-4 line-clamp-3 leading-relaxed">
            {truncatedDescription}
          </p>

          {/* Meta Information */}
          <div className="flex items-center justify-between text-xs text-gray-500 mb-4">
            <div className="flex items-center space-x-2">
              <Clock className="w-3 h-3" />
              <span>{getTimeAgo(article.published_at)}</span>
            </div>
            <div className="flex items-center space-x-2">
              <User className="w-3 h-3" />
              <span>{article.source?.name || article.source || 'Unknown'}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => window.open(article.url, '_blank')}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-lg text-sm font-medium transition-colors flex items-center justify-center space-x-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Read More</span>
            </button>
            
            <button
              onClick={handleViewSummary}
              className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-2 px-4 rounded-lg text-sm font-medium transition-colors flex items-center justify-center space-x-2"
            >
              <FileText className="w-4 h-4" />
              <span>Summary</span>
            </button>
          </div>
        </div>
      </motion.div>

      {/* Summary Modal */}
      <SummaryModal
        isOpen={isSummaryModalOpen}
        onClose={() => setIsSummaryModalOpen(false)}
        summary={summary}
        title={article.title}
      />
    </>
  );
};

export default NewsCard;
