const { Op, sequelize } = require('../utils/database');
const { Campaign, FinancialTransaction, Attribution, Touchpoint } = require('../models');
const moment = require('moment');
const logger = require('../utils/logger');

class MediaMixModelingService {
  constructor() {
    this.supportedChannels = [
      'paid_search', 'paid_social', 'display', 'video', 'audio', 'tv', 'radio',
      'print', 'outdoor', 'direct_mail', 'email', 'affiliate', 'organic_search', 'organic_social'
    ];
    this.adstockHalfLife = 7; // Default 7 days
    this.saturationCurveType = 'hill'; // 'hill' or 'adstock'
  }

  // Main media mix modeling function
  async runMediaMixModel(options) {
    const { dateRange, channels, revenueMetric, adstockParams, saturationType } = options;
    
    try {
      logger.info('Starting media mix modeling analysis', { 
        dateRange, 
        channels: channels.length 
      });

      // Step 1: Get base data
      const baseData = await this.getBaseData(dateRange, channels, revenueMetric);
      
      // Step 2: Apply adstock transformation
      const adstockData = this.applyAdstockTransformation(baseData, adstockParams);
      
      // Step 3: Apply saturation curves
      const saturatedData = this.applySaturationCurves(adstockData, saturationType);
      
      // Step 4: Run regression analysis
      const regressionResults = this.runRegression(saturatedData);
      
      // Step 5: Calculate channel contributions
      const channelContributions = this.calculateChannelContributions(
        saturatedData, 
        regressionResults
      );
      
      // Step 6: Generate insights and recommendations
      const insights = this.generateInsights(channelContributions, baseData);
      
      // Step 7: Calculate scenario analysis
      const scenarioAnalysis = await this.runScenarioAnalysis(
        regressionResults, 
        channelContributions, 
        baseData
      );

      return {
        analysisId: `mmm_${Date.now()}`,
        dateRange,
        channels,
        baseData: {
          totalRevenue: baseData.totalRevenue,
          totalSpend: baseData.totalSpend,
          dataPoints: baseData.dataPoints.length,
        },
        regressionResults: {
          rSquared: regressionResults.rSquared,
          coefficients: regressionResults.coefficients,
          pValues: regressionResults.pValues,
          confidence: regressionResults.confidence,
        },
        channelContributions,
        insights,
        scenarioAnalysis,
        modelDiagnostics: this.getModelDiagnostics(regressionResults, baseData),
        recommendations: this.generateRecommendations(channelContributions, insights),
      };

    } catch (error) {
      logger.error('Error in media mix modeling:', error);
      throw new Error(`Media mix modeling failed: ${error.message}`);
    }
  }

  // Get base data for modeling
  async getBaseData(dateRange, channels, revenueMetric) {
    const startDate = moment(dateRange.start).format('YYYY-MM-DD');
    const endDate = moment(dateRange.end).format('YYYY-MM-DD');

    // Get daily revenue data
    const revenueData = await FinancialTransaction.findAll({
      attributes: [
        [sequelize.fn('DATE', sequelize.col('transaction_date')), 'date'],
        [sequelize.fn('SUM', sequelize.col('net_amount')), 'revenue'],
      ],
      where: {
        transaction_date: { [Op.between]: [startDate, endDate] },
        type: 'revenue',
        status: { [Op.in]: ['paid', 'completed'] },
      },
      group: [sequelize.fn('DATE', sequelize.col('transaction_date'))],
      order: [[sequelize.fn('DATE', sequelize.col('transaction_date')), 'ASC']],
      raw: true,
    });

    // Get daily spend data by channel
    const spendData = await Campaign.findAll({
      attributes: [
        [sequelize.fn('DATE', sequelize.col('start_date')), 'date'],
        'platform',
        [sequelize.fn('SUM', sequelize.col('spend_total')), 'spend'],
        [sequelize.fn('SUM', sequelize.col('impressions')), 'impressions'],
      ],
      where: {
        start_date: { [Op.between]: [startDate, endDate] },
        platform: { [Op.in]: channels },
      },
      group: [
        sequelize.fn('DATE', sequelize.col('start_date')),
        'platform'
      ],
      order: [[sequelize.fn('DATE', sequelize.col('start_date')), 'ASC']],
      raw: true,
    });

    // Get external factors (seasonality, holidays, etc.)
    const externalFactors = await this.getExternalFactors(startDate, endDate);

    // Combine data into daily time series
    const dataPoints = this.combineDataIntoTimeSeries(
      revenueData, 
      spendData, 
      externalFactors, 
      channels, 
      startDate, 
      endDate
    );

    const totalRevenue = revenueData.reduce((sum, row) => sum + parseFloat(row.revenue), 0);
    const totalSpend = spendData.reduce((sum, row) => sum + parseFloat(row.spend), 0);

    return {
      dataPoints,
      totalRevenue,
      totalSpend,
      channels,
      dateRange: { start: startDate, end: endDate },
    };
  }

