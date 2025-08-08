from fastapi import APIRouter, HTTPException, Depends, status, Query
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from datetime import datetime, timedelta
from typing import Optional, List
from jose import JWTError, jwt
from passlib.context import CryptContext
from database.mongodb import get_database
from models.user import UserInDB, UserResponse, UserUpdate, RegisterResponse, UserCreate
from pydantic import BaseModel

router = APIRouter()

# Security settings
SECRET_KEY = "your-secret-key-here"  # Replace with your secure secret in production
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

# Password hashing setup (make sure bcrypt is pinned to version 4.0.1)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

async def get_user(username: str) -> Optional[UserInDB]:
    db = await get_database()
    user_dict = await db.users.find_one({"username": username})
    return UserInDB(**user_dict) if user_dict else None

async def authenticate_user(username: str, password: str) -> Optional[UserInDB]:
    user = await get_user(username)
    if user and verify_password(password, user.hashed_password):
        return user
    return None

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=15))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(token: str = Depends(oauth2_scheme)) -> UserInDB:
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if not username:
            raise credentials_exc
    except JWTError:
        raise credentials_exc
    user = await get_user(username)
    if not user:
        raise credentials_exc
    return user

async def get_current_active_user(current_user: UserInDB = Depends(get_current_user)) -> UserInDB:
    if current_user.disabled:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user

@router.post("/register", response_model=RegisterResponse)
async def register_user(user: UserCreate):
    db = await get_database()
    
    # Check if username or email is already registered
    if await db.users.find_one({"username": user.username}):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    if await db.users.find_one({"email": user.email}):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    # Create new user record
    user_dict = user.dict()
    user_dict["hashed_password"] = get_password_hash(user_dict.pop("password"))
    user_dict["created_at"] = datetime.utcnow()
    user_dict["updated_at"] = datetime.utcnow()
    
    result = await db.users.insert_one(user_dict)
    user_dict["id"] = str(result.inserted_id)
    
    # Create access token for immediate login
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    
    return {
        "user": UserResponse(**user_dict),
        "token": access_token,
        "token_type": "bearer"
    }


@router.post("/token")
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends()):
    user = await authenticate_user(form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = create_access_token(
        data={"sub": user.username},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    return {
        "user": UserResponse(
            id=str(user.id),
            username=user.username,
            email=user.email,
            name=user.name,
            country=user.country,
            created_at=user.created_at,
            updated_at=user.updated_at
        ),
        "token": access_token,
        "token_type": "bearer"
    }

@router.get("/users/me", response_model=UserResponse)
async def read_users_me(current_user: UserInDB = Depends(get_current_active_user)):
    return current_user

@router.put("/users/me", response_model=UserResponse)
async def update_user(user_update: UserUpdate, current_user: UserInDB = Depends(get_current_active_user)):
    db = await get_database()
    update_data = user_update.dict(exclude_unset=True)
    if "password" in update_data:
        update_data["hashed_password"] = get_password_hash(update_data.pop("password"))
    if "email" in update_data and await db.users.find_one({"email": update_data["email"]}):
        raise HTTPException(status_code=400, detail="Email already registered")
    update_data["updated_at"] = datetime.utcnow()
    await db.users.update_one({"username": current_user.username}, {"$set": update_data})
    return await get_user(current_user.username)

@router.post("/users/me/change-password")
async def change_password(
    current_password: str,
    new_password: str,
    current_user: UserInDB = Depends(get_current_active_user)
):
    db = await get_database()
    if not verify_password(current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Incorrect current password")
    await db.users.update_one(
        {"username": current_user.username},
        {"$set": {"hashed_password": get_password_hash(new_password), "updated_at": datetime.utcnow()}}
    )
    return {"detail": "Password updated successfully"}

# Saved Articles Endpoints
@router.get("/saved-articles")
async def get_saved_articles(
    current_user: UserInDB = Depends(get_current_active_user),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100)
):
    """Get user's saved articles with pagination"""
    try:
        db = await get_database()
        
        # Get user's saved article URLs
        user = await db.users.find_one({"username": current_user.username})
        saved_urls = user.get("saved", [])
        
        if not saved_urls:
            return {
                "articles": [],
                "total": 0,
                "page": page,
                "limit": limit,
                "total_pages": 0
            }
        
        # Calculate pagination
        skip = (page - 1) * limit
        total = len(saved_urls)
        total_pages = (total + limit - 1) // limit
        
        # Get paginated URLs
        paginated_urls = saved_urls[skip:skip + limit]
        
        # Fetch articles by URLs
        articles = []
        for url in paginated_urls:
            article = await db.news.find_one({"url": url})
            if article:
                articles.append(article)
        
        return {
            "articles": articles,
            "total": total,
            "page": page,
            "limit": limit,
            "total_pages": total_pages
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/saved-articles/{article_id}")
async def remove_saved_article(
    article_id: str,
    current_user: UserInDB = Depends(get_current_active_user)
):
    """Remove an article from user's saved list"""
    try:
        db = await get_database()
        
        # Find the article to get its URL
        article = await db.news.find_one({"_id": article_id})
        if not article:
            raise HTTPException(status_code=404, detail="Article not found")
        
        # Remove from user's saved list
        result = await db.users.update_one(
            {"username": current_user.username},
            {"$pull": {"saved": article["url"]}}
        )
        
        if result.modified_count == 0:
            raise HTTPException(status_code=404, detail="Article not found in saved list")
        
        # Decrement save count on article
        await db.news.update_one(
            {"_id": article_id},
            {"$inc": {"save_count": -1}}
        )
        
        return {"detail": "Article removed from saved list"}
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Health check endpoint for heartbeat service
@router.get("/health")
async def health_check():
    """Health check endpoint for heartbeat service"""
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "service": "insightsphere-api"
    }
