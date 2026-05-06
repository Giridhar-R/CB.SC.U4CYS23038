
// This module is responsible for fetching notifications from
// the external evaluation API. It wraps the HTTP call with
// proper error handling so the rest of our app doesn't need
// to worry about network failures.
//
// The API lives at:
//   http://20.207.122.201/evaluation-service/notifications
//
// It's a protected route — if the API is unreachable or returns
// an auth error, we fall back to sample data so the priority
// inbox can still be demonstrated.


const axios = require('axios');

const API_URL = process.env.NOTIFICATION_API_URL
  || 'http://20.207.122.201/evaluation-service/notifications';



const SAMPLE_NOTIFICATIONS = [
  {
    ID: "d146095a-0d86-4a34-9e69-3900a14576bc",
    Type: "Result",
    Message: "mid-sem",
    Timestamp: "2026-04-22 17:51:30"
  },
  {
    ID: "b283218f-ea5a-4b7c-93a9-1f2f240d64b0",
    Type: "Placement",
    Message: "CSX Corporation hiring",
    Timestamp: "2026-04-22 17:51:18"
  },
  {
    ID: "81589ada-0ad3-4f77-9554-f52fb558e09d",
    Type: "Event",
    Message: "farewell",
    Timestamp: "2026-04-22 17:51:06"
  },
  {
    ID: "0005513a-142b-4bbc-8678-eefec65e1ede",
    Type: "Result",
    Message: "mid-sem",
    Timestamp: "2026-04-22 17:50:54"
  },
  {
    ID: "ea836726-c25e-4f21-a72f-544a6af8a37f",
    Type: "Result",
    Message: "project-review",
    Timestamp: "2026-04-22 17:50:42"
  },
  {
    ID: "003cb427-8fc6-47f7-bb00-be228f6b0d2c",
    Type: "Result",
    Message: "external",
    Timestamp: "2026-04-22 17:50:30"
  },
  {
    ID: "e5c4ff20-31bf-4d40-8f02-72fda59e8918",
    Type: "Result",
    Message: "project-review",
    Timestamp: "2026-04-22 17:50:18"
  },
  {
    ID: "1cfce5ee-ad37-4894-8946-d707627176a5",
    Type: "Event",
    Message: "tech-fest",
    Timestamp: "2026-04-22 17:50:06"
  },
  {
    ID: "cf2885a6-45ac-4ba0-b548-6e9e9d4c52c8",
    Type: "Result",
    Message: "project-review",
    Timestamp: "2026-04-22 17:49:54"
  },
  {
    ID: "8a7412bd-6065-4d09-8501-a37f11cc848b",
    Type: "Placement",
    Message: "Advanced Micro Devices Inc. hiring",
    Timestamp: "2026-04-22 17:49:42"
  }
];


async function fetchNotifications() {
  try {
    console.log(`📡 Fetching notifications from ${API_URL}...`);

    const response = await axios.get(API_URL, {
      timeout: 5000,  // 5 second timeout — don't hang forever
      headers: {
        'Accept': 'application/json'
      }
    });

    // The API wraps everything under a "notifications" key
    const data = response.data;

    if (data && Array.isArray(data.notifications)) {
      console.log(`📬 Got ${data.notifications.length} notifications from the API`);
      return data.notifications;
    }

    // If the response shape is unexpected, use fallback
    console.warn('⚠️  API returned data but no "notifications" array — using sample data');
    return SAMPLE_NOTIFICATIONS;

  } catch (error) {
    // Don't crash the whole server just because the API is having a bad day
    if (error.code === 'ECONNABORTED') {
      console.error('⏱  API request timed out — using sample data');
    } else if (error.response) {
      console.error(` API returned status ${error.response.status}: ${error.response.statusText} — using sample data`);
    } else {
      console.error(` Could not reach the API: ${error.message} — using sample data`);
    }

    // Fall back to sample data so we can still demo the priority inbox
    return SAMPLE_NOTIFICATIONS;
  }
}

module.exports = { fetchNotifications };