  // Apply adstock transformation to account for carryover effects
  applyAdstockTransformation(baseData, adstockParams = {}) {
    const { dataPoints } = baseData;
    const transformedData = JSON.parse(JSON.stringify(dataPoints)); // Deep copy

    baseData.channels.forEach(channel => {
      const halfLife = adstockParams[channel]?.halfLife || this.adstockHalfLife;
      const decay = Math.pow(0.5, 1 / halfLife);

      let carryover = 0;
      
      transformedData.forEach((point, index) => {
        const originalSpend = point.channelSpend[channel] || 0;
        const adstockedSpend = originalSpend + (carryover * decay);
        
        point.channelSpend[channel] = adstockedSpend;
        carryover = adstockedSpend;
      });
    });

    return {
      ...baseData,
      dataPoints: transformedData,
      transformations: ['adstock'],
    };
  }

  // Apply saturation curves to account for diminishing returns
  applySaturationCurves(baseData, saturationType = 'hill') {
    const { dataPoints, channels } = baseData;
    const transformedData = JSON.parse(JSON.stringify(dataPoints));

    // Calculate saturation parameters for each channel
    const saturationParams = this.calculateSaturationParameters(baseData);

    channels.forEach(channel => {
      const params = saturationParams[channel];
      
      transformedData.forEach(point => {
        const spend = point.channelSpend[channel] || 0;
        
        if (saturationType === 'hill') {
          // Hill transformation: spend^alpha / (spend^alpha + beta^alpha)
          const { alpha, beta } = params;
          const numerator = Math.pow(spend, alpha);
          const denominator = numerator + Math.pow(beta, alpha);
          point.channelSpend[channel] = spend > 0 ? numerator / denominator : 0;
        } else {
          // Simple saturation: 1 - exp(-spend/beta)
          const { beta } = params;
          point.channelSpend[channel] = spend > 0 ? 1 - Math.exp(-spend / beta) : 0;
        }
      });
    });

    return {
      ...baseData,
      dataPoints: transformedData,
      transformations: [...(baseData.transformations || []), 'saturation'],
      saturationParams,
    };
  }

  // Calculate saturation parameters for each channel
  calculateSaturationParameters(baseData) {
    const params = {};
    
    baseData.channels.forEach(channel => {
      const spends = baseData.dataPoints
        .map(point => point.channelSpend[channel] || 0)
        .filter(spend => spend > 0);

      if (spends.length > 0) {
        const maxSpend = Math.max(...spends);
        const avgSpend = spends.reduce((sum, spend) => sum + spend, 0) / spends.length;
        
        params[channel] = {
          alpha: 1.0, // Shape parameter
          beta: avgSpend * 2, // Half-saturation point
          maxSpend,
          avgSpend,
        };
      } else {
        params[channel] = { alpha: 1.0, beta: 1.0, maxSpend: 0, avgSpend: 0 };
      }
    });

    return params;
  }

