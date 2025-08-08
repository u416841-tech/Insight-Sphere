from fastapi import APIRouter, HTTPException, Query, Depends
from typing import List, Optional
from datetime import datetime, timedelta
from services.news_collector import NewsCollector
from services.news_processor import NewsProcessor
from models.news import NewsArticle, NewsResponse
from database.mongodb import get_database
import logging
from .auth import get_current_active_user
from pydantic import BaseModel
from bson import ObjectId

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter()
news_collector = NewsCollector()
news_processor = NewsProcessor()

class SaveRequest(BaseModel):
    articleId: Optional[str] = None
    url: Optional[str] = None

@router.get("/latest", response_model=List[NewsArticle])
async def get_latest_news(
    limit: int = Query(30, ge=1, le=100),
    page: int = Query(1, ge=1),
    category: Optional[str] = None,
    source: Optional[str] = None
):
    """Get latest news articles with optional filtering and pagination"""
    try:
        logger.info(f"Fetching latest news (limit: {limit}, page: {page}, category: {category}, source: {source})")
        db = await get_database()
        query = {}
        if category:
            query["category"] = category
        if source:
            query["source"] = source

        # Add logging for query
        logger.info(f"Executing query: {query}")
        
        # Calculate skip for pagination
        skip = (page - 1) * limit
        
        articles = await db.news.find(query).sort("published_at", -1).skip(skip).limit(limit).to_list(length=limit)
        
        # Log the number of articles found
        logger.info(f"Found {len(articles)} articles")
        
        if not articles:
            logger.warning("No articles found in database")
            # Trigger a news collection if no articles are found
            await news_collector.collect_news()
            # Try fetching again
            articles = await db.news.find(query).sort("published_at", -1).skip(skip).limit(limit).to_list(length=limit)
            logger.info(f"After collection: found {len(articles)} articles")
        
        return articles
    except Exception as e:
        logger.error(f"Error fetching latest news: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/search", response_model=List[NewsArticle])
async def search_news(
    query: str,
    limit: int = Query(30, ge=1, le=100),
    page: int = Query(1, ge=1),
    from_date: Optional[datetime] = None,
    to_date: Optional[datetime] = None
):
    """Search news articles by keyword with pagination"""
    try:
        logger.info(f"Searching news with query: {query}")
        db = await get_database()
        search_query = {
            "$text": {"$search": query}
        }
        if from_date or to_date:
            search_query["published_at"] = {}
            if from_date:
                search_query["published_at"]["$gte"] = from_date
            if to_date:
                search_query["published_at"]["$lte"] = to_date

        # Calculate skip for pagination
        skip = (page - 1) * limit

        articles = await db.news.find(search_query).sort("published_at", -1).skip(skip).limit(limit).to_list(length=limit)
        logger.info(f"Found {len(articles)} articles matching search query")
        return articles
    except Exception as e:
        logger.error(f"Error searching news: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/sources")
async def get_news_sources():
    """Get list of available news sources"""
    try:
        logger.info("Fetching available news sources")
        sources = await news_collector.get_available_sources()
        logger.info(f"Found {len(sources)} sources")
        return sources
    except Exception as e:
        logger.error(f"Error fetching news sources: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/categories")
async def get_news_categories():
    """Get list of news categories"""
    try:
        logger.info("Fetching news categories")
        categories = await news_processor.get_categories()
        logger.info(f"Found {len(categories)} categories")
        return categories
    except Exception as e:
        logger.error(f"Error fetching news categories: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e)) 
    
@router.get("/category/{category}", response_model=List[NewsArticle])
async def get_news_by_category(
    category: str,
    limit: int = Query(30, ge=1, le=100),
    page: int = Query(1, ge=1)
):
    """Get news articles by category with pagination"""
    try:
        logger.info(f"Fetching news for category: {category}")
        articles = await news_collector.get_news_by_category(category)
        
        # Apply pagination
        skip = (page - 1) * limit
        if articles and len(articles) > skip:
            articles = articles[skip:skip + limit]
        else:
            articles = []
            
        logger.info(f"Found {len(articles)} articles in category '{category}'")
        return articles
    except Exception as e:
        logger.error(f"Error fetching news by category: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/save")
async def save_article(payload: SaveRequest, current_user=Depends(get_current_active_user)):
    """Save (bookmark) an article for the current user by `articleId` or `url`."""
    try:
        articleId = payload.articleId
        url = payload.url
        if not articleId and not url:
            raise HTTPException(status_code=400, detail="articleId or url is required")

        db = await get_database()

        # Resolve the article by id or url
        article_query = {"_id": ObjectId(articleId)} if articleId else {"url": url}
        article = await db.news.find_one(article_query)
        if not article:
            raise HTTPException(status_code=404, detail="Article not found")

        # Upsert the saved record on the user
        await db.users.update_one(
            {"username": current_user.username},
            {
                "$addToSet": {"saved": article["url"]}
            },
            upsert=False,
        )

        # Increment save_count on article for sorting
        await db.news.update_one({"_id": article["_id"]}, {"$inc": {"save_count": 1}})

        return {"detail": "Article saved"}
    except HTTPException:
        raise
    except Exception as e:
        logging.exception("Error saving article")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/summary")
async def summarize_article(articleId: Optional[str] = None, url: Optional[str] = None):
    """Return a short summary for an article by id or url."""
    try:
        if not articleId and not url:
            raise HTTPException(status_code=400, detail="articleId or url is required")

        db = await get_database()
        article_query = {"_id": ObjectId(articleId)} if articleId else {"url": url}
        article = await db.news.find_one(article_query)
        if not article:
            raise HTTPException(status_code=404, detail="Article not found")

        # Prefer content; fall back to description+title
        text = (article.get("content") or "").strip()
        if not text:
            text = f"{article.get('title','')} {article.get('description','')}".strip()

        summary = news_processor.summarize_text(text, max_sentences=3)
        return {"summary": summary}
    except HTTPException:
        raise
    except Exception as e:
        logging.exception("Error summarizing article")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/trending", response_model=List[NewsArticle])
async def get_trending_news(
    limit: int = Query(30, ge=1, le=100),
    page: int = Query(1, ge=1)
):
    """Get news sorted by number of saves (descending), then recency with pagination."""
    try:
        db = await get_database()
        
        # Calculate skip for pagination
        skip = (page - 1) * limit
        
        cursor = db.news.find({}).sort([("save_count", -1), ("published_at", -1)]).skip(skip).limit(limit)
        articles = await cursor.to_list(length=limit)
        return articles
    except Exception as e:
        logging.exception("Error fetching trending news")
        raise HTTPException(status_code=500, detail=str(e))