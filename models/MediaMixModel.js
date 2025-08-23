const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MediaMixModel = sequelize.define('MediaMixModel', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  // Model parameters
  start_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  end_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  granularity: {
    type: DataTypes.ENUM('daily', 'weekly'),
    defaultValue: 'daily',
  },
  // Model configuration
  channels_included: {
    type: DataTypes.JSON,
    comment: 'Array of channel IDs included in this model'
  },
  external_factors: {
    type: DataTypes.JSON,
    comment: 'External factors considered (seasonality, holidays, etc.)'
  },
  // Model results
  model_fit: {
    type: DataTypes.JSON,
    comment: 'R-squared, MAPE, and other fit statistics'
  },
  channel_contributions: {
    type: DataTypes.JSON,
    comment: 'Revenue contribution by channel'
  },
  coefficient_matrix: {
    type: DataTypes.JSON,
    comment: 'Model coefficients for each channel'
  },
  // Advanced parameters
  adstock_params: {
    type: DataTypes.JSON,
    comment: 'Adstock parameters for each channel'
  },
  saturation_params: {
    type: DataTypes.JSON,
    comment: 'Saturation curve parameters'
  },
  // Model quality metrics
  r_squared: {
    type: DataTypes.DECIMAL(5, 4),
    comment: 'Model R-squared value'
  },
  mape: {
    type: DataTypes.DECIMAL(5, 2),
    comment: 'Mean Absolute Percentage Error'
  },
  durbin_watson: {
    type: DataTypes.DECIMAL(5, 3),
    comment: 'Durbin-Watson statistic for autocorrelation'
  },
  // Business insights
  optimal_budget_allocation: {
    type: DataTypes.JSON,
    comment: 'Recommended budget allocation across channels'
  },
  incrementality_scores: {
    type: DataTypes.JSON,
    comment: 'Incrementality score for each channel'
  },
  // Scenario analysis
  scenarios: {
    type: DataTypes.JSON,
    comment: 'What-if scenarios and their projected outcomes'
  },
  // Model metadata
  status: {
    type: DataTypes.ENUM('training', 'completed', 'failed', 'archived'),
    defaultValue: 'training',
  },
  model_type: {
    type: DataTypes.ENUM('linear', 'ridge', 'lasso', 'random_forest', 'gradient_boost'),
    defaultValue: 'ridge',
  },
  training_time_seconds: {
    type: DataTypes.INTEGER,
    comment: 'Time taken to train the model'
  },
  created_by: {
    type: DataTypes.STRING,
    comment: 'User who created this model'
  },
}, {
  tableName: 'media_mix_models',
  timestamps: true,
  paranoid: true,
  indexes: [
    { fields: ['status'] },
    { fields: ['start_date', 'end_date'] },
    { fields: ['r_squared'] },
    { fields: ['created_by'] },
  ],
});

// Static methods
MediaMixModel.getLatestModel = async function() {
  return await this.findOne({
    where: { status: 'completed' },
    order: [['created_at', 'DESC']],
  });
};

MediaMixModel.compareModels = async function(modelIds) {
  return await this.findAll({
    where: { 
      id: { [sequelize.Op.in]: modelIds },
      status: 'completed'
    },
    attributes: [
      'id', 'name', 'r_squared', 'mape', 'durbin_watson',
      'start_date', 'end_date', 'created_at', 'channels_included'
    ],
    order: [['r_squared', 'DESC']],
  });
};

// Instance methods
MediaMixModel.prototype.generateInsights = function() {
  const contributions = this.channel_contributions || {};
  const totalRevenue = Object.values(contributions).reduce((sum, contrib) => {
    return sum + (contrib.total_contribution || 0);
  }, 0);
  
  const insights = {
    model_quality: this.getModelQuality(),
    top_channels: this.getTopPerformingChannels(),
    optimization_opportunities: this.getOptimizationOpportunities(),
    budget_recommendations: this.getBudgetRecommendations(),
  };
  
  return insights;
};

MediaMixModel.prototype.getModelQuality = function() {
  const rSquared = parseFloat(this.r_squared) || 0;
  const mape = parseFloat(this.mape) || 100;
  
  let quality = 'Poor';
  if (rSquared > 0.8 && mape < 15) quality = 'Excellent';
  else if (rSquared > 0.6 && mape < 25) quality = 'Good';
  else if (rSquared > 0.4 && mape < 35) quality = 'Fair';
  
  return {
    overall_quality: quality,
    r_squared: rSquared,
    mape: mape,
    explanation: this.getQualityExplanation(quality, rSquared, mape)
  };
};

MediaMixModel.prototype.getQualityExplanation = function(quality, rSquared, mape) {
  switch (quality) {
    case 'Excellent':
      return 'Model explains >80% of revenue variance with <15% error. Highly reliable for decision making.';
    case 'Good':
      return 'Model explains >60% of revenue variance with <25% error. Suitable for strategic planning.';
    case 'Fair':
      return 'Model explains >40% of revenue variance. Use with caution and validate with business judgment.';
    default:
      return 'Model quality is poor. Consider adding more data, channels, or external factors.';
  }
};