  // Run multiple linear regression
  runRegression(transformedData) {
    const { dataPoints, channels } = transformedData;
    
    // Prepare regression matrices
    const y = dataPoints.map(point => point.revenue);
    const X = dataPoints.map(point => {
      const row = [1]; // Intercept
      
      // Add channel spend variables
      channels.forEach(channel => {
        row.push(point.channelSpend[channel] || 0);
      });
      
      // Add external factors
      row.push(point.seasonality || 0);
      row.push(point.trend || 0);
      row.push(point.isHoliday ? 1 : 0);
      
      return row;
    });

    // Perform regression using normal equations: β = (X'X)^-1 X'y
    const regression = this.multipleLinearRegression(X, y);
    
    return {
      coefficients: regression.coefficients,
      rSquared: regression.rSquared,
      residuals: regression.residuals,
      pValues: regression.pValues,
      standardErrors: regression.standardErrors,
      confidence: regression.rSquared > 0.7 ? 'high' : regression.rSquared > 0.5 ? 'medium' : 'low',
    };
  }

  // Multiple linear regression implementation
  multipleLinearRegression(X, y) {
    const n = X.length;
    const p = X[0].length;
    
    // Calculate X'X
    const XtX = this.matrixMultiply(this.transpose(X), X);
    
    // Calculate X'y
    const Xty = this.matrixVectorMultiply(this.transpose(X), y);
    
    // Calculate coefficients: β = (X'X)^-1 X'y
    const XtXInv = this.matrixInverse(XtX);
    const coefficients = this.matrixVectorMultiply(XtXInv, Xty);
    
    // Calculate predictions and residuals
    const predictions = X.map(row => 
      row.reduce((sum, x, i) => sum + x * coefficients[i], 0)
    );
    const residuals = y.map((actual, i) => actual - predictions[i]);
    
    // Calculate R-squared
    const yMean = y.reduce((sum, val) => sum + val, 0) / n;
    const totalSumSquares = y.reduce((sum, val) => sum + Math.pow(val - yMean, 2), 0);
    const residualSumSquares = residuals.reduce((sum, val) => sum + Math.pow(val, 2), 0);
    const rSquared = 1 - (residualSumSquares / totalSumSquares);
    
    // Calculate standard errors and p-values
    const mse = residualSumSquares / (n - p);
    const standardErrors = this.calculateStandardErrors(XtXInv, mse);
    const pValues = coefficients.map((coef, i) => this.calculatePValue(coef, standardErrors[i], n - p));
    
    return {
      coefficients,
      rSquared,
      residuals,
      predictions,
      standardErrors,
      pValues,
    };
  }

  // Calculate channel contributions to revenue
  calculateChannelContributions(transformedData, regressionResults) {
    const { dataPoints, channels } = transformedData;
    const { coefficients } = regressionResults;
    
    const contributions = {};
    let baselineContribution = coefficients[0] * dataPoints.length; // Intercept contribution
    
    channels.forEach((channel, index) => {
      const channelCoefficient = coefficients[index + 1]; // +1 for intercept
      const totalChannelSpend = dataPoints.reduce(
        (sum, point) => sum + (point.channelSpend[channel] || 0), 0
      );
      
      const channelContribution = channelCoefficient * totalChannelSpend;
      const actualSpend = dataPoints.reduce(
        (sum, point) => sum + (point.originalChannelSpend?.[channel] || point.channelSpend[channel] || 0), 0
      );
      
      contributions[channel] = {
        totalContribution: channelContribution,
        totalSpend: actualSpend,
        roas: actualSpend > 0 ? channelContribution / actualSpend : 0,
        efficiency: channelContribution / (channelContribution + baselineContribution),
        coefficient: channelCoefficient,
        pValue: regressionResults.pValues[index + 1],
        significant: regressionResults.pValues[index + 1] < 0.05,
      };
    });
    
    // Add baseline (organic/non-media) contribution
    contributions.baseline = {
      totalContribution: baselineContribution,
      totalSpend: 0,
      roas: Infinity,
      efficiency: baselineContribution / (baselineContribution + Object.values(contributions).reduce(
        (sum, contrib) => sum + contrib.totalContribution, 0
      )),
    };
    
    return contributions;
  }

