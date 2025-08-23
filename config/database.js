const { Sequelize } = require('sequelize');
const redis = require('redis');
require('dotenv').config();

// PostgreSQL connection
const sequelize = process.env.DATABASE_URL 
  ? new Sequelize(process.env.DATABASE_URL, {
      dialect: 'postgres',
      logging: process.env.NODE_ENV === 'development' ? console.log : false,
      pool: {
        max: 10,
        min: 0,
        acquire: 30000,
        idle: 10000,
      },
      define: {
        timestamps: true,
        underscored: true,
        paranoid: true, // Soft deletes
      },
      dialectOptions: {
        ssl: process.env.NODE_ENV === 'production' ? {
          require: true,
          rejectUnauthorized: false
        } : false
      }
    })
  : new Sequelize(
      process.env.DB_NAME || 'revenue_ops',
      process.env.DB_USER || 'postgres',
      process.env.DB_PASS || 'password',
      {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        dialect: 'postgres',
        logging: process.env.NODE_ENV === 'development' ? console.log : false,
        pool: {
          max: 10,
          min: 0,
          acquire: 30000,
          idle: 10000,
        },
        define: {
          timestamps: true,
          underscored: true,
          paranoid: true, // Soft deletes
        },
      }
    );

// Redis connection (optional - only if REDIS_URL is provided)
let redisClient = null;

if (process.env.REDIS_URL) {
  redisClient = redis.createClient({
    url: process.env.REDIS_URL
  });
  
  redisClient.on('error', (err) => {
    console.error('Redis Client Error:', err);
  });
  
  redisClient.on('connect', () => {
    console.log('Connected to Redis');
  });
} else {
  console.log('Redis not configured - running without Redis caching');
}

// Test database connections
const testConnections = async () => {
  try {
    await sequelize.authenticate();
    console.log('PostgreSQL connection established successfully.');
    
    if (redisClient) {
      try {
        await redisClient.connect();
        console.log('Redis connection established successfully.');
      } catch (redisError) {
        console.warn('Redis connection failed - continuing without Redis:', redisError.message);
      }
    }
  } catch (error) {
    console.error('Unable to connect to PostgreSQL:', error);
    throw error; // Rethrow PostgreSQL errors as they are critical
  }
};

module.exports = {
  sequelize,
  redisClient,
  testConnections,
};