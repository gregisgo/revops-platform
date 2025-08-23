const { Sequelize } = require('sequelize');
require('dotenv').config();

async function testDatabaseConnection() {
  console.log('=== Database Connection Test ===');
  console.log('DATABASE_URL exists:', !!process.env.DATABASE_URL);
  
  if (process.env.DATABASE_URL) {
    console.log('DATABASE_URL format:', process.env.DATABASE_URL.substring(0, 25) + '...');
    
    try {
      const sequelize = new Sequelize(process.env.DATABASE_URL, {
        dialect: 'postgres',
        logging: console.log,
        dialectOptions: {
          ssl: process.env.NODE_ENV === 'production' ? {
            require: true,
            rejectUnauthorized: false
          } : false
        }
      });
      
      console.log('Testing authentication...');
      await sequelize.authenticate();
      console.log('✅ Database connection successful!');
      
      console.log('Testing query...');
      const result = await sequelize.query('SELECT version()');
      console.log('PostgreSQL version:', result[0][0].version);
      
      await sequelize.close();
      console.log('✅ Connection closed successfully');
      
    } catch (error) {
      console.error('❌ Database connection failed:');
      console.error('Error name:', error.name);
      console.error('Error message:', error.message);
      console.error('Error code:', error.code);
      if (error.parent) {
        console.error('Parent error:', error.parent.message);
        console.error('Parent code:', error.parent.code);
      }
    }
  } else {
    console.log('❌ DATABASE_URL not found in environment');
  }
}

testDatabaseConnection();