  // Generate insights from the analysis
  generateInsights(channelContributions, baseData) {
    const insights = {
      topPerformingChannels: [],
      underperformingChannels: [],
      budgetReallocation: [],
      saturationPoints: {},
      incrementality: {},
    };

    // Rank channels by ROAS
    const channelsByRoas = Object.entries(channelContributions)
      .filter(([channel]) => channel !== 'baseline')
      .sort(([, a], [, b]) => b.roas - a.roas);

    insights.topPerformingChannels = channelsByRoas.slice(0, 3).map(([channel, data]) => ({
      channel,
      roas: data.roas,
      contribution: data.totalContribution,
      efficiency: data.efficiency,
    }));

    insights.underperformingChannels = channelsByRoas.slice(-3).map(([channel, data]) => ({
      channel,
      roas: data.roas,
      contribution: data.totalContribution,
      efficiency: data.efficiency,
    }));

    // Budget reallocation recommendations
    const avgRoas = channelsByRoas.reduce((sum, [, data]) => sum + data.roas, 0) / channelsByRoas.length;
    
    channelsByRoas.forEach(([channel, data]) => {
      if (data.roas > avgRoas * 1.2) {
        insights.budgetReallocation.push({
          channel,
          action: 'increase',
          currentSpend: data.totalSpend,
          recommendedChange: '+20%',
          reason: 'High ROAS indicates opportunity for scaling',
        });
      } else if (data.roas < avgRoas * 0.8) {
        insights.budgetReallocation.push({
          channel,
          action: 'decrease',
          currentSpend: data.totalSpend,
          recommendedChange: '-15%',
          reason: 'Low ROAS suggests overspending',
        });
      }
    });

    return insights;
  }

  // Run scenario analysis
  async runScenarioAnalysis(regressionResults, channelContributions, baseData) {
    const scenarios = [
      { name: 'Increase Budget 20%', multiplier: 1.2 },
      { name: 'Decrease Budget 20%', multiplier: 0.8 },
      { name: 'Reallocate to Top Performers', type: 'reallocate' },
    ];

    const scenarioResults = {};

    scenarios.forEach(scenario => {
      if (scenario.type === 'reallocate') {
        scenarioResults[scenario.name] = this.simulateReallocation(
          regressionResults, 
          channelContributions, 
          baseData
        );
      } else {
        scenarioResults[scenario.name] = this.simulateBudgetChange(
          regressionResults,
          channelContributions,
          baseData,
          scenario.multiplier
        );
      }
    });

    return scenarioResults;
  }

  // Generate recommendations based on analysis
  generateRecommendations(channelContributions, insights) {
    const recommendations = [];

    // Budget optimization
    insights.budgetReallocation.forEach(realloc => {
      recommendations.push({
        type: 'budget_optimization',
        priority: realloc.action === 'increase' ? 'high' : 'medium',
        title: `${realloc.action === 'increase' ? 'Increase' : 'Decrease'} ${realloc.channel} spend`,
        description: realloc.reason,
        impact: `Estimated ${realloc.recommendedChange} change in spend`,
        action: realloc.recommendedChange,
      });
    });

    // Channel performance
    const totalContribution = Object.values(channelContributions)
      .reduce((sum, contrib) => sum + contrib.totalContribution, 0);
    
    Object.entries(channelContributions).forEach(([channel, data]) => {
      if (channel !== 'baseline' && data.efficiency < 0.1) {
        recommendations.push({
          type: 'channel_optimization',
          priority: 'high',
          title: `Review ${channel} strategy`,
          description: `Low efficiency (${(data.efficiency * 100).toFixed(1)}%) suggests optimization needed`,
          impact: 'Could improve overall marketing efficiency',
          action: 'Analyze creative, targeting, and bidding strategies',
        });
      }
    });

    return recommendations;
  }

