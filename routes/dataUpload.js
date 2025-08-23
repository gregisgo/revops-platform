const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');
const { validationResult, body } = require('express-validator');
const logger = require('../utils/logger');
const DataProcessor = require('../services/dataProcessor');
const MediaMixModelingService = require('../services/mediaMixModeling');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `${file.fieldname}-${uniqueSuffix}-${file.originalname}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept CSV, Excel, and JSON files
    if (file.mimetype === 'text/csv' || 
        file.mimetype === 'application/vnd.ms-excel' ||
        file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        file.mimetype === 'application/json') {
      cb(null, true);
    } else {
      cb(new Error('Only CSV, Excel, and JSON files are allowed'), false);
    }
  }
});

// POST /data-upload/campaign-data - Upload campaign performance data
router.post('/campaign-data', upload.single('file'), [
  body('platform').notEmpty().withMessage('Platform is required'),
  body('dataType').isIn(['performance', 'spend', 'impressions']).withMessage('Invalid data type'),
  body('dateColumn').optional().isString(),
  body('mapping').optional().isJSON(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: true,
        message: 'No file uploaded',
      });
    }

    const { platform, dataType, dateColumn, mapping } = req.body;
    
    logger.info('Processing campaign data upload', {
      filename: req.file.originalname,
      platform,
      dataType,
      size: req.file.size,
    });

    // Process the uploaded file
    const processor = new DataProcessor();
    const result = await processor.processCampaignData({
      filePath: req.file.path,
      platform,
      dataType,
      dateColumn,
      mapping: mapping ? JSON.parse(mapping) : null,
      originalName: req.file.originalname,
    });

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      success: true,
      message: 'Campaign data processed successfully',
      data: {
        recordsProcessed: result.recordsProcessed,
        recordsSkipped: result.recordsSkipped,
        errors: result.errors,
        dataPreview: result.preview,
        processingId: result.processingId,
      },
    });

  } catch (error) {
    logger.error('Error processing campaign data upload:', error);
    
    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      error: true,
      message: 'Failed to process campaign data',
      details: error.message,
    });
  }
});

// POST /data-upload/attribution-data - Upload attribution/touchpoint data
router.post('/attribution-data', upload.single('file'), [
  body('platform').notEmpty().withMessage('Platform is required'),
  body('mapping').optional().isJSON(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: true,
        message: 'No file uploaded',
      });
    }

    const { platform, mapping } = req.body;
    
    logger.info('Processing attribution data upload', {
      filename: req.file.originalname,
      platform,
      size: req.file.size,
    });

    const processor = new DataProcessor();
    const result = await processor.processAttributionData({
      filePath: req.file.path,
      platform,
      mapping: mapping ? JSON.parse(mapping) : null,
      originalName: req.file.originalname,
    });

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      success: true,
      message: 'Attribution data processed successfully',
      data: {
        recordsProcessed: result.recordsProcessed,
        recordsSkipped: result.recordsSkipped,
        errors: result.errors,
        dataPreview: result.preview,
        processingId: result.processingId,
      },
    });

  } catch (error) {
    logger.error('Error processing attribution data upload:', error);
    
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      error: true,
      message: 'Failed to process attribution data',
      details: error.message,
    });
  }
});

// POST /data-upload/revenue-data - Upload revenue/conversion data
router.post('/revenue-data', upload.single('file'), [
  body('dataType').isIn(['conversions', 'revenue', 'transactions']).withMessage('Invalid data type'),
  body('mapping').optional().isJSON(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: true,
        message: 'No file uploaded',
      });
    }

    const { dataType, mapping } = req.body;
    
    logger.info('Processing revenue data upload', {
      filename: req.file.originalname,
      dataType,
      size: req.file.size,
    });

    const processor = new DataProcessor();
    const result = await processor.processRevenueData({
      filePath: req.file.path,
      dataType,
      mapping: mapping ? JSON.parse(mapping) : null,
      originalName: req.file.originalname,
    });

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      success: true,
      message: 'Revenue data processed successfully',
      data: {
        recordsProcessed: result.recordsProcessed,
        recordsSkipped: result.recordsSkipped,
        errors: result.errors,
        dataPreview: result.preview,
        processingId: result.processingId,
      },
    });

  } catch (error) {
    logger.error('Error processing revenue data upload:', error);
    
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      error: true,
      message: 'Failed to process revenue data',
      details: error.message,
    });
  }
});

// GET /data-upload/template/:type - Download data upload templates
router.get('/template/:type', (req, res) => {
  try {
    const { type } = req.params;
    const templates = {
      'campaign-data': {
        filename: 'campaign_data_template.csv',
        headers: ['date', 'campaign_name', 'platform', 'spend', 'impressions', 'clicks', 'conversions'],
        example: ['2024-01-01', 'Holiday Campaign', 'google_ads', '1000', '50000', '2500', '25'],
      },
      'attribution-data': {
        filename: 'attribution_data_template.csv',
        headers: ['timestamp', 'user_id', 'session_id', 'channel', 'source', 'medium', 'campaign', 'touchpoint_type'],
        example: ['2024-01-01 14:30:00', 'user123', 'session456', 'paid_search', 'google', 'cpc', 'holiday_campaign', 'click'],
      },
      'revenue-data': {
        filename: 'revenue_data_template.csv',
        headers: ['date', 'user_id', 'transaction_id', 'amount', 'type', 'status'],
        example: ['2024-01-01', 'user123', 'txn_789', '299.99', 'revenue', 'completed'],
      },
    };

    const template = templates[type];
    if (!template) {
      return res.status(404).json({
        error: true,
        message: 'Template not found',
      });
    }

    // Create CSV content
    const csvContent = [
      template.headers.join(','),
      template.example.join(','),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${template.filename}"`);
    res.send(csvContent);

  } catch (error) {
    logger.error('Error generating template:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate template',
    });
  }
});

// GET /data-upload/processing/:id - Get processing status
router.get('/processing/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const processor = new DataProcessor();
    const status = await processor.getProcessingStatus(id);

    if (!status) {
      return res.status(404).json({
        error: true,
        message: 'Processing job not found',
      });
    }

    res.json({
      success: true,
      data: status,
    });

  } catch (error) {
    logger.error('Error getting processing status:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to get processing status',
    });
  }
});

// POST /data-upload/media-mix-modeling - Run media mix modeling analysis
router.post('/media-mix-modeling', [
  body('dateRange').notEmpty().withMessage('Date range is required'),
  body('channels').isArray().withMessage('Channels must be an array'),
  body('revenueMetric').notEmpty().withMessage('Revenue metric is required'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { dateRange, channels, revenueMetric, adstockParams, saturationType } = req.body;
    
    logger.info('Starting media mix modeling analysis', {
      dateRange,
      channels: channels.length,
      revenueMetric,
    });

    const mmm = new MediaMixModelingService();
    const result = await mmm.runMediaMixModel({
      dateRange,
      channels,
      revenueMetric,
      adstockParams,
      saturationType,
    });

    res.json({
      success: true,
      message: 'Media mix modeling completed',
      data: result,
    });

  } catch (error) {
    logger.error('Error in media mix modeling:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to run media mix modeling',
      details: error.message,
    });
  }
});

module.exports = router;