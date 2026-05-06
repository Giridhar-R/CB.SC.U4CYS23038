# Campus Notifications Microservice — System Design Document



---

# Stage 1

## Overview
The notification platform needs to handle three types of campus updates: **Placements**, **Events**, and **Results**. Students should be able to view their notifications in real-time when they're logged in.


## Core Actions
Core actions that the platform should support :

1  View all notifications , Student opens the notification panel and sees everything.
2  View unread notifications , Show only the ones they haven't seen yet.
3  Read a single notification , Student clicks on one to see the full details.
4  Mark as read after viewing 
5  Mark all as read 
6  Filter by type 
7  Get notification count
8  Create notification admin 

## Notification JSON Schema
```json
{
  "ID": "d146095a-0d86-4a34-9e69-3900a14576bc",
  "Type": "Result",
  "Message": "mid-sem",
  "Timestamp": "2026-04-22 17:51:30",
  "studentID": 1042,
  "isRead": false
}
```

Field descriptions:
`ID` - UUID (string)  Yes  Unique identifier for each notification 
 `Type` - Enum string  Yes  One of: `"Placement"`, `"Event"`, `"Result"` 
 `Message` - The notification content 
 `Timestamp` -  When the notification was created (format: `YYYY-MM-DD HH:mm:ss`) 
`studentID` - Which student this notification belongs to 
 `isRead` - Whether the student has seen this notification 

## REST API Endpoints

### 1. Get All Notifications for a Student

```
GET /api/notifications?studentID=1042
```

Request Headers:
```
Authorization: using <jwt_token>
Content-Type: application/json
```

Query Parameters:


 `studentID`  The student's ID 
 `type`  Filter by notification type 
 `isRead`  Filter by read/unread status 
 `page`   Page number for pagination (default: 1) 
 `limit`   Results per page (default: 20) 

Response (200 OK):
```json
{
  "success": true,
  "count": 15,
  "page": 1,
  "totalPages": 1,
  "notifications": [
    {
      "ID": "d146095a-0d86-4a34-9e69-3900a14576bc",
      "Type": "Placement",
      "Message": "ABC is visiting campus on May 10th",
      "Timestamp": "2026-04-22 17:51:30",
      "isRead": false
    }
  ]
}
```

### 2. Get Unread Notifications

```
GET /api/notifications?studentID=1042&isRead=false
```

Response (200 OK):
```json
{
  "success": true,
  "count": 5,
  "notifications": [...]
}
```

### 3. Get Unread Count (for the badge)

```
GET /api/notifications/count?studentID=1042
```

Response (200 OK):
```json
{
  "success": true,
  "unreadCount": 5
}
```

### 4. Mark a Single Notification as Read

```
PATCH /api/notifications/:id/read
```

Request Body:
```json
{
  "studentID": 1042
}
```
Response (200 OK):
```json
{
  "success": true,
  "message": "Notification marked as read",
  "notification": {
    "ID": "d146095a-0d86-4a34-9e69-3900a14576bc",
    "isRead": true
  }
}
```

### 5. Mark All Notifications as Read

```
PATCH /api/notifications/read-all
```

Request Body:
```json
{
  "studentID": 1042
}
```

Response (200 OK):
```json
{
  "success": true,
  "message": "All notifications marked as read",
  "updatedCount": 5
}
```

### 6. Create a Notification (Admin)

```
POST /api/notifications
```

Request Headers:
```
Authorization: using <admin_jwt_token>
Content-Type: application/json
```

Request Body:
```json
{
  "Type": "Placement",
  "Message": "XYZ is hiring — apply before May 15th",
  "studentIDs": [1042, 1043, 1044],
  "sendEmail": true
}
```

Response (201 Created):
```json
{
  "success": true,
  "message": "Notification created and delivered",
  "notificationID": "abc123-def456",
  "deliveredTo": 3
}
```

### Error Responses

```json
{
  "success": false,
  "error": "Unauthorized",
  "message": "Invalid or expired token"
}
```


 400 - Bad request — missing or invalid parameters 
 401 - Unauthorized — missing or invalid JWT token 
 404 - Notification not found 
 500 - Internal server error 

## Real-Time Notification Mechanism

For real-time updates (so students see new notifications without refreshing), I used **WebSockets via Socket.IO**. Here's why:

- HTTP polling - wastes bandwidth
- WebSockets - low latency 

Working:

1. When a student logs in, it opens a WebSocket connection
2. server maps their `studentID` to their socket connection
3. When a new notification is created, the server pushes it directly to the right student(s)
4. The front-end updates the notification panel and badge count instantly



---

# Stage 2