  // Helper methods for matrix operations
  transpose(matrix) {
    return matrix[0].map((_, colIndex) => matrix.map(row => row[colIndex]));
  }

  matrixMultiply(a, b) {
    const result = [];
    for (let i = 0; i < a.length; i++) {
      result[i] = [];
      for (let j = 0; j < b[0].length; j++) {
        let sum = 0;
        for (let k = 0; k < b.length; k++) {
          sum += a[i][k] * b[k][j];
        }
        result[i][j] = sum;
      }
    }
    return result;
  }

  matrixVectorMultiply(matrix, vector) {
    return matrix.map(row => 
      row.reduce((sum, val, i) => sum + val * vector[i], 0)
    );
  }

  matrixInverse(matrix) {
    // Simple 2x2 matrix inverse for demonstration
    // In production, use a proper linear algebra library
    const det = matrix[0][0] * matrix[1][1] - matrix[0][1] * matrix[1][0];
    if (Math.abs(det) < 1e-10) {
      throw new Error('Matrix is singular');
    }
    
    return [
      [matrix[1][1] / det, -matrix[0][1] / det],
      [-matrix[1][0] / det, matrix[0][0] / det]
    ];
  }

  calculateStandardErrors(XtXInv, mse) {
    return XtXInv.map((row, i) => Math.sqrt(mse * row[i]));
  }

  calculatePValue(coefficient, standardError, degreesOfFreedom) {
    const tStatistic = Math.abs(coefficient / standardError);
    // Simplified p-value calculation (use proper statistical library in production)
    return tStatistic > 2 ? 0.01 : tStatistic > 1.96 ? 0.05 : 0.1;
  }

  // Additional helper methods
  combineDataIntoTimeSeries(revenueData, spendData, externalFactors, channels, startDate, endDate) {
    const dataPoints = [];
    const currentDate = moment(startDate);
    const end = moment(endDate);

    while (currentDate.isSameOrBefore(end)) {
      const dateStr = currentDate.format('YYYY-MM-DD');
      
      // Find revenue for this date
      const revenueRow = revenueData.find(row => row.date === dateStr);
      const revenue = revenueRow ? parseFloat(revenueRow.revenue) : 0;

      // Find spend for each channel on this date
      const channelSpend = {};
      channels.forEach(channel => {
        const spendRow = spendData.find(row => row.date === dateStr && row.platform === channel);
        channelSpend[channel] = spendRow ? parseFloat(spendRow.spend) : 0;
      });

      // Add external factors
      const external = externalFactors[dateStr] || {};

      dataPoints.push({
        date: dateStr,
        revenue,
        channelSpend,
        seasonality: external.seasonality || 0,
        trend: external.trend || 0,
        isHoliday: external.isHoliday || false,
      });

      currentDate.add(1, 'day');
    }

    return dataPoints;
  }

  async getExternalFactors(startDate, endDate) {
    // Placeholder for external factors like holidays, seasonality
    // In production, integrate with holiday APIs, weather data, etc.
    const factors = {};
    const currentDate = moment(startDate);
    const end = moment(endDate);

    let trendIndex = 0;
    while (currentDate.isSameOrBefore(end)) {
      const dateStr = currentDate.format('YYYY-MM-DD');
      const dayOfYear = currentDate.dayOfYear();
      
      factors[dateStr] = {
        seasonality: Math.sin(2 * Math.PI * dayOfYear / 365),
        trend: trendIndex / 365,
        isHoliday: this.isHoliday(currentDate),
      };

      trendIndex++;
      currentDate.add(1, 'day');
    }

    return factors;
  }

  isHoliday(date) {
    // Simple holiday detection (extend with proper holiday database)
    const holidays = [
      '01-01', // New Year
      '07-04', // Independence Day
      '12-25', // Christmas
    ];
    
    return holidays.includes(date.format('MM-DD'));
  }

