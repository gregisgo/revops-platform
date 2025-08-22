const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { Company, Contact, Opportunity, FinancialTransaction } = require('../models');
const { Op } = require('../utils/database');
const logger = require('../utils/logger');

const router = express.Router();

// Validation middleware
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

// GET /companies - List all companies with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('search').optional().isLength({ min: 1 }).withMessage('Search term must not be empty'),
  query('lifecycle_stage').optional().isIn(['subscriber', 'lead', 'marketing_qualified_lead', 'sales_qualified_lead', 'opportunity', 'customer', 'evangelist', 'other']),
  query('sort_by').optional().isIn(['name', 'created_at', 'last_activity_date', 'annual_revenue']),
  query('sort_order').optional().isIn(['asc', 'desc']),
], handleValidationErrors, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      lifecycle_stage,
      sort_by = 'name',
      sort_order = 'asc'
    } = req.query;

    const offset = (page - 1) * limit;
    const whereClause = {};
    
    // Build search conditions
    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { domain: { [Op.iLike]: `%${search}%` } },
        { industry: { [Op.iLike]: `%${search}%` } },
      ];
    }
    
    if (lifecycle_stage) {
      whereClause.lifecycle_stage = lifecycle_stage;
    }

    const { count, rows: companies } = await Company.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [[sort_by, sort_order.toUpperCase()]],
      include: [
        {
          model: Contact,
          as: 'contacts',
          attributes: ['id', 'first_name', 'last_name', 'email', 'is_primary_contact'],
          where: { is_primary_contact: true },
          required: false,
        },
        {
          model: Opportunity,
          as: 'opportunities',
          attributes: ['id', 'name', 'stage', 'amount'],
          where: { stage: { [Op.notIn]: ['closed_won', 'closed_lost'] } },
          required: false,
        },
      ],
    });

    logger.info(`Retrieved ${companies.length} companies`, {
      page,
      limit,
      total: count,
      search,
      lifecycle_stage,
    });

    res.json({
      success: true,
      data: companies,
      pagination: {
        current_page: parseInt(page),
        per_page: parseInt(limit),
        total_items: count,
        total_pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Error retrieving companies:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve companies',
    });
  }
});

// GET /companies/:id - Get a specific company with detailed information
router.get('/:id', [
  param('id').isUUID().withMessage('Company ID must be a valid UUID'),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;

    const company = await Company.findByPk(id, {
      include: [
        {
          model: Contact,
          as: 'contacts',
          order: [['is_primary_contact', 'DESC'], ['created_at', 'ASC']],
        },
        {
          model: Opportunity,
          as: 'opportunities',
          include: [
            {
              model: Contact,
              as: 'primaryContact',
              attributes: ['id', 'first_name', 'last_name', 'email'],
            },
          ],
          order: [['created_at', 'DESC']],
        },
        {
          model: FinancialTransaction,
          as: 'transactions',
          where: { type: 'revenue' },
          required: false,
          order: [['transaction_date', 'DESC']],
          limit: 10,
        },
      ],
    });

    if (!company) {
      return res.status(404).json({
        error: true,
        message: 'Company not found',
      });
    }

    // Calculate additional metrics
    const totalRevenue = await FinancialTransaction.sum('net_amount', {
      where: {
        company_id: id,
        type: 'revenue',
        status: 'paid',
      },
    });

    const openOpportunityValue = await Opportunity.sum('amount', {
      where: {
        company_id: id,
        stage: { [Op.notIn]: ['closed_won', 'closed_lost'] },
      },
    });

    logger.info(`Retrieved company details`, { company_id: id });

    res.json({
      success: true,
      data: {
        ...company.toJSON(),
        metrics: {
          total_revenue: totalRevenue || 0,
          open_opportunity_value: openOpportunityValue || 0,
          contact_count: company.contacts?.length || 0,
          opportunity_count: company.opportunities?.length || 0,
        },
      },
    });
  } catch (error) {
    logger.error('Error retrieving company:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve company',
    });
  }
});

