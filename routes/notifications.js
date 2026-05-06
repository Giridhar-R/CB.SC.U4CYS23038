// Endpoints:
//   GET /api/notifications          → Fetch all notifications
//   GET /api/notifications/priority → Get top N by priority
//   GET /api/notifications?type=X   → Filter by type

const express = require('express');
const router = express.Router();

const { fetchNotifications } = require('../services/NotificationService');
const { getTopPriorityNotifications } = require('../services/PriorityInbox');


router.get('/', async (req, res) => {
  try {
    let notifications = await fetchNotifications();

    // If the user wants to filter by type
    const typeFilter = req.query.type;
    if (typeFilter) {
      
      notifications = notifications.filter(
        n => n.Type.toLowerCase() === typeFilter.toLowerCase()
      );
    }

    res.json({
      success: true,
      count: notifications.length,
      notifications: notifications
    });

  } catch (error) {
    console.error('Error fetching notifications:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch notifications',
      message: error.message
    });
  }
});


router.get('/priority', async (req, res) => {
  try {
    const notifications = await fetchNotifications();

    // Parse the 'n' query param, default to 10 if not provided or invalid
    let topN = parseInt(req.query.n, 10);
    if (isNaN(topN) || topN < 1) {
      topN = 10;
    }

    const prioritized = getTopPriorityNotifications(notifications, topN);

    res.json({
      success: true,
      topN: topN,
      count: prioritized.length,
      priorityOrder: 'Placement (weight=3) > Result (weight=2) > Event (weight=1)',
      notifications: prioritized
    });

  } catch (error) {
    console.error('Error computing priority inbox:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to compute priority inbox',
      message: error.message
    });
  }
});

module.exports = router;
