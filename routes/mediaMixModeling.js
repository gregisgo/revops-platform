const express = require('express');
const router = express.Router();
const { MediaMixModel, MarketingChannel, ChannelSpend, RevenueData } = require('../models');
const { Op } = require('sequelize');

// GET /api/mmm/models - Get all MMM models
router.get('/models', async (req, res) => {
  try {
    const { status, limit = 20, offset = 0 } = req.query;
    
    const where = {};
    if (status) where.status = status;

    const models = await MediaMixModel.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']],
      attributes: [
        'id', 'name', 'description', 'status', 'model_type',
        'start_date', 'end_date', 'r_squared', 'mape', 'durbin_watson',
        'created_at', 'created_by'
      ]
    });

    res.json({
      models: models.rows,
      total: models.count,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    console.error('Error fetching MMM models:', error);
    res.status(500).json({ error: 'Failed to fetch MMM models' });
  }
});

// GET /api/mmm/models/latest - Get latest completed model
router.get('/models/latest', async (req, res) => {
  try {
    const latestModel = await MediaMixModel.getLatestModel();
    
    if (!latestModel) {
      return res.status(404).json({ error: 'No completed models found' });
    }

    res.json(latestModel);
  } catch (error) {
    console.error('Error fetching latest model:', error);
    res.status(500).json({ error: 'Failed to fetch latest model' });
  }
});

// GET /api/mmm/models/:id - Get specific MMM model with full details
router.get('/models/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const model = await MediaMixModel.findByPk(id);
    if (!model) {
      return res.status(404).json({ error: 'MMM model not found' });
    }

    res.json(model);
  } catch (error) {
    console.error('Error fetching MMM model:', error);
    res.status(500).json({ error: 'Failed to fetch MMM model' });
  }
});

// GET /api/mmm/models/:id/insights - Generate business insights from model
router.get('/models/:id/insights', async (req, res) => {
  try {
    const { id } = req.params;
    
    const model = await MediaMixModel.findByPk(id);
    if (!model) {
      return res.status(404).json({ error: 'MMM model not found' });
    }

    if (model.status !== 'completed') {
      return res.status(400).json({ error: 'Model must be completed to generate insights' });
    }

    const insights = model.generateInsights();
    res.json({
      model_id: id,
      model_name: model.name,
      generated_at: new Date(),
      ...insights
    });
  } catch (error) {
    console.error('Error generating model insights:', error);
    res.status(500).json({ error: 'Failed to generate model insights' });
  }
});

// POST /api/mmm/models/:id/scenarios - Run scenario analysis
router.post('/models/:id/scenarios', async (req, res) => {
  try {
    const { id } = req.params;
    const { scenarios } = req.body;
    
    if (!scenarios || !Array.isArray(scenarios)) {
      return res.status(400).json({ error: 'Scenarios array is required' });
    }

    const model = await MediaMixModel.findByPk(id);
    if (!model) {
      return res.status(404).json({ error: 'MMM model not found' });
    }

    if (model.status !== 'completed') {
      return res.status(400).json({ error: 'Model must be completed to run scenarios' });
    }

    const scenarioResults = model.runScenarioAnalysis(scenarios);
    res.json({
      model_id: id,
      scenarios_analyzed: scenarios.length,
      results: scenarioResults
    });
  } catch (error) {
    console.error('Error running scenario analysis:', error);
    res.status(500).json({ error: 'Failed to run scenario analysis' });
  }
});

// POST /api/mmm/models/compare - Compare multiple models
router.post('/models/compare', async (req, res) => {
  try {
    const { model_ids } = req.body;
    
    if (!model_ids || !Array.isArray(model_ids)) {
      return res.status(400).json({ error: 'Model IDs array is required' });
    }

    const comparison = await MediaMixModel.compareModels(model_ids);
    res.json({
      models_compared: model_ids.length,
      comparison_date: new Date(),
      models: comparison
    });
  } catch (error) {
    console.error('Error comparing models:', error);
    res.status(500).json({ error: 'Failed to compare models' });
  }
});

// POST /api/mmm/models - Create and train new MMM model
router.post('/models', async (req, res) => {
  try {
    const {
      name,
      description,
      start_date,
      end_date,
      channel_ids,
      model_type = 'ridge',
      granularity = 'daily',
      external_factors = {},
      created_by
    } = req.body;

    // Validate required fields
    if (!name || !start_date || !end_date) {
      return res.status(400).json({ error: 'Name, start_date, and end_date are required' });
    }

    // Create the model record
    const model = await MediaMixModel.create({
      name,
      description,
      start_date,
      end_date,
      granularity,
      channels_included: channel_ids || [],
      external_factors,
      model_type,
      status: 'training',
      created_by
    });

    // In a real implementation, you would trigger the actual MMM training here
    // For now, we'll simulate a quick training process
    setTimeout(async () => {
      try {
        // Simulate model training completion with mock results
        await model.update({
          status: 'completed',
          r_squared: 0.75 + Math.random() * 0.2, // Mock R-squared between 0.75-0.95
          mape: 10 + Math.random() * 15, // Mock MAPE between 10-25%
          durbin_watson: 1.8 + Math.random() * 0.4, // Mock DW statistic
          training_time_seconds: 120 + Math.random() * 180,
          channel_contributions: {
            // Mock channel contributions
            'paid_search': { total_contribution: 125000, roas: 3.2, efficiency: 0.85 },
            'paid_social': { total_contribution: 98000, roas: 2.8, efficiency: 0.72 },
            'display': { total_contribution: 45000, roas: 1.9, efficiency: 0.61 }
          },
          optimal_budget_allocation: {
            'paid_search': 45000,
            'paid_social': 35000,
            'display': 20000
          },
          incrementality_scores: {
            'paid_search': 0.78,
            'paid_social': 0.65,
            'display': 0.42
          }
        });
      } catch (updateError) {
        console.error('Error updating model after training:', updateError);
        await model.update({ status: 'failed' });
      }
    }, 2000); // Simulate 2-second training time

    res.status(201).json({
      message: 'MMM model training started',
      model: {
        id: model.id,
        name: model.name,
        status: model.status,
        created_at: model.created_at
      }
    });
  } catch (error) {
    console.error('Error creating MMM model:', error);
    res.status(500).json({ error: 'Failed to create MMM model' });
  }
});

// PUT /api/mmm/models/:id - Update MMM model
router.put('/models/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    
    // Prevent updating certain fields after model is completed
    const restrictedFields = ['channel_contributions', 'coefficient_matrix', 'r_squared', 'mape'];
    const model = await MediaMixModel.findByPk(id);
    
    if (model && model.status === 'completed') {
      restrictedFields.forEach(field => {
        if (updateData[field]) {
          delete updateData[field];
        }
      });
    }

    const [updatedCount] = await MediaMixModel.update(updateData, {
      where: { id }
    });

    if (updatedCount === 0) {
      return res.status(404).json({ error: 'MMM model not found' });
    }

    const updatedModel = await MediaMixModel.findByPk(id);
    res.json(updatedModel);
  } catch (error) {
    console.error('Error updating MMM model:', error);
    res.status(500).json({ error: 'Failed to update MMM model' });
  }
});

// DELETE /api/mmm/models/:id - Archive MMM model
router.delete('/models/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const model = await MediaMixModel.findByPk(id);
    if (!model) {
      return res.status(404).json({ error: 'MMM model not found' });
    }

    await model.update({ status: 'archived' });
    res.json({ message: 'MMM model archived successfully' });
  } catch (error) {
    console.error('Error archiving MMM model:', error);
    res.status(500).json({ error: 'Failed to archive MMM model' });
  }
});

module.exports = router;