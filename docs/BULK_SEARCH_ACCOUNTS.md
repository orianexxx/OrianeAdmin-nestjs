# Bulk Search Accounts Feature

## Overview

The Bulk Search Accounts feature allows you to search for Instagram accounts across multiple keywords asynchronously. This system is designed to handle hundreds of keywords and potentially millions of results efficiently.

## Process Flow

1. **Submit Keywords**: Send a list of keywords (e.g., fashion, food, tennis, meme, news) to start the bulk search
2. **Async Processing**: The system processes each keyword using Hiker API's `search_accounts_v2` call
3. **Filtering**: Results are filtered based on:
   - Account is not private
   - Has >10K followers (configurable)
   - Has media content (proxy for recent activity)
4. **CSV Generation**: Filtered results are compiled into a CSV file with keyword tags
5. **Download**: CSV file is uploaded to S3 and made available for download

## API Endpoints

### 1. Start Bulk Search

```http
POST /search-accounts/instagram/bulk-search
```

**Request Body:**

```json
{
  "keywords": ["fashion", "food", "tennis", "meme", "news"],
  "resultsPerKeyword": 100,
  "minFollowerCount": 10000
}
```

**Response:**

```json
{
  "searchAccountsId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "pending",
  "totalKeywords": 5,
  "estimatedTimeMinutes": 15,
  "message": "Bulk search job started successfully"
}
```

### 2. Check Job Status

```http
GET /search-accounts/instagram/job/{searchAccountsId}/status
```

**Response:**

```json
{
  "searchAccountsId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "processing",
  "createdAt": "2024-01-15T10:00:00Z",
  "startedAt": "2024-01-15T10:01:00Z",
  "totalKeywords": 5,
  "processedKeywords": 3,
  "totalFoundAccounts": 1500,
  "filteredAccounts": 243,
  "progressPercentage": 60,
  "estimatedTimeRemainingMinutes": 8
}
```

### 3. Download Results

```http
GET /search-accounts/instagram/job/{searchAccountsId}/download
```

**Response:**

```json
{
  "downloadUrl": "https://s3.amazonaws.com/bucket/search-accounts-{jobId}-{timestamp}.csv",
  "message": "CSV file is ready for download"
}
```

## Job Status Values

- `pending`: Job has been created and queued
- `processing`: Job is currently running
- `completed`: Job finished successfully
- `failed`: Job encountered an error

## CSV Output Format

The generated CSV includes the following columns:

- Keyword
- Username
- User ID
- Full Name
- Follower Count
- Following Count
- Media Count
- Is Verified
- Is Business
- Category
- Biography
- External URL

## Environment Variables Required

```bash
# Redis (for Bull queue)
REDIS_HOST=localhost
REDIS_PORT=6379

# AWS S3 (for CSV file storage)
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_REGION=us-east-1

# Hiker API
HIKER_API_URL=https://api.hiker.com
HIKER_API_KEY=your_hiker_api_key

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=password
DB_NAME=oriane_db
```

## Database Migration

Run the migration to create the required tables:

```sql
-- Execute migrations/create-search-account-tables.sql
```

## Usage Examples

### Example 1: Basic Usage

```bash
# Start bulk search
curl -X POST "http://localhost:3000/search-accounts/instagram/bulk-search" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "keywords": ["fashion", "beauty", "fitness", "travel", "food"],
    "resultsPerKeyword": 100,
    "minFollowerCount": 10000
  }'

# Check status (use the returned searchAccountsId)
curl -X GET "http://localhost:3000/search-accounts/instagram/job/YOUR_JOB_ID/status" \
  -H "Authorization: Bearer YOUR_TOKEN"

# Download results when completed
curl -X GET "http://localhost:3000/search-accounts/instagram/job/YOUR_JOB_ID/download" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Example 2: Large Scale Search

```bash
# For growing watchlist to 1M accounts, use more keywords
curl -X POST "http://localhost:3000/search-accounts/instagram/bulk-search" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "keywords": [
      "fashion", "beauty", "makeup", "skincare", "style",
      "food", "cooking", "recipe", "chef", "restaurant",
      "fitness", "gym", "workout", "yoga", "running",
      "travel", "adventure", "photography", "landscape",
      "music", "art", "design", "creative", "artist",
      "technology", "gaming", "coding", "startup",
      "lifestyle", "wellness", "motivation", "quotes",
      "sports", "football", "basketball", "tennis",
      "entertainment", "comedy", "movies", "tv"
    ],
    "resultsPerKeyword": 100,
    "minFollowerCount": 10000
  }'
```

## Performance Considerations

- **Rate Limiting**: The system includes delays between API calls to respect Hiker API limits
- **Retry Logic**: Failed requests are retried up to 3 times with exponential backoff
- **Memory Management**: Results are streamed to CSV to avoid memory issues
- **Scaling**: Bull queue can be scaled horizontally with multiple worker processes

## Monitoring

- Check Bull queue dashboard for job monitoring
- Monitor database for job progress and results
- Check S3 bucket for generated CSV files
- Review application logs for any errors

## Integration with Existing Workflow

After downloading the CSV:

1. Yuri reviews the results
2. Adds accounts to the watched handles system
3. Associates keywords as tags for themed watchlists
4. System checks for existing handles and updates tags accordingly

This feature enables efficient growth of the Instagram watchlist while maintaining quality through automated filtering and keyword-based organization.