MediaMixModel.prototype.getTopPerformingChannels = function() {
  const contributions = this.channel_contributions || {};
  const incrementality = this.incrementality_scores || {};
  
  return Object.entries(contributions)
    .map(([channel, data]) => ({
      channel,
      contribution: data.total_contribution || 0,
      roas: data.roas || 0,
      incrementality: incrementality[channel] || 0,
      efficiency: data.efficiency || 0
    }))
    .sort((a, b) => b.roas - a.roas)
    .slice(0, 5);
};

MediaMixModel.prototype.getOptimizationOpportunities = function() {
  const contributions = this.channel_contributions || {};
  const opportunities = [];
  
  Object.entries(contributions).forEach(([channel, data]) => {
    const roas = data.roas || 0;
    const spend = data.total_spend || 0;
    const saturation = data.saturation_level || 0;
    
    if (roas > 3 && saturation < 0.7) {
      opportunities.push({
        type: 'scale_up',
        channel,
        recommendation: `Increase ${channel} budget - high ROAS with room to scale`,
        impact: 'High',
        confidence: 0.8
      });
    } else if (roas < 1.5 && spend > 1000) {
      opportunities.push({
        type: 'scale_down',
        channel,
        recommendation: `Reduce ${channel} budget - low ROAS indicates inefficiency`,
        impact: 'Medium',
        confidence: 0.7
      });
    } else if (saturation > 0.85) {
      opportunities.push({
        type: 'diversify',
        channel,
        recommendation: `${channel} is saturated - consider diversifying to other channels`,
        impact: 'Medium',
        confidence: 0.6
      });
    }
  });
  
  return opportunities.sort((a, b) => b.confidence - a.confidence);
};

MediaMixModel.prototype.getBudgetRecommendations = function() {
  const optimal = this.optimal_budget_allocation || {};
  const current = this.getCurrentBudgetAllocation();
  const recommendations = [];
  
  Object.entries(optimal).forEach(([channel, optimalBudget]) => {
    const currentBudget = current[channel] || 0;
    const difference = optimalBudget - currentBudget;
    const percentChange = currentBudget > 0 ? (difference / currentBudget) * 100 : 0;
    
    if (Math.abs(percentChange) > 10) {
      recommendations.push({
        channel,
        current_budget: currentBudget,
        optimal_budget: optimalBudget,
        change_amount: difference,
        change_percent: percentChange,
        action: difference > 0 ? 'increase' : 'decrease'
      });
    }
  });
  
  return recommendations.sort((a, b) => Math.abs(b.change_percent) - Math.abs(a.change_percent));
};

MediaMixModel.prototype.getCurrentBudgetAllocation = function() {
  // This would typically come from the channel spend data
  // For now, return a placeholder based on channel contributions
  const contributions = this.channel_contributions || {};
  const allocation = {};
  
  Object.entries(contributions).forEach(([channel, data]) => {
    allocation[channel] = data.total_spend || 0;
  });
  
  return allocation;
};

MediaMixModel.prototype.runScenarioAnalysis = function(budgetScenarios) {
  const results = [];
  const baselineRevenue = this.getBaselineRevenue();
  
  budgetScenarios.forEach(scenario => {
    const projectedRevenue = this.projectRevenue(scenario.budget_allocation);
    const totalBudget = Object.values(scenario.budget_allocation).reduce((sum, budget) => sum + budget, 0);
    
    results.push({
      scenario_name: scenario.name,
      budget_allocation: scenario.budget_allocation,
      total_budget: totalBudget,
      projected_revenue: projectedRevenue,
      projected_roas: totalBudget > 0 ? projectedRevenue / totalBudget : 0,
      revenue_lift: projectedRevenue - baselineRevenue,
      efficiency_score: this.calculateEfficiencyScore(scenario.budget_allocation, projectedRevenue)
    });
  });
  
  return results.sort((a, b) => b.projected_roas - a.projected_roas);
};

MediaMixModel.prototype.getBaselineRevenue = function() {
  const contributions = this.channel_contributions || {};
  return Object.values(contributions).reduce((sum, contrib) => sum + (contrib.total_contribution || 0), 0);
};

MediaMixModel.prototype.projectRevenue = function(budgetAllocation) {
  const contributions = this.channel_contributions || {};
  let projectedRevenue = 0;
  
  Object.entries(budgetAllocation).forEach(([channel, budget]) => {
    const channelData = contributions[channel];
    if (channelData) {
      const efficiency = channelData.roas || 0;
      projectedRevenue += budget * efficiency;
    }
  });
  
  return projectedRevenue;
};

MediaMixModel.prototype.calculateEfficiencyScore = function(budgetAllocation, projectedRevenue) {
  const totalBudget = Object.values(budgetAllocation).reduce((sum, budget) => sum + budget, 0);
  const avgROAS = totalBudget > 0 ? projectedRevenue / totalBudget : 0;
  
  // Normalize efficiency score to 0-100 scale
  return Math.min(100, avgROAS * 20);
};

module.exports = MediaMixModel;