## Choosing the Right Database

 I have used **PostgreSQL** as the primary database. Here's my reasoning:

Some factors i took into consideration:
 Data structure - Notifications have a clear, fixed schema.
 Querying -  handled by SQL.
 Joins - using SQL joins is easy.


## Database Schema

### `students` Table

```sql
CREATE TABLE students (
    studentID       SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    email           VARCHAR(150) UNIQUE NOT NULL,
    department      VARCHAR(50),
    createdAt       TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### `notifications` Table

```sql
CREATE TABLE notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    studentID       INTEGER NOT NULL REFERENCES students(studentID),
    notificationType VARCHAR(20) NOT NULL CHECK (notificationType IN ('Placement', 'Event', 'Result')),
    message         TEXT NOT NULL,
    isRead          BOOLEAN DEFAULT FALSE,
    createdAt       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    readAt          TIMESTAMP NULL
);
```

### Indexes 

```sql
-- For showing unread notifications for a student sorted by date - Descending
CREATE INDEX idx_student_unread ON notifications(studentID, isRead, createdAt DESC);

-- For filtering by type
CREATE INDEX idx_student_type ON notifications(studentID, notificationType);
```

## Potential Problems as Data Grows

When the table goes from a few thousand rows to millions, here's what's going to hurt:

### Problem 1: Slow Queries on Large Tables
-  Full table scans on 5 million rows take forever
- Solution: Proper indexing (covered above) and query optimization
### Problem 2: Storage Costs
- Old notifications from years ago are still sitting in the main table, slowing everything down
- Solution:  archive old data to cold storage by partioning table using `createdAt`.
### Problem 3: Possible Write Contention
-  When trying to push high number of notifications at once, may cause bottleneck.
- Solution: Using like batch insert with a message queue

## SQL Queries for Each API Endpoint

### Fetch all notifications for a student (with pagination)

```sql
SELECT id, notificationType AS "Type", message AS "Message",
       isRead, createdAt AS "Timestamp"
FROM notifications
WHERE studentID = $1
ORDER BY createdAt DESC
LIMIT $2 OFFSET $3;
```

### Fetch only unread notifications

```sql
SELECT id, notificationType AS "Type", message AS "Message",
       createdAt AS "Timestamp"
FROM notifications
WHERE studentID = $1 AND isRead = false
ORDER BY createdAt DESC;
```

### Get unread count

```sql
SELECT COUNT(*) AS "unreadCount"
FROM notifications
WHERE studentID = $1 AND isRead = false;
```

### Mark single notification as read

```sql
UPDATE notifications
SET isRead = true, readAt = CURRENT_TIMESTAMP
WHERE id = $1 AND studentID = $2;
```

### Mark all as read

```sql
UPDATE notifications
SET isRead = true, readAt = CURRENT_TIMESTAMP
WHERE studentID = $1 AND isRead = false;
```

### Create a new notification

```sql
INSERT INTO notifications (studentID, notificationType, message)
VALUES ($1, $2, $3)
RETURNING id, notificationType, message, createdAt;
```

### Filter by type

```sql
SELECT id, notificationType AS "Type", message AS "Message",
       isRead, createdAt AS "Timestamp"
FROM notifications
WHERE studentID = $1 AND notificationType = $2
ORDER BY createdAt DESC
LIMIT $3 OFFSET $4;
```

---

# Stage 3

## Analyzing the Slow Query

The previous developer wrote this query to fetch unread notifications:

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

### Accuracy:

the query is logically correct — it finds all unread notifications for student 1042 and sorts them newest first.

### Slow:

The problem is how PostgreSQL has to go about finding the answer. With 50,000 students and 5,000,000 notifications:

1. SELECT * fetches every column 
2. without a proper index on `(studentID, isRead, createdAt)`
3. No pagination —  The frontend probably only shows 20 at a time even if the student has more unread notifications

### Proposed Change

```sql

SELECT id, notificationType, message, createdAt
FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC
LIMIT 20 OFFSET 0;
```

Changes made:
- Replaced `SELECT *` with specific columns (less data transferred)
- Added `LIMIT` and `OFFSET` for pagination
- Relies on the composite index created in Stage 2

Likely computation cost:
- Before (no index): Sequential scan → O(n) 
- After (with index): Index scan → O(log n) for the lookup, then a quick sequential read of matching rows. 

## Should We Add Indexes on Every Column?

The other developer's suggestion to "add indexes on every column just to be safe" is well-intentioned but I don't find it to be a good idea because:

 Slower writes - Every `INSERT`, `UPDATE`, and `DELETE` has to update every index, causing overhead 
 Wasted disk space - Each index takes up storage.
 Unused indexes -Eg. An index on `message` (a text column) is almost never useful for our query patterns.

What to be done instead: Index only the columns we actually filter and sort by. 

```sql
-- unread notifications per student, sorted by date
CREATE INDEX idx_student_unread ON notifications(studentID, isRead, createdAt DESC);

