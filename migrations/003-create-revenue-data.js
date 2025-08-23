module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('revenue_data', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      total_revenue: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
      },
      organic_revenue: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0,
        comment: 'Revenue from organic/direct channels'
      },
      paid_revenue: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0,
        comment: 'Revenue from paid marketing channels'
      },
      total_orders: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      new_customers: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      returning_customers: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      customer_lifetime_value: {
        type: Sequelize.DECIMAL(8, 2),
        comment: 'Estimated CLV for customers acquired on this date'
      },
      seasonality_factor: {
        type: Sequelize.DECIMAL(5, 3),
        defaultValue: 1.0,
        comment: 'Seasonal adjustment factor'
      },
      baseline_revenue: {
        type: Sequelize.DECIMAL(12, 2),
        comment: 'Revenue that would occur without marketing (organic)'
      },
      incremental_revenue: {
        type: Sequelize.DECIMAL(12, 2),
        comment: 'Revenue attributed to marketing activities'
      },
      competitor_activity_index: {
        type: Sequelize.DECIMAL(5, 3),
        defaultValue: 1.0,
        comment: 'Index of competitive activity (1.0 = baseline)'
      },
      market_events: {
        type: Sequelize.JSON,
        comment: 'Special events, holidays, promotions affecting this date'
      },
      data_source: {
        type: Sequelize.STRING,
        defaultValue: 'analytics',
      },
      confidence_level: {
        type: Sequelize.DECIMAL(3, 2),
        defaultValue: 1.0,
        comment: 'Confidence in revenue data (0-1)'
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('revenue_data', ['date']);
    await queryInterface.addIndex('revenue_data', ['date', 'total_revenue']);
    await queryInterface.addIndex('revenue_data', ['total_revenue']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('revenue_data');
  }
};