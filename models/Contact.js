const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Contact = sequelize.define('Contact', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  company_id: {
    type: DataTypes.UUID,
    references: {
      model: 'companies',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  first_name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true,
    },
  },
  last_name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true,
    },
  },
  email: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false,
    validate: {
      isEmail: true,
    },
  },
  phone: {
    type: DataTypes.STRING,
    validate: {
      is: /^[\+]?[1-9][\d]{0,15}$/,
    },
  },
  title: DataTypes.STRING,
  department: DataTypes.STRING,
  // CRM Integration Fields
  hubspot_contact_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  salesforce_contact_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  salesforce_lead_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  // Lead Scoring
  lead_score: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0,
      max: 1000,
    },
  },
  lifecycle_stage: {
    type: DataTypes.ENUM('subscriber', 'lead', 'marketing_qualified_lead', 'sales_qualified_lead', 'opportunity', 'customer', 'evangelist', 'other'),
    defaultValue: 'lead',
  },
  // Engagement Tracking
  first_conversion_date: DataTypes.DATE,
  last_activity_date: DataTypes.DATE,
  email_opens: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  email_clicks: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  website_visits: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  // Source Attribution
  original_source: DataTypes.STRING,
  original_source_drill_down_1: DataTypes.STRING,
  original_source_drill_down_2: DataTypes.STRING,
  // Status and Preferences
  email_opt_out: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  is_primary_contact: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  created_by: DataTypes.UUID,
  updated_by: DataTypes.UUID,
}, {
  tableName: 'contacts',
  indexes: [
    {
      unique: true,
      fields: ['email'],
    },
    {
      fields: ['company_id'],
    },
    {
      fields: ['hubspot_contact_id'],
    },
    {
      fields: ['salesforce_contact_id'],
    },
    {
      fields: ['salesforce_lead_id'],
    },
    {
      fields: ['lifecycle_stage'],
    },
    {
      fields: ['lead_score'],
    },
    {
      fields: ['first_conversion_date'],
    },
    {
      fields: ['last_activity_date'],
    },
  ],
});

// Instance Methods
Contact.prototype.getFullName = function() {
  return `${this.first_name} ${this.last_name}`;
};

Contact.prototype.updateLeadScore = function(points) {
  this.lead_score = Math.max(0, Math.min(1000, this.lead_score + points));
  return this.save();
};

Contact.prototype.updateLastActivity = function() {
  this.last_activity_date = new Date();
  return this.save();
};

// Class Methods
Contact.findByEmail = function(email) {
  return this.findOne({ where: { email: email.toLowerCase() } });
};

Contact.findByCrmId = function(crmId, crmType) {
  const field = crmType === 'hubspot' 
    ? 'hubspot_contact_id' 
    : crmType === 'salesforce_contact'
    ? 'salesforce_contact_id'
    : 'salesforce_lead_id';
  
  return this.findOne({ where: { [field]: crmId } });
};

// Hooks
Contact.beforeSave((contact) => {
  if (contact.email) {
    contact.email = contact.email.toLowerCase();
  }
});

module.exports = Contact;