-- For type-based filtering
CREATE INDEX idx_student_type ON notifications(studentID, notificationType);

-- only index unread notifications 
CREATE INDEX idx_unread_only ON notifications(studentID, createdAt DESC)
WHERE isRead = false;
```

## Query: Placement Notifications in the Last 7 Days

```sql
SELECT s.studentID, s.name, s.email,
       n.id AS notificationID, n.message, n.createdAt
FROM notifications n
JOIN students s ON s.studentID = n.studentID
WHERE n.notificationType = 'Placement'
  AND n.createdAt >= NOW() - INTERVAL '7 days'
ORDER BY n.createdAt DESC;
```

This gives all students who received a Placement notification in the last 7 days, along with the details.

---

# Stage 4

## The Problem

every time a student opens a page, we hit the database to fetch their notifications. With 50,000 students, that means the DB is getting hammered — especially during peak hours (placement season, result announcements).

This leads to:
- Slow page loads 
- High database CPU usage
- Potential timeouts due to traffic.

## My Recommended Solution: Multi-Layer Caching

Instead of going to the DB on every request, introducing a Redis cache so that it offloads the DB to an extent.


### Strategy 1: Cache Unread Notifications in Redis

Working:
- When a student's notifications are first fetched, store them in Redis with a key like `notifications:unread:1042`
- Set a TTL (time-to-live) 
- On subsequent page loads within that window, use Redis
- When a notification is marked as read, delete that student's cache entry

Trade-offs:

Dramatically reduces DB load - Data can be up to 60 seconds stale 
Sub-millisecond response times from Redis - Extra infrastructure to manage (Redis server) 
Easy to implement - Cache invalidation is tricky 

### Strategy 2: Cache the Unread Count Separately

The notification badge count gets fetched on every page, even pages that don't show the notification panel. Cache this separately:

```
Key: notifications:count:1042
Value: 5
TTL: 30 seconds
```

Trade-offs:

Eliminates the most frequent DB query - Count might be off by 1-2 for a few seconds -
negligible memory usage - Need to invalidate when new notifications arrive -


### Strategy 3: Pagination Everywhere

Never return ALL notifications in a single response. Always paginate.

Trade-offs:

Consistent response times regardless of how many notifications exist - Frontend needs to implement infinite scroll or page buttons 
Less memory used on the server per request - Slightly more complex API contract 

### What I'd Do 

1. Add the composite index from Stage 3 
2. Add Redis caching for unread counts 
3. Enable connection pooling
4. Paginate all endpoints 
5. Cache full notification lists with short TTL

---

# Stage 5

## Analyzing the Current Implementation

The pseudocode given:

```
function notify_all(student_ids: array, message: string):
    for student_id in student_ids:
        send_email(student_id, message)    # calls Email API
        save_to_db(student_id, message)    # DB insert
        push_to_app(student_id, message)   # WebSocket push
```

### Problem

This implementation has several serious problems:

1. It's synchronous and sequential


2. One failure kills everything
 Because everything is in a single loop with no error handling, those 200 students got no email, and depending on where it crashed, they might not have gotten the DB record or WebSocket push either.

3. No way to retry failures
Once the loop moves past a student, there's no mechanism to go back and retry the ones that failed.

4. All three operations are tightly coupled
 If the email API is slow, it slows down DB writes and WebSocket pushes too.

5. The DB and email are mixed together
If the email fails after the DB insert, we have an inconsistent state — the student has a DB record but no email. If the email succeeds but DB fails, the student got an email but has no record.

## Should DB Save and Email Happen Together?

No. They should be decoupled:

- The DB save is fast and reliable 
- The email is slow and unreliable (~100-500ms). calling an external API that could be down, rate-limited, or slow.

If we tie them together, the slow/unreliable part (email) drags down the fast/reliable part (DB). Instead:

1. Save to DB first — 
2. Queue the email for async delivery — 

## Redesigned Solution

### Architecture

```
HR clicks "Notify All"
        ↓
   Express API
        ↓
  ┌─────────────────────┐
  │  1. Batch INSERT     │  
  │     into PostgreSQL  │
  └─────────────────────┘
        ↓
  ┌─────────────────────┐
  │  2. Publish to       │  
  │     Message Queue    │
  │     (Redis/RabbitMQ) │
  └─────────────────────┘
        ↓                  ↓
  ┌──────────┐     ┌──────────────┐
  │ Email    │     │  WebSocket   │
  │ Worker   │     │  Worker      │
  │ (async)  │     │  (async)     │
  └──────────┘     └──────────────┘
