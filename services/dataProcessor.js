const fs = require('fs');
const csv = require('csv-parser');
const xlsx = require('xlsx');
const { v4: uuidv4 } = require('uuid');
const moment = require('moment');
const logger = require('../utils/logger');
const { Campaign, Touchpoint, FinancialTransaction, Company, Contact, Opportunity } = require('../models');
const attributionEngine = require('./attributionEngine');

class DataProcessor {
  constructor() {
    this.processingJobs = new Map();
    this.maxPreviewRows = 10;
  }

  // Process campaign data from uploaded files
  async processCampaignData(options) {
    const processingId = uuidv4();
    const { filePath, platform, dataType, dateColumn, mapping, originalName } = options;

    this.processingJobs.set(processingId, {
      id: processingId,
      type: 'campaign_data',
      status: 'processing',
      filename: originalName,
      startTime: new Date(),
      recordsProcessed: 0,
      recordsSkipped: 0,
      errors: [],
    });

    try {
      const rawData = await this.parseFile(filePath);
      const processedData = await this.processCampaignRows(rawData, platform, dataType, mapping);

      const job = this.processingJobs.get(processingId);
      job.status = 'completed';
      job.endTime = new Date();
      job.recordsProcessed = processedData.recordsProcessed;
      job.recordsSkipped = processedData.recordsSkipped;
      job.errors = processedData.errors;

      return {
        processingId,
        recordsProcessed: processedData.recordsProcessed,
        recordsSkipped: processedData.recordsSkipped,
        errors: processedData.errors,
        preview: processedData.preview,
      };

    } catch (error) {
      const job = this.processingJobs.get(processingId);
      job.status = 'failed';
      job.endTime = new Date();
      job.error = error.message;
      
      logger.error('Campaign data processing failed:', error);
      throw error;
    }
  }

  // Process attribution/touchpoint data
  async processAttributionData(options) {
    const processingId = uuidv4();
    const { filePath, platform, mapping, originalName } = options;

    this.processingJobs.set(processingId, {
      id: processingId,
      type: 'attribution_data',
      status: 'processing',
      filename: originalName,
      startTime: new Date(),
      recordsProcessed: 0,
      recordsSkipped: 0,
      errors: [],
    });

    try {
      const rawData = await this.parseFile(filePath);
      const processedData = await this.processAttributionRows(rawData, platform, mapping);

      const job = this.processingJobs.get(processingId);
      job.status = 'completed';
      job.endTime = new Date();
      job.recordsProcessed = processedData.recordsProcessed;
      job.recordsSkipped = processedData.recordsSkipped;
      job.errors = processedData.errors;

      return {
        processingId,
        recordsProcessed: processedData.recordsProcessed,
        recordsSkipped: processedData.recordsSkipped,
        errors: processedData.errors,
        preview: processedData.preview,
      };

    } catch (error) {
      const job = this.processingJobs.get(processingId);
      job.status = 'failed';
      job.endTime = new Date();
      job.error = error.message;
      
      logger.error('Attribution data processing failed:', error);
      throw error;
    }
  }

  // Process revenue/conversion data
  async processRevenueData(options) {
    const processingId = uuidv4();
    const { filePath, dataType, mapping, originalName } = options;

    this.processingJobs.set(processingId, {
      id: processingId,
      type: 'revenue_data',
      status: 'processing',
      filename: originalName,
      startTime: new Date(),
      recordsProcessed: 0,
      recordsSkipped: 0,
      errors: [],
    });

    try {
      const rawData = await this.parseFile(filePath);
      const processedData = await this.processRevenueRows(rawData, dataType, mapping);

      const job = this.processingJobs.get(processingId);
      job.status = 'completed';
      job.endTime = new Date();
      job.recordsProcessed = processedData.recordsProcessed;
      job.recordsSkipped = processedData.recordsSkipped;
      job.errors = processedData.errors;

      return {
        processingId,
        recordsProcessed: processedData.recordsProcessed,
        recordsSkipped: processedData.recordsSkipped,
        errors: processedData.errors,
        preview: processedData.preview,
      };

    } catch (error) {
      const job = this.processingJobs.get(processingId);
      job.status = 'failed';
      job.endTime = new Date();
      job.error = error.message;
      
      logger.error('Revenue data processing failed:', error);
      throw error;
    }
  }

  // Parse uploaded file (CSV, Excel, JSON)
  async parseFile(filePath) {
    const extension = filePath.toLowerCase().split('.').pop();
    
    switch (extension) {
      case 'csv':
        return this.parseCsvFile(filePath);
      case 'xlsx':
      case 'xls':
        return this.parseExcelFile(filePath);
      case 'json':
        return this.parseJsonFile(filePath);
      default:
        throw new Error(`Unsupported file format: ${extension}`);
    }
  }

