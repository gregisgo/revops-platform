const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { Attribution, Opportunity } = require('../models');
const attributionEngine = require('../services/attributionEngine');
const { Op } = require('../utils/database');
const logger = require('../utils/logger');

const router = express.Router();

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: true,
      message: 'Validation failed',
      details: errors.array(),
    });
  }
  next();
};

// GET /attribution/opportunity/:id
router.get('/opportunity/:id', [
  param('id').isUUID(),
  query('model').optional().isIn(['first_touch', 'last_touch', 'linear', 'time_decay', 'position_based']),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { model = 'linear' } = req.query;

    const summary = await attributionEngine.getAttributionSummary(id, model);

    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    logger.error('Error retrieving attribution summary:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve attribution summary',
    });
  }
});

// POST /attribution/process/:id
router.post('/process/:id', [
  param('id').isUUID(),
  body('models').optional().isArray(),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { models } = req.body;

    const opportunity = await Opportunity.findByPk(id);
    if (!opportunity) {
      return res.status(404).json({
        error: true,
        message: 'Opportunity not found',
      });
    }

    // Queue for processing
    attributionEngine.queueAttribution(id, models);

    logger.attribution('Attribution processing queued', {
      opportunity_id: id,
      models: models || 'all',
    });

    res.json({
      success: true,
      message: 'Attribution processing queued successfully',
    });
  } catch (error) {
    logger.error('Error queuing attribution:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to queue attribution processing',
    });
  }
});

// GET /attribution/channel-performance
router.get('/channel-performance', [
  query('model').optional().isIn(['first_touch', 'last_touch', 'linear', 'time_decay', 'position_based']),
  query('start_date').optional().isISO8601(),
  query('end_date').optional().isISO8601(),
], handleValidationErrors, async (req, res) => {
  try {
    const { model = 'linear', start_date, end_date } = req.query;
    
    const dateRange = {};
    if (start_date && end_date) {
      dateRange.start = start_date;
      dateRange.end = end_date;
    }

    const performance = await Attribution.getChannelPerformance(model, dateRange);

    res.json({
      success: true,
      data: performance,
      model,
      date_range: dateRange,
    });
  } catch (error) {
    logger.error('Error retrieving channel performance:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve channel performance',
    });
  }
});

// POST /attribution/reprocess
router.post('/reprocess', [
  body('start_date').isISO8601(),
  body('end_date').isISO8601(),
  body('models').optional().isArray(),
], handleValidationErrors, async (req, res) => {
  try {
    const { start_date, end_date, models } = req.body;

    await attributionEngine.reprocessAttributions(start_date, end_date, models);

    logger.attribution('Bulk reprocessing started', {
      start_date,
      end_date,
      models: models || 'all',
    });

    res.json({
      success: true,
      message: 'Bulk attribution reprocessing started',
    });
  } catch (error) {
    logger.error('Error starting bulk reprocessing:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to start bulk reprocessing',
    });
  }
});

module.exports = router;