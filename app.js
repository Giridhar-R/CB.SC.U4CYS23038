const express = require('express');
const cors = require('cors');
require('dotenv').config();

const notificationRoutes = require('./routes/notifications');
const { requestLogger } = require('./middleware/requestLogger');

const app = express();
const PORT = process.env.PORT || 3000;


app.use(cors());                 
app.use(express.json());        
app.use(requestLogger);          

// --- Routes ---
app.use('/api/notifications', notificationRoutes);


app.get('/', (req, res) => {
  res.json({
    status: 'running',
    service: 'Campus Notifications Microservice',
    version: '1.0.0',
    endpoints: {
      health: 'GET /',
      allNotifications: 'GET /api/notifications',
      priorityInbox: 'GET /api/notifications/priority?n=10',
      filterByType: 'GET /api/notifications?type=Placement'
    }
  });
});

// --- 404 Handler ---
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `The route ${req.method} ${req.originalUrl} doesn't exist on this server`
  });
});


app.use((err, req, res, next) => {
  console.error('Something broke:', err.message);
  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: err.message || 'An unexpected error occurred'
  });
});

// --- Start the Server ---
app.listen(PORT, () => {
  console.log(`  Campus Notifications Microservice`);
  console.log(`  Running on http://localhost:${PORT}`);
  console.log(`\nAvailable endpoints:`);
  console.log(`  GET  /                              → Health check`);
  console.log(`  GET  /api/notifications             → All notifications`);
  console.log(`  GET  /api/notifications/priority?n=10 → Top N priority`);
  console.log(`  GET  /api/notifications?type=Placement → Filter by type\n`);
});

module.exports = app;
