module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('media_mix_models', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
      },
      start_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      end_date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      granularity: {
        type: Sequelize.ENUM('daily', 'weekly'),
        defaultValue: 'daily',
      },
      channels_included: {
        type: Sequelize.JSON,
        comment: 'Array of channel IDs included in this model'
      },
      external_factors: {
        type: Sequelize.JSON,
        comment: 'External factors considered (seasonality, holidays, etc.)'
      },
      model_fit: {
        type: Sequelize.JSON,
        comment: 'R-squared, MAPE, and other fit statistics'
      },
      channel_contributions: {
        type: Sequelize.JSON,
        comment: 'Revenue contribution by channel'
      },
      coefficient_matrix: {
        type: Sequelize.JSON,
        comment: 'Model coefficients for each channel'
      },
      adstock_params: {
        type: Sequelize.JSON,
        comment: 'Adstock parameters for each channel'
      },
      saturation_params: {
        type: Sequelize.JSON,
        comment: 'Saturation curve parameters'
      },
      r_squared: {
        type: Sequelize.DECIMAL(5, 4),
        comment: 'Model R-squared value'
      },
      mape: {
        type: Sequelize.DECIMAL(5, 2),
        comment: 'Mean Absolute Percentage Error'
      },
      durbin_watson: {
        type: Sequelize.DECIMAL(5, 3),
        comment: 'Durbin-Watson statistic for autocorrelation'
      },
      optimal_budget_allocation: {
        type: Sequelize.JSON,
        comment: 'Recommended budget allocation across channels'
      },
      incrementality_scores: {
        type: Sequelize.JSON,
        comment: 'Incrementality score for each channel'
      },
      scenarios: {
        type: Sequelize.JSON,
        comment: 'What-if scenarios and their projected outcomes'
      },
      status: {
        type: Sequelize.ENUM('training', 'completed', 'failed', 'archived'),
        defaultValue: 'training',
      },
      model_type: {
        type: Sequelize.ENUM('linear', 'ridge', 'lasso', 'random_forest', 'gradient_boost'),
        defaultValue: 'ridge',
      },
      training_time_seconds: {
        type: Sequelize.INTEGER,
        comment: 'Time taken to train the model'
      },
      created_by: {
        type: Sequelize.STRING,
        comment: 'User who created this model'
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

    await queryInterface.addIndex('media_mix_models', ['status']);
    await queryInterface.addIndex('media_mix_models', ['start_date', 'end_date']);
    await queryInterface.addIndex('media_mix_models', ['r_squared']);
    await queryInterface.addIndex('media_mix_models', ['created_by']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('media_mix_models');
  }
};