  // Parse CSV file
  async parseCsvFile(filePath) {
    return new Promise((resolve, reject) => {
      const results = [];
      
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (row) => {
          results.push(row);
        })
        .on('end', () => {
          resolve(results);
        })
        .on('error', (error) => {
          reject(error);
        });
    });
  }

  // Parse Excel file
  async parseExcelFile(filePath) {
    try {
      const workbook = xlsx.readFile(filePath);
      const sheetName = workbook.SheetNames[0]; // Use first sheet
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(worksheet);
      return data;
    } catch (error) {
      throw new Error(`Failed to parse Excel file: ${error.message}`);
    }
  }

  // Parse JSON file
  async parseJsonFile(filePath) {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const data = JSON.parse(content);
      return Array.isArray(data) ? data : [data];
    } catch (error) {
      throw new Error(`Failed to parse JSON file: ${error.message}`);
    }
  }

  // Process campaign data rows
  async processCampaignRows(rawData, platform, dataType, mapping) {
    const results = {
      recordsProcessed: 0,
      recordsSkipped: 0,
      errors: [],
      preview: [],
    };

    const campaignsToCreate = [];
    
    for (let i = 0; i < rawData.length; i++) {
      try {
        const row = rawData[i];
        const processedRow = this.mapCampaignRow(row, platform, dataType, mapping);
        
        if (this.validateCampaignRow(processedRow)) {
          campaignsToCreate.push(processedRow);
          results.recordsProcessed++;

          if (results.preview.length < this.maxPreviewRows) {
            results.preview.push(processedRow);
          }
        } else {
          results.recordsSkipped++;
          results.errors.push({
            row: i + 1,
            error: 'Invalid campaign data - missing required fields',
            data: row,
          });
        }
      } catch (error) {
        results.recordsSkipped++;
        results.errors.push({
          row: i + 1,
          error: error.message,
          data: rawData[i],
        });
      }
    }

    // Bulk create campaigns
    if (campaignsToCreate.length > 0) {
      try {
        await Campaign.bulkCreate(campaignsToCreate, {
          updateOnDuplicate: ['spend_total', 'impressions', 'clicks', 'conversions', 'updated_at']
        });
      } catch (error) {
        logger.error('Failed to bulk create campaigns:', error);
        throw new Error(`Database error: ${error.message}`);
      }
    }

    return results;
  }

  // Process attribution data rows
  async processAttributionRows(rawData, platform, mapping) {
    const results = {
      recordsProcessed: 0,
      recordsSkipped: 0,
      errors: [],
      preview: [],
    };

    const touchpointsToCreate = [];
    const processedUserIds = new Set();
    
    for (let i = 0; i < rawData.length; i++) {
      try {
        const row = rawData[i];
        const processedRow = this.mapAttributionRow(row, platform, mapping);
        
        if (this.validateAttributionRow(processedRow)) {
          touchpointsToCreate.push(processedRow);
          processedUserIds.add(processedRow.user_id);
          results.recordsProcessed++;

          if (results.preview.length < this.maxPreviewRows) {
            results.preview.push(processedRow);
          }
        } else {
          results.recordsSkipped++;
          results.errors.push({
            row: i + 1,
            error: 'Invalid attribution data - missing required fields',
            data: row,
          });
        }
      } catch (error) {
        results.recordsSkipped++;
        results.errors.push({
          row: i + 1,
          error: error.message,
          data: rawData[i],
        });
      }
    }

    // Bulk create touchpoints
    if (touchpointsToCreate.length > 0) {
      try {
        await Touchpoint.bulkCreate(touchpointsToCreate);
      } catch (error) {
        logger.error('Failed to bulk create touchpoints:', error);
        throw new Error(`Database error: ${error.message}`);
      }
    }

    return results;
  }

  // Process revenue data rows
  async processRevenueRows(rawData, dataType, mapping) {
    const results = {
      recordsProcessed: 0,
      recordsSkipped: 0,
      errors: [],
      preview: [],
    };

    const transactionsToCreate = [];
    
    for (let i = 0; i < rawData.length; i++) {
      try {
        const row = rawData[i];
        const processedRow = this.mapRevenueRow(row, dataType, mapping);
        
        if (this.validateRevenueRow(processedRow)) {
          transactionsToCreate.push(processedRow);
          results.recordsProcessed++;

          if (results.preview.length < this.maxPreviewRows) {
            results.preview.push(processedRow);
          }
        } else {
          results.recordsSkipped++;
          results.errors.push({
            row: i + 1,
            error: 'Invalid revenue data - missing required fields',
            data: row,
          });
        }
      } catch (error) {
        results.recordsSkipped++;
        results.errors.push({
          row: i + 1,
          error: error.message,
          data: rawData[i],
        });
      }
    }

    // Bulk create financial transactions
    if (transactionsToCreate.length > 0) {
      try {
        await FinancialTransaction.bulkCreate(transactionsToCreate, {
          updateOnDuplicate: ['net_amount', 'status', 'updated_at']
        });
      } catch (error) {
        logger.error('Failed to bulk create financial transactions:', error);
        throw new Error(`Database error: ${error.message}`);
      }
    }

    return results;
  }

  // Map campaign row data
  mapCampaignRow(row, platform, dataType, mapping) {
    const defaultMapping = {
      name: ['campaign_name', 'name', 'campaign'],
      platform: ['platform', 'source'],
      start_date: ['date', 'start_date', 'campaign_date'],
      spend_total: ['spend', 'cost', 'spend_total'],
      impressions: ['impressions', 'impr'],
      clicks: ['clicks', 'click'],
      conversions: ['conversions', 'conv'],
    };

    const finalMapping = { ...defaultMapping, ...mapping };
    const mappedRow = {};

    // Map each field
    Object.keys(finalMapping).forEach(field => {
      const possibleKeys = Array.isArray(finalMapping[field]) ? finalMapping[field] : [finalMapping[field]];
      
      for (const key of possibleKeys) {
        if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
          mappedRow[field] = row[key];
          break;
        }
      }
    });

    // Set defaults
    mappedRow.platform = mappedRow.platform || platform;
    mappedRow.status = mappedRow.status || 'active';
    mappedRow.type = mappedRow.type || dataType;

    // Parse numeric fields
    ['spend_total', 'impressions', 'clicks', 'conversions'].forEach(field => {
      if (mappedRow[field]) {
        mappedRow[field] = parseFloat(mappedRow[field]) || 0;
      }
    });

    // Parse dates
    if (mappedRow.start_date) {
      mappedRow.start_date = moment(mappedRow.start_date).format('YYYY-MM-DD');
    }

    return mappedRow;
  }

  // Map attribution row data
  mapAttributionRow(row, platform, mapping) {
    const defaultMapping = {
      timestamp: ['timestamp', 'date', 'time'],
      user_id: ['user_id', 'customer_id', 'visitor_id'],
      session_id: ['session_id', 'session'],
      channel: ['channel', 'source_channel'],
      utm_source: ['source', 'utm_source'],
      utm_medium: ['medium', 'utm_medium'],
      utm_campaign: ['campaign', 'utm_campaign'],
      type: ['touchpoint_type', 'type', 'event_type'],
    };

    const finalMapping = { ...defaultMapping, ...mapping };
    const mappedRow = {};

    // Map each field
    Object.keys(finalMapping).forEach(field => {
      const possibleKeys = Array.isArray(finalMapping[field]) ? finalMapping[field] : [finalMapping[field]];
      
      for (const key of possibleKeys) {
        if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
          mappedRow[field] = row[key];
          break;
        }
      }
    });

    // Set defaults
    mappedRow.platform = platform;
    mappedRow.type = mappedRow.type || 'interaction';

    // Parse timestamp
    if (mappedRow.timestamp) {
      mappedRow.timestamp = moment(mappedRow.timestamp).toISOString();
    }

    return mappedRow;
  }

  // Map revenue row data
  mapRevenueRow(row, dataType, mapping) {
    const defaultMapping = {
      transaction_date: ['date', 'transaction_date', 'purchase_date'],
      user_id: ['user_id', 'customer_id'],
      transaction_id: ['transaction_id', 'order_id'],
      gross_amount: ['amount', 'total', 'gross_amount'],
      net_amount: ['net_amount', 'revenue'],
      type: ['type', 'transaction_type'],
      status: ['status', 'payment_status'],
    };

    const finalMapping = { ...defaultMapping, ...mapping };
    const mappedRow = {};

    // Map each field
    Object.keys(finalMapping).forEach(field => {
      const possibleKeys = Array.isArray(finalMapping[field]) ? finalMapping[field] : [finalMapping[field]];
      
      for (const key of possibleKeys) {
        if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
          mappedRow[field] = row[key];
          break;
        }
      }
    });

    // Set defaults
    mappedRow.type = mappedRow.type || dataType;
    mappedRow.status = mappedRow.status || 'completed';
    mappedRow.currency = mappedRow.currency || 'USD';

    // Calculate net_amount if not provided
    if (!mappedRow.net_amount && mappedRow.gross_amount) {
      mappedRow.net_amount = mappedRow.gross_amount;
    }

    // Parse numeric fields
    ['gross_amount', 'net_amount'].forEach(field => {
      if (mappedRow[field]) {
        mappedRow[field] = parseFloat(mappedRow[field]) || 0;
      }
    });

    // Parse dates
    if (mappedRow.transaction_date) {
      mappedRow.transaction_date = moment(mappedRow.transaction_date).format('YYYY-MM-DD');
    }

    return mappedRow;
  }

  // Validate campaign row
  validateCampaignRow(row) {
    return row.name && row.platform && (row.spend_total || row.impressions);
  }

  // Validate attribution row
  validateAttributionRow(row) {
    return row.timestamp && row.user_id && row.channel;
  }

  // Validate revenue row
  validateRevenueRow(row) {
    return row.transaction_date && (row.gross_amount || row.net_amount);
  }

  // Get processing status
  async getProcessingStatus(processingId) {
    return this.processingJobs.get(processingId) || null;
  }

  // Clean up old processing jobs
  cleanupProcessingJobs(maxAge = 24 * 60 * 60 * 1000) { // 24 hours
    const now = new Date();
    
    for (const [id, job] of this.processingJobs) {
      if (job.endTime && (now - job.endTime) > maxAge) {
        this.processingJobs.delete(id);
      }
    }
  }
}

module.exports = DataProcessor;