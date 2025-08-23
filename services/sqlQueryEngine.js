const { QueryTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const logger = require('../utils/logger');
const moment = require('moment');

class SQLQueryEngine {
  constructor() {
    this.allowedTables = [
      'companies', 'contacts', 'opportunities', 'campaigns', 
      'touchpoints', 'attributions', 'financial_transactions'
    ];
    this.allowedColumns = this.initializeAllowedColumns();
    this.queryTemplates = this.initializeQueryTemplates();
    this.maxQueryTime = 30000; // 30 seconds
    this.maxRows = 10000;
  }

  // Initialize allowed columns for security
  initializeAllowedColumns() {
    return {
      companies: ['id', 'name', 'industry', 'employee_count', 'annual_revenue', 'website', 'created_at'],
      contacts: ['id', 'first_name', 'last_name', 'email', 'job_title', 'company_id', 'created_at'],
      opportunities: ['id', 'name', 'amount', 'stage', 'probability', 'expected_close_date', 'actual_close_date', 'company_id', 'created_at'],
      campaigns: ['id', 'name', 'platform', 'spend_total', 'impressions', 'clicks', 'conversions', 'start_date', 'end_date', 'status'],
      touchpoints: ['id', 'user_id', 'session_id', 'timestamp', 'channel', 'platform', 'utm_source', 'utm_medium', 'utm_campaign', 'type'],
      attributions: ['id', 'opportunity_id', 'touchpoint_id', 'campaign_id', 'attribution_model', 'attribution_weight', 'revenue_attributed', 'channel', 'conversion_timestamp'],
      financial_transactions: ['id', 'transaction_date', 'type', 'gross_amount', 'net_amount', 'currency', 'status', 'description']
    };
  }

  // Initialize pre-built query templates
  initializeQueryTemplates() {
    return {
      'revenue_by_channel': {
        name: 'Revenue Attribution by Channel',
        description: 'Shows revenue attributed to each marketing channel',
        category: 'attribution',
        sql: `
          SELECT 
            a.channel,
            COUNT(*) as conversions,
            SUM(a.revenue_attributed) as total_revenue,
            AVG(a.revenue_attributed) as avg_revenue_per_conversion,
            SUM(a.attribution_weight) as total_attribution_weight
          FROM attributions a
          WHERE a.conversion_timestamp >= :start_date 
            AND a.conversion_timestamp <= :end_date
            AND a.attribution_model = :model
          GROUP BY a.channel
          ORDER BY total_revenue DESC
        `,
        parameters: [
          { name: 'start_date', type: 'date', default: '30 days ago' },
          { name: 'end_date', type: 'date', default: 'today' },
          { name: 'model', type: 'select', options: ['linear', 'first_touch', 'last_touch', 'time_decay'], default: 'linear' }
        ]
      },
      
      'campaign_performance': {
        name: 'Campaign Performance Analysis',
        description: 'Detailed performance metrics for all campaigns',
        category: 'campaigns',
        sql: `
          SELECT 
            c.name as campaign_name,
            c.platform,
            c.spend_total,
            c.impressions,
            c.clicks,
            c.conversions,
            CASE WHEN c.impressions > 0 THEN (c.clicks::float / c.impressions * 100) ELSE 0 END as ctr_percent,
            CASE WHEN c.clicks > 0 THEN (c.conversions::float / c.clicks * 100) ELSE 0 END as conversion_rate_percent,
            CASE WHEN c.spend_total > 0 THEN (c.conversions::float / c.spend_total) ELSE 0 END as cost_per_conversion,
            COALESCE(attr.attributed_revenue, 0) as attributed_revenue,
            CASE WHEN c.spend_total > 0 THEN (COALESCE(attr.attributed_revenue, 0) / c.spend_total) ELSE 0 END as roas
          FROM campaigns c
          LEFT JOIN (
            SELECT 
              campaign_id,
              SUM(revenue_attributed) as attributed_revenue
            FROM attributions 
            WHERE attribution_model = :model
            GROUP BY campaign_id
          ) attr ON c.id = attr.campaign_id
          WHERE c.start_date >= :start_date 
            AND c.start_date <= :end_date
          ORDER BY c.spend_total DESC
        `,
        parameters: [
          { name: 'start_date', type: 'date', default: '30 days ago' },
          { name: 'end_date', type: 'date', default: 'today' },
          { name: 'model', type: 'select', options: ['linear', 'first_touch', 'last_touch', 'time_decay'], default: 'linear' }
        ]
      },

      'customer_journey_analysis': {
        name: 'Customer Journey Analysis',
        description: 'Analyze touchpoint sequences leading to conversions',
        category: 'attribution',
        sql: `
          WITH customer_journeys AS (
            SELECT 
              t.user_id,
              o.id as opportunity_id,
              o.amount,
              ARRAY_AGG(t.channel ORDER BY t.timestamp) as journey_channels,
              ARRAY_AGG(t.utm_source ORDER BY t.timestamp) as journey_sources,
              COUNT(t.id) as touchpoint_count,
              MIN(t.timestamp) as first_touch,
              MAX(t.timestamp) as last_touch,
              EXTRACT(EPOCH FROM (MAX(t.timestamp) - MIN(t.timestamp)))/86400 as journey_length_days
            FROM touchpoints t
            JOIN opportunities o ON t.user_id::text = o.company_id::text
            WHERE t.timestamp >= :start_date 
              AND t.timestamp <= :end_date
              AND o.stage = 'closed_won'
            GROUP BY t.user_id, o.id, o.amount
          )
          SELECT 
            touchpoint_count,
            COUNT(*) as journey_count,
            AVG(amount) as avg_deal_size,
            SUM(amount) as total_revenue,
            AVG(journey_length_days) as avg_journey_length_days,
            MODE() WITHIN GROUP (ORDER BY journey_channels[1]) as most_common_first_touch,
            MODE() WITHIN GROUP (ORDER BY journey_channels[array_length(journey_channels,1)]) as most_common_last_touch
          FROM customer_journeys
          WHERE touchpoint_count >= :min_touchpoints
          GROUP BY touchpoint_count
          ORDER BY touchpoint_count
        `,
        parameters: [
          { name: 'start_date', type: 'date', default: '90 days ago' },
          { name: 'end_date', type: 'date', default: 'today' },
          { name: 'min_touchpoints', type: 'number', default: 1 }
        ]
      },

      'revenue_cohort_analysis': {
        name: 'Revenue Cohort Analysis',
        description: 'Monthly cohort analysis of customer acquisition and revenue',
        category: 'revenue',
        sql: `
          WITH monthly_cohorts AS (
            SELECT 
              DATE_TRUNC('month', ft.transaction_date) as cohort_month,
              ft.user_id,
              MIN(ft.transaction_date) as first_purchase_date,
              SUM(ft.net_amount) as total_revenue
            FROM financial_transactions ft
            WHERE ft.type = 'revenue' 
              AND ft.status = 'paid'
              AND ft.transaction_date >= :start_date
            GROUP BY cohort_month, ft.user_id
          ),
          cohort_summary AS (
            SELECT 
              cohort_month,
              COUNT(DISTINCT user_id) as customers,
              SUM(total_revenue) as revenue,
              AVG(total_revenue) as avg_revenue_per_customer
            FROM monthly_cohorts
            GROUP BY cohort_month
          )
          SELECT 
            cohort_month,
            customers,
            revenue,
            avg_revenue_per_customer,
            LAG(customers) OVER (ORDER BY cohort_month) as prev_month_customers,
            CASE 
              WHEN LAG(customers) OVER (ORDER BY cohort_month) > 0 
              THEN ((customers - LAG(customers) OVER (ORDER BY cohort_month))::float / LAG(customers) OVER (ORDER BY cohort_month) * 100)
              ELSE 0 
            END as customer_growth_percent
          FROM cohort_summary
          ORDER BY cohort_month DESC
        `,
        parameters: [
          { name: 'start_date', type: 'date', default: '12 months ago' }
        ]
      },

      'channel_efficiency_analysis': {
        name: 'Channel Efficiency Deep Dive',
        description: 'Comprehensive analysis of channel efficiency metrics',
        category: 'attribution',
        sql: `
          WITH channel_metrics AS (
            SELECT 
              c.platform as channel,
              COUNT(DISTINCT c.id) as campaign_count,
              SUM(c.spend_total) as total_spend,
              SUM(c.impressions) as total_impressions,
              SUM(c.clicks) as total_clicks,
              SUM(c.conversions) as total_conversions,
              COALESCE(SUM(a.revenue_attributed), 0) as attributed_revenue
            FROM campaigns c
            LEFT JOIN attributions a ON c.id = a.campaign_id AND a.attribution_model = :model
            WHERE c.start_date >= :start_date 
              AND c.start_date <= :end_date
            GROUP BY c.platform
          )
          SELECT 
            channel,
            campaign_count,
            total_spend,
            total_impressions,
            total_clicks,
            total_conversions,
            attributed_revenue,
            CASE WHEN total_spend > 0 THEN (attributed_revenue / total_spend) ELSE 0 END as roas,
            CASE WHEN total_impressions > 0 THEN (total_clicks::float / total_impressions * 100) ELSE 0 END as ctr_percent,
            CASE WHEN total_clicks > 0 THEN (total_conversions::float / total_clicks * 100) ELSE 0 END as conversion_rate_percent,
            CASE WHEN total_conversions > 0 THEN (total_spend / total_conversions) ELSE 0 END as cost_per_conversion,
            CASE WHEN total_conversions > 0 THEN (attributed_revenue / total_conversions) ELSE 0 END as revenue_per_conversion
          FROM channel_metrics
          ORDER BY attributed_revenue DESC
        `,
        parameters: [
          { name: 'start_date', type: 'date', default: '30 days ago' },
          { name: 'end_date', type: 'date', default: 'today' },
          { name: 'model', type: 'select', options: ['linear', 'first_touch', 'last_touch', 'time_decay'], default: 'linear' }
        ]
      }
    };
  }

  // Execute a custom SQL query with security validation
  async executeCustomQuery(sqlQuery, parameters = {}) {
    try {
      // Validate query security
      const validationResult = this.validateQuery(sqlQuery);
      if (!validationResult.isValid) {
        throw new Error(`Security validation failed: ${validationResult.reason}`);
      }

      // Replace parameters
      let processedQuery = this.processParameters(sqlQuery, parameters);

      // Add row limit if not present
      if (!processedQuery.toLowerCase().includes('limit')) {
        processedQuery += ` LIMIT ${this.maxRows}`;
      }

      logger.info('Executing custom SQL query', { 
        query: processedQuery.substring(0, 200) + '...',
        parameters: Object.keys(parameters)
      });

      const startTime = Date.now();
      const results = await sequelize.query(processedQuery, {
        type: QueryTypes.SELECT,
        timeout: this.maxQueryTime
      });
      const executionTime = Date.now() - startTime;

      return {
        success: true,
        data: results,
        metadata: {
          rowCount: results.length,
          executionTime,
          query: processedQuery
        }
      };

    } catch (error) {
      logger.error('Custom query execution failed:', error);
      return {
        success: false,
        error: error.message,
        data: []
      };
    }
  }

  // Execute a pre-built query template
  async executeTemplate(templateKey, parameters = {}) {
    try {
      const template = this.queryTemplates[templateKey];
      if (!template) {
        throw new Error(`Template '${templateKey}' not found`);
      }

      // Process template parameters
      const processedParameters = this.processTemplateParameters(template, parameters);
      
      return await this.executeCustomQuery(template.sql, processedParameters);

    } catch (error) {
      logger.error('Template execution failed:', error);
      return {
        success: false,
        error: error.message,
        data: []
      };
    }
  }

  // Validate query for security
  validateQuery(sqlQuery) {
    const query = sqlQuery.toLowerCase().trim();

    // Must be a SELECT query
    if (!query.startsWith('select')) {
      return { isValid: false, reason: 'Only SELECT queries are allowed' };
    }

    // Check for forbidden keywords
    const forbiddenKeywords = [
      'insert', 'update', 'delete', 'drop', 'create', 'alter', 
      'truncate', 'grant', 'revoke', 'exec', 'execute', 'sp_'
    ];

    for (const keyword of forbiddenKeywords) {
      if (query.includes(keyword)) {
        return { isValid: false, reason: `Forbidden keyword: ${keyword}` };
      }
    }

    // Check table access
    const tablePattern = /from\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi;
    let match;
    while ((match = tablePattern.exec(query)) !== null) {
      const tableName = match[1].toLowerCase();
      if (!this.allowedTables.includes(tableName)) {
        return { isValid: false, reason: `Access denied to table: ${tableName}` };
      }
    }

    return { isValid: true };
  }

  // Process query parameters
  processParameters(query, parameters) {
    let processedQuery = query;

    Object.entries(parameters).forEach(([key, value]) => {
      const placeholder = `:${key}`;
      
      if (processedQuery.includes(placeholder)) {
        let processedValue;
        
        if (typeof value === 'string' && (value.includes('ago') || value === 'today')) {
          processedValue = `'${this.parseRelativeDate(value)}'`;
        } else if (typeof value === 'string') {
          processedValue = `'${value.replace(/'/g, "''")}'`; // Escape single quotes
        } else if (typeof value === 'number') {
          processedValue = value.toString();
        } else if (value instanceof Date) {
          processedValue = `'${value.toISOString()}'`;
        } else {
          processedValue = `'${String(value).replace(/'/g, "''")}'`;
        }

        processedQuery = processedQuery.replace(new RegExp(placeholder, 'g'), processedValue);
      }
    });

    return processedQuery;
  }

  // Process template parameters
  processTemplateParameters(template, userParameters) {
    const processedParameters = {};

    template.parameters.forEach(param => {
      if (userParameters[param.name] !== undefined) {
        processedParameters[param.name] = userParameters[param.name];
      } else {
        // Use default value
        processedParameters[param.name] = param.default;
      }
    });

    return processedParameters;
  }

  // Parse relative dates like "30 days ago", "today"
  parseRelativeDate(dateString) {
    if (dateString === 'today') {
      return moment().format('YYYY-MM-DD');
    }

    const match = dateString.match(/^(\d+)\s+(days?|months?|years?)\s+ago$/i);
    if (match) {
      const [, amount, unit] = match;
      return moment().subtract(parseInt(amount), unit.toLowerCase()).format('YYYY-MM-DD');
    }

    // Try to parse as regular date
    return moment(dateString).format('YYYY-MM-DD');
  }

  // Get all available query templates
  getQueryTemplates() {
    return Object.entries(this.queryTemplates).map(([key, template]) => ({
      key,
      name: template.name,
      description: template.description,
      category: template.category,
      parameters: template.parameters
    }));
  }

  // Get query suggestions based on input
  getQuerySuggestions(input) {
    const suggestions = [];
    const lowerInput = input.toLowerCase();

    // Table suggestions
    this.allowedTables.forEach(table => {
      if (table.includes(lowerInput)) {
        suggestions.push({
          type: 'table',
          value: table,
          description: `Table: ${table}`
        });
      }
    });

    // Column suggestions
    Object.entries(this.allowedColumns).forEach(([table, columns]) => {
      columns.forEach(column => {
        if (column.includes(lowerInput)) {
          suggestions.push({
            type: 'column',
            value: `${table}.${column}`,
            description: `Column: ${column} (from ${table})`
          });
        }
      });
    });

    // Template suggestions
    Object.entries(this.queryTemplates).forEach(([key, template]) => {
      if (template.name.toLowerCase().includes(lowerInput) || 
          template.description.toLowerCase().includes(lowerInput)) {
        suggestions.push({
          type: 'template',
          value: key,
          description: template.description
        });
      }
    });

    return suggestions.slice(0, 10); // Limit to 10 suggestions
  }

  // Generate query insights and recommendations
  async generateQueryInsights(queryResult) {
    if (!queryResult.success || !queryResult.data.length) {
      return null;
    }

    const data = queryResult.data;
    const insights = {
      summary: {},
      patterns: [],
      recommendations: []
    };

    // Basic summary statistics
    insights.summary = {
      totalRows: data.length,
      executionTime: queryResult.metadata.executionTime,
      columns: Object.keys(data[0]).length
    };

    // Detect numeric columns and calculate statistics
    const numericColumns = this.detectNumericColumns(data);
    numericColumns.forEach(column => {
      const values = data.map(row => parseFloat(row[column])).filter(val => !isNaN(val));
      if (values.length > 0) {
        const sum = values.reduce((a, b) => a + b, 0);
        const avg = sum / values.length;
        const max = Math.max(...values);
        const min = Math.min(...values);

        insights.summary[column] = { sum, avg, max, min, count: values.length };
      }
    });

    // Pattern detection
    if (data.length > 1) {
      insights.patterns = this.detectPatterns(data);
    }

    // Generate recommendations
    insights.recommendations = this.generateRecommendations(data, queryResult.metadata.query);

    return insights;
  }

  // Detect numeric columns in result set
  detectNumericColumns(data) {
    if (!data.length) return [];

    const firstRow = data[0];
    return Object.keys(firstRow).filter(column => {
      const value = firstRow[column];
      return typeof value === 'number' || 
             (typeof value === 'string' && !isNaN(parseFloat(value)));
    });
  }

  // Detect patterns in data
  detectPatterns(data) {
    const patterns = [];

    // Detect trending patterns in date-based data
    const dateColumns = Object.keys(data[0]).filter(col => 
      col.includes('date') || col.includes('timestamp') || col.includes('time')
    );

    if (dateColumns.length > 0) {
      patterns.push({
        type: 'temporal',
        description: 'Time-based data detected',
        recommendation: 'Consider adding time-series analysis or trend calculations'
      });
    }

    // Detect high-cardinality categorical data
    Object.keys(data[0]).forEach(column => {
      const uniqueValues = new Set(data.map(row => row[column]));
      const cardinality = uniqueValues.size / data.length;

      if (cardinality > 0.8 && data.length > 10) {
        patterns.push({
          type: 'high_cardinality',
          column,
          description: `High cardinality in ${column} (${uniqueValues.size} unique values)`,
          recommendation: 'Consider grouping or filtering to reduce dimensionality'
        });
      }
    });

    return patterns;
  }

  // Generate query recommendations
  generateRecommendations(data, query) {
    const recommendations = [];

    // Recommend adding ORDER BY if missing
    if (!query.toLowerCase().includes('order by') && data.length > 5) {
      recommendations.push({
        type: 'optimization',
        title: 'Add sorting',
        description: 'Consider adding ORDER BY clause to make results more meaningful'
      });
    }

    // Recommend aggregation for large result sets
    if (data.length > 1000) {
      recommendations.push({
        type: 'performance',
        title: 'Consider aggregation',
        description: 'Large result set detected. Consider using GROUP BY to aggregate data'
      });
    }

    // Recommend date filtering
    const dateColumns = Object.keys(data[0] || {}).filter(col => 
      col.includes('date') || col.includes('timestamp')
    );

    if (dateColumns.length > 0 && !query.toLowerCase().includes('where')) {
      recommendations.push({
        type: 'filtering',
        title: 'Add date filtering',
        description: 'Consider adding date range filters to improve query performance'
      });
    }

    return recommendations;
  }

  // Export query results to CSV
  exportToCSV(queryResult) {
    if (!queryResult.success || !queryResult.data.length) {
      return null;
    }

    const data = queryResult.data;
    const headers = Object.keys(data[0]);
    
    let csv = headers.join(',') + '\n';
    
    data.forEach(row => {
      const values = headers.map(header => {
        let value = row[header];
        if (value === null || value === undefined) {
          value = '';
        } else if (typeof value === 'string' && value.includes(',')) {
          value = `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      });
      csv += values.join(',') + '\n';
    });

    return csv;
  }

  // Get database schema information
  async getDatabaseSchema() {
    try {
      const schema = {};

      for (const table of this.allowedTables) {
        const columns = await sequelize.query(`
          SELECT column_name, data_type, is_nullable
          FROM information_schema.columns 
          WHERE table_name = :table
          ORDER BY ordinal_position
        `, {
          replacements: { table },
          type: QueryTypes.SELECT
        });

        schema[table] = columns.map(col => ({
          name: col.column_name,
          type: col.data_type,
          nullable: col.is_nullable === 'YES'
        }));
      }

      return schema;
    } catch (error) {
      logger.error('Failed to get database schema:', error);
      return {};
    }
  }
}

module.exports = SQLQueryEngine;