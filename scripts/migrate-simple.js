const { sequelize } = require('../config/database');
const models = require('../models');

async function runMigrations() {
  try {
    console.log('Starting database migration...');

    // Test connection
    await sequelize.authenticate();
    console.log('Database connection established successfully.');

    // Sync all models (create tables)
    await sequelize.sync({ force: false, alter: false });
    console.log('Database models synchronized successfully.');
    
    console.log('Database migration completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  runMigrations();
}

module.exports = { runMigrations };