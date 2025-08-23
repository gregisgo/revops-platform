module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('channel_spend', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      channel_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'marketing_channels',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      date: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      spend_amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
      },
      impressions: {
        type: Sequelize.BIGINT,
        defaultValue: 0,
      },
      clicks: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      conversions: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      adstocked_spend: {
        type: Sequelize.DECIMAL(12, 2),
        comment: 'Spend adjusted for carryover effects'
      },
      saturated_spend: {
        type: Sequelize.DECIMAL(12, 2),
        comment: 'Spend adjusted for saturation curves'
      },
      seasonality_index: {
        type: Sequelize.DECIMAL(5, 3),
        defaultValue: 1.0,
        comment: 'Seasonal adjustment (1.0 = baseline)'
      },
      competitive_index: {
        type: Sequelize.DECIMAL(5, 3),
        defaultValue: 1.0,
        comment: 'Competitive pressure adjustment'
      },
      data_source: {
        type: Sequelize.STRING,
        comment: 'Source of the data (e.g., Google Ads, Facebook, manual)'
      },
      confidence_score: {
        type: Sequelize.DECIMAL(3, 2),
        defaultValue: 1.0,
        comment: 'Data quality confidence (0-1)'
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

    await queryInterface.addIndex('channel_spend', ['channel_id']);
    await queryInterface.addIndex('channel_spend', ['date']);
    await queryInterface.addIndex('channel_spend', ['channel_id', 'date'], { unique: true });
    await queryInterface.addIndex('channel_spend', ['date', 'spend_amount']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('channel_spend');
  }
};