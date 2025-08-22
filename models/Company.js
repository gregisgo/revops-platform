const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/database');

const Company = sequelize.define('Company', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true,
    },
  },
  domain: {
    type: DataTypes.STRING,
    unique: true,
    validate: {
      isUrl: {
        require_protocol: false,
      },
    },
  },
  industry: {
    type: DataTypes.STRING,
  },
  employee_count: {
    type: DataTypes.INTEGER,
    validate: {
      min: 0,
    },
  },
  annual_revenue: {
    type: DataTypes.DECIMAL(15, 2),
    validate: {
      min: 0,
    },
  },
  // CRM Integration Fields
  hubspot_company_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  salesforce_account_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  // Address Information
  address_line_1: DataTypes.STRING,
  address_line_2: DataTypes.STRING,
  city: DataTypes.STRING,
  state: DataTypes.STRING,
  postal_code: DataTypes.STRING,
  country: DataTypes.STRING,
  // Additional Metadata
  lifecycle_stage: {
    type: DataTypes.ENUM('subscriber', 'lead', 'marketing_qualified_lead', 'sales_qualified_lead', 'opportunity', 'customer', 'evangelist', 'other'),
    defaultValue: 'lead',
  },
  last_activity_date: DataTypes.DATE,
  created_by: DataTypes.UUID,
  updated_by: DataTypes.UUID,
}, {
  tableName: 'companies',
  indexes: [
    {
      unique: true,
      fields: ['domain'],
      where: {
        domain: {
          [Op.ne]: null,
        },
      },
    },
    {
      fields: ['hubspot_company_id'],
    },
    {
      fields: ['salesforce_account_id'],
    },
    {
      fields: ['lifecycle_stage'],
    },
    {
      fields: ['created_at'],
    },
  ],
});

// Instance Methods
Company.prototype.getFullAddress = function() {
  const parts = [
    this.address_line_1,
    this.address_line_2,
    this.city,
    this.state,
    this.postal_code,
    this.country,
  ].filter(Boolean);
  
  return parts.join(', ');
};

// Class Methods
Company.findByDomain = function(domain) {
  return this.findOne({ where: { domain } });
};

Company.findByCrmId = function(crmId, crmType) {
  const field = crmType === 'hubspot' ? 'hubspot_company_id' : 'salesforce_account_id';
  return this.findOne({ where: { [field]: crmId } });
};

module.exports = Company;