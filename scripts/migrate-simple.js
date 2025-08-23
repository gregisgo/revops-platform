const { sequelize } = require('../config/database');
const models = require('../models');

async function runMigrations() {
  console.log('Starting database migration...');

  // Test connection
  await sequelize.authenticate();
  console.log('Database connection established successfully.');

  // Sync all models (create tables)
  await sequelize.sync({ force: false, alter: false });
  console.log('Database models synchronized successfully.');
  
  console.log('Database migration completed successfully.');
  return true;
}

// Run if called directly
if (require.main === module) {
  runMigrations();
}

module.exports = { runMigrations };