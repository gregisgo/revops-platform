const { sequelize } = require('../config/database');
const models = require('../models');
const logger = require('../utils/logger');

async function runMigrations() {
  try {
    logger.info('Starting database migration...');

    // Test connection
    await sequelize.authenticate();
    logger.info('Database connection established successfully.');

    // Sync all models
    await sequelize.sync({ force: false, alter: true });
    logger.info('Database models synchronized successfully.');

    // Create indexes
    await createCustomIndexes();
    
    logger.info('Database migration completed successfully.');
    process.exit(0);
  } catch (error) {
    logger.error('Migration failed:', error);
    process.exit(1);
  }
}

async function createCustomIndexes() {
  try {
    // Performance indexes for common queries
    await sequelize.query(`
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_touchpoints_timestamp_channel 
      ON touchpoints (timestamp DESC, channel);
    `);

    await sequelize.query(`
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_attributions_revenue_model 
      ON attributions (attribution_model, revenue_attributed DESC);
    `);

    await sequelize.query(`
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_opportunities_pipeline 
      ON opportunities (stage, expected_close_date) 
      WHERE stage NOT IN ('closed_won', 'closed_lost');
    `);

    await sequelize.query(`
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_campaigns_performance 
      ON campaigns (platform, status, start_date DESC);
    `);

    await sequelize.query(`
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_financial_revenue_date 
      ON financial_transactions (type, status, transaction_date DESC) 
      WHERE type = 'revenue';
    `);

    logger.info('Custom indexes created successfully.');
  } catch (error) {
    logger.warn('Some indexes may already exist or failed to create:', error.message);
  }
}

// Run if called directly
if (require.main === module) {
  runMigrations();
}

module.exports = { runMigrations };