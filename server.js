const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const WebSocket = require('ws');
const http = require('http');
const path = require('path');
require('dotenv').config();

const { testConnections } = require('./config/database');
const models = require('./models');
const logger = require('./utils/logger');

// Import routes
const companyRoutes = require('./routes/companies');
const contactRoutes = require('./routes/contacts');
const opportunityRoutes = require('./routes/opportunities');
const campaignRoutes = require('./routes/campaigns');
const touchpointRoutes = require('./routes/touchpoints');
const attributionRoutes = require('./routes/attribution');
const financialRoutes = require('./routes/financial');
const dashboardRoutes = require('./routes/dashboard');
const webhookRoutes = require('./routes/webhooks');
const integrationRoutes = require('./routes/integrations');
const dataUploadRoutes = require('./routes/dataUpload');
const analyticsRoutes = require('./routes/analytics');

// CMO-focused routes
const marketingChannelRoutes = require('./routes/marketingChannels');
const mediaMixModelingRoutes = require('./routes/mediaMixModeling');
const cmoDashboardRoutes = require('./routes/cmoDashboard');

const app = express();
const PORT = process.env.PORT || 5000;

// Create HTTP server for WebSocket support
const server = http.createServer(app);

// WebSocket server for real-time updates
const wss = new WebSocket.Server({ server });

// Store WebSocket connections
const wsConnections = new Set();

wss.on('connection', (ws) => {
  logger.info('New WebSocket connection established');
  wsConnections.add(ws);
  
  ws.on('close', () => {
    logger.info('WebSocket connection closed');
    wsConnections.delete(ws);
  });
  
  ws.on('error', (error) => {
    logger.error('WebSocket error:', error);
    wsConnections.delete(ws);
  });
});

// Function to broadcast real-time updates
const broadcast = (type, data) => {
  const message = JSON.stringify({ type, data, timestamp: new Date().toISOString() });
  
  wsConnections.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    } else {
      wsConnections.delete(ws);
    }
  });
};

// Make broadcast function available globally
app.set('broadcast', broadcast);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100, // limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

// CORS configuration
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? ['https://your-domain.com'] 
    : ['http://localhost:3000', 'http://localhost:3001'],
  credentials: true,
}));