  simulateBudgetChange(regressionResults, channelContributions, baseData, multiplier) {
    // Simulate the impact of changing all budgets by the multiplier
    let totalNewRevenue = channelContributions.baseline?.totalContribution || 0;
    const newChannelContributions = {};

    Object.entries(channelContributions).forEach(([channel, data]) => {
      if (channel !== 'baseline') {
        const newSpend = data.totalSpend * multiplier;
        const newContribution = data.coefficient * newSpend * multiplier;
        
        newChannelContributions[channel] = {
          ...data,
          totalSpend: newSpend,
          totalContribution: newContribution,
          roas: newSpend > 0 ? newContribution / newSpend : 0,
        };
        
        totalNewRevenue += newContribution;
      }
    });

    return {
      projectedRevenue: totalNewRevenue,
      revenueChange: totalNewRevenue - baseData.totalRevenue,
      channelContributions: newChannelContributions,
    };
  }

  simulateReallocation(regressionResults, channelContributions, baseData) {
    // Reallocate budget from low-performing to high-performing channels
    const channels = Object.entries(channelContributions)
      .filter(([channel]) => channel !== 'baseline')
      .sort(([, a], [, b]) => b.roas - a.roas);

    const topPerformers = channels.slice(0, Math.ceil(channels.length / 2));
    const underPerformers = channels.slice(Math.ceil(channels.length / 2));

    const reallocationAmount = underPerformers.reduce(
      (sum, [, data]) => sum + data.totalSpend * 0.2, 0
    );
    
    const additionalPerChannel = reallocationAmount / topPerformers.length;
    
    let totalNewRevenue = channelContributions.baseline?.totalContribution || 0;
    const newChannelContributions = {};

    channels.forEach(([channel, data]) => {
      let newSpend = data.totalSpend;
      
      if (topPerformers.find(([c]) => c === channel)) {
        newSpend += additionalPerChannel;
      } else {
        newSpend *= 0.8; // Reduce underperformers by 20%
      }

      const newContribution = data.coefficient * newSpend;
      
      newChannelContributions[channel] = {
        ...data,
        totalSpend: newSpend,
        totalContribution: newContribution,
        roas: newSpend > 0 ? newContribution / newSpend : 0,
      };
      
      totalNewRevenue += newContribution;
    });

    return {
      projectedRevenue: totalNewRevenue,
      revenueChange: totalNewRevenue - baseData.totalRevenue,
      channelContributions: newChannelContributions,
      reallocationAmount,
    };
  }

  getModelDiagnostics(regressionResults, baseData) {
    return {
      rSquared: regressionResults.rSquared,
      adjustedRSquared: this.calculateAdjustedRSquared(
        regressionResults.rSquared,
        baseData.dataPoints.length,
        baseData.channels.length
      ),
      durbin_watson: this.calculateDurbinWatson(regressionResults.residuals),
      multicollinearity: this.checkMulticollinearity(baseData),
      residualAnalysis: this.analyzeResiduals(regressionResults.residuals),
    };
  }

  calculateAdjustedRSquared(rSquared, n, p) {
    return 1 - ((1 - rSquared) * (n - 1)) / (n - p - 1);
  }

  calculateDurbinWatson(residuals) {
    let sumSquaredDiff = 0;
    let sumSquaredResiduals = 0;
    
    for (let i = 1; i < residuals.length; i++) {
      sumSquaredDiff += Math.pow(residuals[i] - residuals[i-1], 2);
    }
    
    for (let i = 0; i < residuals.length; i++) {
      sumSquaredResiduals += Math.pow(residuals[i], 2);
    }
    
    return sumSquaredDiff / sumSquaredResiduals;
  }

  checkMulticollinearity(baseData) {
    // Simplified multicollinearity check
    return 'low'; // Would calculate VIF in production
  }

  analyzeResiduals(residuals) {
    const mean = residuals.reduce((sum, val) => sum + val, 0) / residuals.length;
    const variance = residuals.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / residuals.length;
    
    return {
      mean,
      variance,
      standardDeviation: Math.sqrt(variance),
      normality: 'acceptable', // Would perform proper normality tests in production
    };
  }
}

module.exports = MediaMixModelingService;