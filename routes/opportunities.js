const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { Opportunity, Company, Contact, Campaign, Touchpoint } = require('../models');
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

// GET /opportunities - Pipeline overview
router.get('/', async (req, res) => {
  try {
    const { stage, owner_id, date_range } = req.query;
    const whereClause = {};

    if (stage) whereClause.stage = stage;
    if (owner_id) whereClause.owner_id = owner_id;

    const opportunities = await Opportunity.findAll({
      where: whereClause,
      include: [
        { model: Company, as: 'company', attributes: ['id', 'name'] },
        { model: Contact, as: 'primaryContact', attributes: ['id', 'first_name', 'last_name', 'email'] },
      ],
      order: [['expected_close_date', 'ASC']],
    });

    // Calculate pipeline metrics
    const pipelineMetrics = {
      total_value: opportunities.reduce((sum, opp) => sum + parseFloat(opp.amount), 0),
      weighted_value: opportunities.reduce((sum, opp) => sum + opp.calculateWeightedAmount(), 0),
      count: opportunities.length,
      stages: {},
    };

    opportunities.forEach(opp => {
      if (!pipelineMetrics.stages[opp.stage]) {
        pipelineMetrics.stages[opp.stage] = { count: 0, value: 0 };
      }
      pipelineMetrics.stages[opp.stage].count++;
      pipelineMetrics.stages[opp.stage].value += parseFloat(opp.amount);
    });

    res.json({
      success: true,
      data: opportunities,
      metrics: pipelineMetrics,
    });
  } catch (error) {
    logger.error('Error retrieving opportunities:', error);
    res.status(500).json({ error: true, message: 'Failed to retrieve opportunities' });
  }
});

// POST /opportunities
router.post('/', [
  body('name').notEmpty(),
  body('company_id').isUUID(),
  body('amount').isDecimal(),
  body('expected_close_date').isISO8601(),
], handleValidationErrors, async (req, res) => {
  try {
    const opportunity = await Opportunity.create(req.body);
    
    logger.info('Opportunity created', { 
      opportunity_id: opportunity.id, 
      amount: opportunity.amount 
    });
    
    req.app.get('broadcast')('opportunity_created', opportunity);

    res.status(201).json({ success: true, data: opportunity });
  } catch (error) {
    logger.error('Error creating opportunity:', error);
    res.status(500).json({ error: true, message: 'Failed to create opportunity' });
  }
});

// PUT /opportunities/:id/stage
router.put('/:id/stage', [
  param('id').isUUID(),
  body('stage').isIn(['prospecting', 'qualification', 'needs_analysis', 'value_proposition', 'decision_makers', 'proposal', 'negotiation', 'closed_won', 'closed_lost']),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { stage } = req.body;

    const opportunity = await Opportunity.findByPk(id);
    if (!opportunity) {
      return res.status(404).json({ error: true, message: 'Opportunity not found' });
    }

    await opportunity.updateStage(stage);
    
    logger.info('Opportunity stage updated', { 
      opportunity_id: id, 
      old_stage: opportunity.stage,
      new_stage: stage 
    });
    
    req.app.get('broadcast')('opportunity_stage_updated', { id, stage });

    res.json({ success: true, data: opportunity });
  } catch (error) {
    logger.error('Error updating opportunity stage:', error);
    res.status(500).json({ error: true, message: 'Failed to update opportunity stage' });
  }
});

module.exports = router;