// POST /companies - Create a new company
router.post('/', [
  body('name').notEmpty().withMessage('Company name is required'),
  body('domain').optional().isURL({ require_protocol: false }).withMessage('Domain must be a valid URL'),
  body('industry').optional().isLength({ max: 100 }).withMessage('Industry must be less than 100 characters'),
  body('employee_count').optional().isInt({ min: 0 }).withMessage('Employee count must be a positive integer'),
  body('annual_revenue').optional().isDecimal({ decimal_digits: '0,2' }).withMessage('Annual revenue must be a valid decimal'),
  body('lifecycle_stage').optional().isIn(['subscriber', 'lead', 'marketing_qualified_lead', 'sales_qualified_lead', 'opportunity', 'customer', 'evangelist', 'other']),
], handleValidationErrors, async (req, res) => {
  try {
    const companyData = req.body;
    companyData.created_by = req.user?.id; // Assuming auth middleware sets req.user

    // Check if company with domain already exists
    if (companyData.domain) {
      const existingCompany = await Company.findOne({
        where: { domain: companyData.domain },
      });

      if (existingCompany) {
        return res.status(409).json({
          error: true,
          message: 'Company with this domain already exists',
          existing_company_id: existingCompany.id,
        });
      }
    }

    const company = await Company.create(companyData);

    logger.info('Company created successfully', {
      company_id: company.id,
      name: company.name,
      domain: company.domain,
    });

    // Broadcast real-time update
    req.app.get('broadcast')('company_created', {
      id: company.id,
      name: company.name,
      lifecycle_stage: company.lifecycle_stage,
    });

    res.status(201).json({
      success: true,
      data: company,
      message: 'Company created successfully',
    });
  } catch (error) {
    logger.error('Error creating company:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to create company',
    });
  }
});

// PUT /companies/:id - Update a company
router.put('/:id', [
  param('id').isUUID().withMessage('Company ID must be a valid UUID'),
  body('name').optional().notEmpty().withMessage('Company name cannot be empty'),
  body('domain').optional().isURL({ require_protocol: false }).withMessage('Domain must be a valid URL'),
  body('industry').optional().isLength({ max: 100 }).withMessage('Industry must be less than 100 characters'),
  body('employee_count').optional().isInt({ min: 0 }).withMessage('Employee count must be a positive integer'),
  body('annual_revenue').optional().isDecimal({ decimal_digits: '0,2' }).withMessage('Annual revenue must be a valid decimal'),
  body('lifecycle_stage').optional().isIn(['subscriber', 'lead', 'marketing_qualified_lead', 'sales_qualified_lead', 'opportunity', 'customer', 'evangelist', 'other']),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    updateData.updated_by = req.user?.id;

    const company = await Company.findByPk(id);
    if (!company) {
      return res.status(404).json({
        error: true,
        message: 'Company not found',
      });
    }

    // Check for domain conflicts if domain is being updated
    if (updateData.domain && updateData.domain !== company.domain) {
      const existingCompany = await Company.findOne({
        where: {
          domain: updateData.domain,
          id: { [Op.ne]: id },
        },
      });

      if (existingCompany) {
        return res.status(409).json({
          error: true,
          message: 'Another company with this domain already exists',
        });
      }
    }

    await company.update(updateData);

    logger.info('Company updated successfully', {
      company_id: id,
      updated_fields: Object.keys(updateData),
    });

    // Broadcast real-time update
    req.app.get('broadcast')('company_updated', {
      id: company.id,
      name: company.name,
      lifecycle_stage: company.lifecycle_stage,
    });

    res.json({
      success: true,
      data: company,
      message: 'Company updated successfully',
    });
  } catch (error) {
    logger.error('Error updating company:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to update company',
    });
  }
});

// DELETE /companies/:id - Soft delete a company
router.delete('/:id', [
  param('id').isUUID().withMessage('Company ID must be a valid UUID'),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;

    const company = await Company.findByPk(id);
    if (!company) {
      return res.status(404).json({
        error: true,
        message: 'Company not found',
      });
    }

    await company.destroy();

    logger.info('Company deleted successfully', {
      company_id: id,
      name: company.name,
    });

    // Broadcast real-time update
    req.app.get('broadcast')('company_deleted', { id });

    res.json({
      success: true,
      message: 'Company deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting company:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to delete company',
    });
  }
});

module.exports = router;