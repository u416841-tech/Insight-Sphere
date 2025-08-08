import spacy
import nltk
from typing import List, Dict, Any
from datetime import datetime
from database.mongodb import get_database
import asyncio
import logging
# Download required NLTK data
nltk.download('punkt')
nltk.download('averaged_perceptron_tagger')
nltk.download('wordnet')

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class NewsProcessor:
    def __init__(self):
        self.nlp = spacy.load("en_core_web_sm")
        self.categories = [
            "politics", "technology", "business", "sports",
            "entertainment", "health", "science", "world"
        ]

    async def get_categories(self) -> List[str]:
        """Get list of available news categories"""
        return self.categories

    def summarize_text(self, text: str, max_sentences: int = 3) -> str:
        """Create a concise extractive summary of the provided text.

        Uses a simple frequency-based scoring with spaCy tokenization and stop word filtering,
        then selects the top-scoring sentences while preserving original order.
        """
        if not text:
            return ""

        # Tokenize into sentences
        sentences: List[str] = nltk.sent_tokenize(text)
        if len(sentences) <= max_sentences:
            return " ".join(sentences)

        # Build word frequency (exclude stopwords and punctuation)
        doc = self.nlp(text)
        word_frequencies: Dict[str, float] = {}
        for token in doc:
            if token.is_stop or token.is_punct or token.is_space:
                continue
            lemma = token.lemma_.lower().strip()
            if not lemma:
                continue
            word_frequencies[lemma] = word_frequencies.get(lemma, 0) + 1.0

        if not word_frequencies:
            return " ".join(sentences[:max_sentences])

        # Normalize frequencies
        max_freq = max(word_frequencies.values())
        for word in list(word_frequencies.keys()):
            word_frequencies[word] = word_frequencies[word] / max_freq

        # Score sentences
        sentence_scores: Dict[int, float] = {}
        for idx, sent in enumerate(sentences):
            sent_doc = self.nlp(sent)
            score = 0.0
            for token in sent_doc:
                lemma = token.lemma_.lower().strip()
                score += word_frequencies.get(lemma, 0.0)
            # Slightly penalize overly long sentences
            length_penalty = max(1.0, len(sent.split()) / 25.0)
            sentence_scores[idx] = score / length_penalty

        # Select top sentences by score but keep original order
        top_indices = sorted(sorted(sentence_scores, key=sentence_scores.get, reverse=True)[:max_sentences])
        summary_sentences = [sentences[i] for i in top_indices]
        return " ".join(summary_sentences)

    def extract_entities(self, text: str) -> List[Dict[str, str]]:
        """Extract named entities from text"""
        doc = self.nlp(text)
        entities = []
        for ent in doc.ents:
            entities.append({
                "text": ent.text,
                "label": ent.label_,
                "start": ent.start_char,
                "end": ent.end_char
            })
        return entities

    def categorize_article(self, title: str, description: str) -> str:
        """Categorize article based on its content"""
        # Combine title and description for better categorization
        text = f"{title} {description}".lower()
        
        # Simple keyword-based categorization
        category_keywords = {
            "politics": ["politics", "government", "election", "president", "congress"],
            "technology": ["technology", "tech", "software", "digital", "computer"],
            "business": ["business", "economy", "market", "stock", "finance"],
            "sports": ["sports", "game", "team", "player", "championship"],
            "entertainment": ["entertainment", "movie", "music", "celebrity", "show"],
            "health": ["health", "medical", "disease", "hospital", "doctor"],
            "science": ["science", "research", "study", "scientist", "discovery"],
            "world": ["world", "international", "global", "foreign", "country"]
        }

        # Count keyword matches for each category
        category_scores = {category: 0 for category in self.categories}
        for category, keywords in category_keywords.items():
            for keyword in keywords:
                if keyword in text:
                    category_scores[category] += 1

        # Return category with highest score, default to "world" if no matches
        max_category = max(category_scores.items(), key=lambda x: x[1])
        return max_category[0] if max_category[1] > 0 else "world"

    def analyze_sentiment(self, text: str) -> Dict[str, float]:
        """Perform basic sentiment analysis"""
        doc = self.nlp(text)
        
        # Simple sentiment analysis based on positive/negative word lists
        positive_words = {"good", "great", "excellent", "positive", "success", "win"}
        negative_words = {"bad", "terrible", "negative", "failure", "loss", "problem"}
        
        positive_count = sum(1 for token in doc if token.text.lower() in positive_words)
        negative_count = sum(1 for token in doc if token.text.lower() in negative_words)
        total_count = positive_count + negative_count
        
        if total_count == 0:
            return {"positive": 0.5, "negative": 0.5, "neutral": 1.0}
        
        positive_score = positive_count / total_count
        negative_score = negative_count / total_count
        neutral_score = 1 - (positive_score + negative_score)
        
        return {
            "positive": positive_score,
            "negative": negative_score,
            "neutral": neutral_score
        }

    async def process_article(self, article: Dict[str, Any]) -> Dict[str, Any]:
        """Process a single article with all analysis methods"""
        # Combine title and description for analysis
        text = f"{article['title']} {article.get('description', '')}"
        
        # Perform analysis
        entities = self.extract_entities(text)
        category = self.categorize_article(article['title'], article.get('description', ''))
        sentiment = self.analyze_sentiment(text)
        
        # Update article with analysis results
        article.update({
            "entities": entities,
            "category": category,
            "sentiment": sentiment,
            "processed_at": datetime.now()
        })
        
        return article

    async def process_all_articles(self):
        """Process all unprocessed articles in the database"""
        db = await get_database()
        unprocessed = await db.news.find({"processed_at": None}).to_list(length=None)
        logger.info(f"Found {len(unprocessed)} unprocessed articles.")
        for article in unprocessed:
            try:
                processed_article = await self.process_article(article)
                await db.news.update_one(
                    {"_id": article["_id"]},
                    {"$set": {
                        "entities": processed_article["entities"],
                        "category": processed_article["category"],
                        "sentiment": processed_article["sentiment"],
                        "processed_at": processed_article["processed_at"]
                    }}
                )
                logger.info(f"Processed article: {article.get('title', 'Unknown')}")
            except Exception as e:
                logger.error(f"Error processing article {article.get('title', 'Unknown')}: {e}")


    async def start_processing_loop(self, interval: int = 300):
        logger.info("News processing loop started successfully.")
        while True:
            try:
                await self.process_all_articles()
            except Exception as e:
                logger.error(f"Error in processing loop: {e}")
            await asyncio.sleep(interval)

    

