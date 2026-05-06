
const TYPE_WEIGHTS = {
  'Placement': 3,
  'Result': 2,
  'Event': 1
};

/**
 * Computes a priority score for a single notification.
 *
 *
 *
 * @param {Object} notification - A notification object from the API
 * @returns {number} Priority score (higher = more important)
 */
function computePriorityScore(notification) {
  // Get the type weight, default to 0 if we encounter an unknown type
  const typeWeight = TYPE_WEIGHTS[notification.Type] || 0;

  // Parse the timestamp and figure out how "recent" it is
  
  const notificationTime = new Date(notification.Timestamp).getTime();
  const now = Date.now();

  // How many seconds ago was this notification?
  const ageInSeconds = Math.max(0, (now - notificationTime) / 1000);

 
  const maxAgeSeconds = 7 * 24 * 60 * 60; // 7 days in seconds
  const recencyBonus = Math.max(0, Math.min(999, 999 * (1 - ageInSeconds / maxAgeSeconds)));

  return (typeWeight * 1000) + recencyBonus;
}

/**
 * Takes a raw list of notifications, scores each one, sorts by
 * priority (descending), and returns the top N.
 *
 *
 * @param {Array} notifications - Raw notification objects from the API
 * @param {number} topN - How many to return (default: 10)
 * @returns {Array} Top N notifications, sorted by priority
 */
function getTopPriorityNotifications(notifications, topN = 10) {
  if (!Array.isArray(notifications) || notifications.length === 0) {
    return [];
  }

  // Score each notification and attach the score 
  const scored = notifications.map(notification => ({
    ...notification,
    priorityScore: computePriorityScore(notification),
    typeWeight: TYPE_WEIGHTS[notification.Type] || 0
  }));

  // Sort by score, highest first
  scored.sort((a, b) => b.priorityScore - a.priorityScore);

  // Return only the top N
  return scored.slice(0, topN);
}

module.exports = {
  getTopPriorityNotifications,
  computePriorityScore,
  TYPE_WEIGHTS
};
