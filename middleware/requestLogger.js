

const requestLogger = (req, res, next) => {
  const startTime = Date.now();

 
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const statusCode = res.statusCode;

    // Color-code the output so it's easier to scan in the terminal
    let statusIcon = '✅';
    if (statusCode >= 400 && statusCode < 500) statusIcon = '⚠️';
    if (statusCode >= 500) statusIcon = '❌';

    console.log(
      `${statusIcon}  ${req.method} ${req.originalUrl} → ${statusCode} (${duration}ms)`
    );
  });

  next();
};

module.exports = { requestLogger };