```

### Revised Pseudocode

```
// --- Main API handler (runs when HR clicks "Notify All") ---
function notify_all(student_ids: array, message: string):

    // Step 1: Batch insert all notifications into the DB at once
    // This is a single SQL statement, not 50,000 individual inserts
    notification_records = batch_insert_to_db(student_ids, message)

    // Step 2: Queue async jobs for email and push notifications
    // These go to a message queue — the API returns immediately
    for record in notification_records:
        email_queue.publish({
            studentID: record.studentID,
            message: record.message,
            notificationID: record.id,
            retryCount: 0,
            maxRetries: 3
        })

        websocket_queue.publish({
            studentID: record.studentID,
            notification: record
        })

    // Step 3: Return success to the HR person immediately
    // Don't make them wait for 50,000 emails to send
    return { success: true, queued: student_ids.length }


// --- Email Worker (runs in the background) ---
function email_worker(job):
    try:
        send_email(job.studentID, job.message)
        mark_email_sent(job.notificationID)
    catch error:
        if job.retryCount < job.maxRetries:
            // Put it back on the queue with incremented retry count
            // Use exponential backoff: wait 2^retryCount seconds
            delay = 2 ^ job.retryCount
            email_queue.publish_with_delay(job, delay)
            job.retryCount += 1
        else:
            // After 3 retries, log it to a dead-letter queue for manual review
            dead_letter_queue.publish(job)
            log_failure(job.studentID, error)


// --- WebSocket Worker (runs in the background) ---
function websocket_worker(job):
    if student_is_online(job.studentID):
        push_to_app(job.studentID, job.notification)
    // If they're offline, no worries — they'll see it when they log in
    // because it's already saved in the DB from Step 1


// --- Helper: Batch insert using a single SQL statement ---
function batch_insert_to_db(student_ids, message):
    // Generate the VALUES clause for all students at once
    values = student_ids.map(id => (id, 'Placement', message, NOW()))

    query = "INSERT INTO notifications (studentID, notificationType, message, createdAt)
             VALUES " + values.join(", ")
             + " RETURNING *"

    return db.execute(query)
```

### Why This Design Is Better

Sequential processing (83 min) -  async workers handle the rest in parallel 
One failure kills everything - Each email is a separate job — if one fails, others continue 
No retry mechanism - Workers retry up to 3 times with exponential backoff 
Tightly coupled operations - DB, email, and WebSocket are independent pipelines 


### Handling the 200 Email Failures

With the new design:
1. Each email is its own job on the queue
2. If an email fails, the worker retries it 3 times with exponential backoff (wait 1s, 2s, 4s)
3. If all retries fail, it lands in a dead-letter queue
4. An admin can review the dead-letter queue and manually trigger re-sends
5. Most importantly, the DB record and WebSocket push are not affected by email failures

---

# Stage 6

## Approach

The Priority Inbox rankings notifications using a weighted scoring system. Each notification gets a score based on two factors:

### 1. Type Weight (Primary Factor)


Placement - 3- Time-sensitive — application deadlines 
Result - 2 - Academically important 
Event - 1 - Nice to know, but less urgent 

### 2. Recency Bonus (Secondary Factor)

Within the same type, newer notifications rank higher. 

### Priority Score Formula

```
score = (typeWeight × 1000) + recencyBonus
```


### Maintaining Top N Efficiently

Since the external API gives us fresh data on each call, we:
1. Fetch all notifications from the API
2. Score each one
3. Sort by score (descending)
4. Slice the top N

If we needed to handle a stream of incoming notifications in real-time, we could use a min-heap of size N — insert each notification, and if the heap exceeds N, pop the smallest. This keeps the top N in O(n log N) time instead of O(n log n) for a full sort.

## Implementation

The code lives in these files:
- `app.js` — Express server setup
- `services/PriorityInbox.js` — The scoring and sorting logic
- `services/NotificationService.js` — Fetches data from the external API
- `routes/notifications.js` — REST endpoints
- `middleware/requestLogger.js` — Request logging

### Running It

```bash
npm install
node app.js
```

### API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /` | Health check |
| `GET /api/notifications` | All notifications from the external API |
| `GET /api/notifications?type=Placement` | Filter by type |
| `GET /api/notifications/priority?n=10` | Top 10 priority notifications |
| `GET /api/notifications/priority?n=20` | Top 20 priority notifications |


## Screenshot
![alt text](image.png)