// Serve static files from public directory
app.use(express.static('public'));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path} - IP: ${req.ip}`);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
    version: process.env.npm_package_version || '1.0.0',
    frontend_enabled: true,
  });
});

// Database connection test endpoint
app.get('/db-test', async (req, res) => {
  try {
    const { Sequelize } = require('sequelize');
    
    console.log('=== Database Connection Test ===');
    console.log('DATABASE_URL exists:', !!process.env.DATABASE_URL);
    
    if (!process.env.DATABASE_URL) {
      return res.status(500).json({
        success: false,
        message: 'DATABASE_URL not found in environment',
        timestamp: new Date().toISOString()
      });
    }
    
    const sequelize = new Sequelize(process.env.DATABASE_URL, {
      dialect: 'postgres',
      dialectOptions: {
        ssl: process.env.NODE_ENV === 'production' ? {
          require: true,
          rejectUnauthorized: false
        } : false
      }
    });
    
    await sequelize.authenticate();
    const result = await sequelize.query('SELECT version()');
    await sequelize.close();
    
    res.status(200).json({
      success: true,
      message: 'Database connection test successful',
      postgresql_version: result[0][0].version,
      database_url_exists: !!process.env.DATABASE_URL,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('Database test failed:', error);
    res.status(500).json({
      success: false,
      message: 'Database test failed: ' + (error.message || error.toString() || 'Unknown error'),
      error_type: error.name || 'Unknown',
      error_code: error.code || 'Unknown',
      parent_error: error.parent ? error.parent.message : null,
      timestamp: new Date().toISOString()
    });
  }
});

// Manual migration endpoint (for production debugging)
app.get('/migrate', async (req, res) => {
  try {
    logger.info('Manual migration triggered via /migrate endpoint');
    const { runMigrations } = require('./scripts/migrate-simple');
    await runMigrations();
    res.status(200).json({
      success: true,
      message: 'Database migration completed successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Manual migration failed:', error);
    res.status(500).json({
      success: false,
      message: 'Migration failed: ' + (error.message || error.toString() || 'Unknown error'),
      error_type: error.name || 'Unknown',
      error_code: error.code || 'Unknown',
      parent_error: error.parent ? error.parent.message : null,
      timestamp: new Date().toISOString()
    });
  }
});

// API routes
const API_PREFIX = `/api/${process.env.API_VERSION || 'v1'}`;

app.use(`${API_PREFIX}/companies`, companyRoutes);
app.use(`${API_PREFIX}/contacts`, contactRoutes);
app.use(`${API_PREFIX}/opportunities`, opportunityRoutes);
app.use(`${API_PREFIX}/campaigns`, campaignRoutes);
app.use(`${API_PREFIX}/touchpoints`, touchpointRoutes);
app.use(`${API_PREFIX}/attribution`, attributionRoutes);
app.use(`${API_PREFIX}/financial`, financialRoutes);
app.use(`${API_PREFIX}/dashboard`, dashboardRoutes);
app.use(`${API_PREFIX}/webhooks`, webhookRoutes);
app.use(`${API_PREFIX}/integrations`, integrationRoutes);
app.use(`${API_PREFIX}/data-upload`, dataUploadRoutes);
app.use(`${API_PREFIX}/analytics`, analyticsRoutes);

// CMO-focused API routes
app.use(`${API_PREFIX}/marketing-channels`, marketingChannelRoutes);
app.use(`${API_PREFIX}/mmm`, mediaMixModelingRoutes);
app.use(`${API_PREFIX}/cmo`, cmoDashboardRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  
  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production' 
    ? 'Internal server error' 
    : err.message;
  
  res.status(statusCode).json({
    error: true,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// Serve frontend for any non-API routes
app.get('*', (req, res, next) => {
  // Only serve frontend for non-API routes
  if (req.path.startsWith('/api/')) {
    return next();
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 404 handler for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: true,
    message: 'API route not found',
    path: req.originalUrl,
  });
});

// Graceful shutdown
const gracefulShutdown = (signal) => {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);
  
  server.close(() => {
    logger.info('HTTP server closed.');
    
    // Close database connections
    models.sequelize.close().then(() => {
      logger.info('Database connections closed.');
      process.exit(0);
    });
  });
  
  // Force close after 10 seconds
  setTimeout(() => {
    logger.error('Forcefully shutting down after timeout.');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start server
const startServer = async () => {
  try {
    // Test database connections
    await testConnections();
    
    // Sync database models (be careful in production)
    if (process.env.NODE_ENV === 'development') {
      await models.sequelize.sync({ alter: true });
      logger.info('Database models synchronized');
    }
    
    // Start HTTP server
    server.listen(PORT, () => {
      logger.info(`Revenue Operations Platform API running on port ${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV}`);
      logger.info(`API Base URL: http://localhost:${PORT}${API_PREFIX}`);
      logger.info(`WebSocket server running on ws://localhost:${PORT}`);
    });
    
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Auto-run migration on startup (for production deployment)
async function initializeAndStart() {
  if (process.env.NODE_ENV === 'production') {
    try {
      logger.info('Attempting database migration on startup...');
      const { runMigrations } = require('./scripts/migrate-simple');
      await runMigrations();
      logger.info('Database migration completed successfully.');
    } catch (error) {
      logger.warn('Migration failed on startup - continuing without migration:', error.message);
      logger.info('The app will start anyway. You can run migrations manually later.');
      // Continue anyway - the app might still work if tables exist
    }
  }
  
  // Start the server
  await startServer();
}

// Initialize server
initializeAndStart();

module.exports = app;