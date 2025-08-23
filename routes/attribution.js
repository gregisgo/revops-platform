const express = require('express');
const router = express.Router();

// Attribution Models
const attributionModels = {
  FIRST_TOUCH: 'first_touch',
  LAST_TOUCH: 'last_touch',
  LINEAR: 'linear',
  TIME_DECAY: 'time_decay',
  U_SHAPED: 'u_shaped',
  W_SHAPED: 'w_shaped'
};

// Mock data for demonstration
const mockTouchpoints = [
  { id: 1, channel: 'Google Ads', timestamp: '2024-01-01', cost: 500, conversions: 5 },
  { id: 2, channel: 'Facebook', timestamp: '2024-01-02', cost: 300, conversions: 3 },
  { id: 3, channel: 'Email', timestamp: '2024-01-03', cost: 100, conversions: 8 },
  { id: 4, channel: 'Organic Search', timestamp: '2024-01-04', cost: 0, conversions: 12 },
  { id: 5, channel: 'LinkedIn', timestamp: '2024-01-05', cost: 400, conversions: 2 }
];

// Calculate attribution based on model
function calculateAttribution(touchpoints, model, totalRevenue = 10000) {
  const results = touchpoints.map(tp => ({
    ...tp,
    attributedRevenue: 0,
    attributedConversions: 0,
    roas: 0,
    cpa: 0
  }));

  const totalConversions = touchpoints.reduce((sum, tp) => sum + tp.conversions, 0);

  switch (model) {
    case attributionModels.FIRST_TOUCH:
      results[0].attributedRevenue = totalRevenue;
      results[0].attributedConversions = totalConversions;
      break;

    case attributionModels.LAST_TOUCH:
      results[results.length - 1].attributedRevenue = totalRevenue;
      results[results.length - 1].attributedConversions = totalConversions;
      break;

    case attributionModels.LINEAR:
      const equalShare = totalRevenue / touchpoints.length;
      const equalConversions = totalConversions / touchpoints.length;
      results.forEach(result => {
        result.attributedRevenue = equalShare;
        result.attributedConversions = equalConversions;
      });
      break;

    case attributionModels.TIME_DECAY:
      let totalWeight = 0;
      const weights = touchpoints.map((_, index) => {
        const weight = Math.pow(2, index);
        totalWeight += weight;
        return weight;
      });
      
      results.forEach((result, index) => {
        const proportion = weights[index] / totalWeight;
        result.attributedRevenue = totalRevenue * proportion;
        result.attributedConversions = totalConversions * proportion;
      });
      break;

    case attributionModels.U_SHAPED:
      results[0].attributedRevenue = totalRevenue * 0.4;
      results[0].attributedConversions = totalConversions * 0.4;
      results[results.length - 1].attributedRevenue = totalRevenue * 0.4;
      results[results.length - 1].attributedConversions = totalConversions * 0.4;
      
      const middleShare = totalRevenue * 0.2 / Math.max(1, touchpoints.length - 2);
      const middleConversions = totalConversions * 0.2 / Math.max(1, touchpoints.length - 2);
      for (let i = 1; i < results.length - 1; i++) {
        results[i].attributedRevenue = middleShare;
        results[i].attributedConversions = middleConversions;
      }
      break;
  }

  // Calculate ROAS and CPA
  results.forEach(result => {
    result.roas = result.cost > 0 ? result.attributedRevenue / result.cost : 0;
    result.cpa = result.attributedConversions > 0 ? result.cost / result.attributedConversions : 0;
  });

  return results;
}

// Get attribution analysis
router.get('/analyze', (req, res) => {
  const model = req.query.model || attributionModels.LINEAR;
  const totalRevenue = parseFloat(req.query.revenue) || 10000;

  if (!Object.values(attributionModels).includes(model)) {
    return res.status(400).json({ error: 'Invalid attribution model' });
  }

  const results = calculateAttribution(mockTouchpoints, model, totalRevenue);
  
  const summary = {
    model,
    totalRevenue,
    totalCost: mockTouchpoints.reduce((sum, tp) => sum + tp.cost, 0),
    totalConversions: mockTouchpoints.reduce((sum, tp) => sum + tp.conversions, 0),
    overallRoas: 0,
    channelBreakdown: results
  };

  summary.overallRoas = summary.totalCost > 0 ? summary.totalRevenue / summary.totalCost : 0;

  res.json(summary);
});

// Get available attribution models
router.get('/models', (req, res) => {
  res.json({
    models: Object.values(attributionModels),
    descriptions: {
      [attributionModels.FIRST_TOUCH]: 'All credit to the first touchpoint',
      [attributionModels.LAST_TOUCH]: 'All credit to the last touchpoint',
      [attributionModels.LINEAR]: 'Equal credit to all touchpoints',
      [attributionModels.TIME_DECAY]: 'More credit to recent touchpoints',
      [attributionModels.U_SHAPED]: '40% to first and last, 20% split among middle',
      [attributionModels.W_SHAPED]: 'Weighted toward first, middle conversion, and last touchpoints'
    }
  });
});

// Compare multiple attribution models
router.get('/compare', (req, res) => {
  const totalRevenue = parseFloat(req.query.revenue) || 10000;
  const modelsToCompare = req.query.models ? 
    req.query.models.split(',') : 
    Object.values(attributionModels);

  const comparison = {};
  
  modelsToCompare.forEach(model => {
    if (Object.values(attributionModels).includes(model)) {
      comparison[model] = calculateAttribution(mockTouchpoints, model, totalRevenue);
    }
  });

  res.json({
    totalRevenue,
    comparison,
    insights: {
      mostCreditedChannel: 'Analysis of which channels get most credit across models',
      modelVariance: 'How much attribution varies by model',
      recommendation: 'Suggested model based on business objectives'
    }
  });
});

module.exports = router;