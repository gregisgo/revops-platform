module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('marketing_channels', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: Sequelize.STRING,
        allowNull: false,
        unique: true,
      },
      category: {
        type: Sequelize.ENUM(
          'paid_search', 'paid_social', 'display', 'video', 'tv', 'radio', 
          'print', 'outdoor', 'direct_mail', 'email', 'affiliate', 
          'organic_search', 'organic_social', 'referral', 'direct'
        ),
        allowNull: false,
      },
      is_paid: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      is_online: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      attribution_model_preference: {
        type: Sequelize.ENUM('first_touch', 'last_touch', 'linear', 'time_decay', 'position_based', 'data_driven'),
        defaultValue: 'linear',
      },
      adstock_rate: {
        type: Sequelize.DECIMAL(5, 4),
        defaultValue: 0.5,
        comment: 'Adstock decay rate for carryover effects'
      },
      saturation_point: {
        type: Sequelize.DECIMAL(12, 2),
        comment: 'Budget point where diminishing returns begin'
      },
      base_effectiveness: {
        type: Sequelize.DECIMAL(8, 6),
        comment: 'Base conversion rate or effectiveness metric'
      },
      seasonality_factor: {
        type: Sequelize.DECIMAL(3, 2),
        defaultValue: 1.0,
        comment: 'Seasonal adjustment factor'
      },
      competitive_pressure: {
        type: Sequelize.DECIMAL(3, 2),
        defaultValue: 1.0,
        comment: 'Market competition level affecting performance'
      },
      status: {
        type: Sequelize.ENUM('active', 'inactive', 'testing'),
        defaultValue: 'active',
      },
      cost_structure: {
        type: Sequelize.ENUM('cpm', 'cpc', 'cpa', 'fixed', 'percentage'),
        comment: 'How costs are structured for this channel'
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      deleted_at: {
        type: Sequelize.DATE,
      },
    });

    await queryInterface.addIndex('marketing_channels', ['category']);
    await queryInterface.addIndex('marketing_channels', ['is_paid']);
    await queryInterface.addIndex('marketing_channels', ['status']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('marketing_channels');
  }
};