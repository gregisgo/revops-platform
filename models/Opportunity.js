const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Opportunity = sequelize.define('Opportunity', {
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
    allowNull: false,
  },
  primary_contact_id: {
    type: DataTypes.UUID,
    references: {
      model: 'contacts',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true,
    },
  },
  description: DataTypes.TEXT,
  // Financial Information
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    validate: {
      min: 0,
    },
  },
  currency: {
    type: DataTypes.STRING(3),
    defaultValue: 'USD',
    validate: {
      len: [3, 3],
    },
  },
  // Sales Process
  stage: {
    type: DataTypes.ENUM(
      'prospecting',
      'qualification',
      'needs_analysis',
      'value_proposition',
      'decision_makers',
      'proposal',
      'negotiation',
      'closed_won',
      'closed_lost'
    ),
    allowNull: false,
    defaultValue: 'prospecting',
  },
  probability: {
    type: DataTypes.INTEGER,
    validate: {
      min: 0,
      max: 100,
    },
  },
  expected_close_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  actual_close_date: DataTypes.DATEONLY,
  // CRM Integration
  hubspot_deal_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  salesforce_opportunity_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  // Sales Rep Assignment
  owner_id: DataTypes.UUID,
  owner_name: DataTypes.STRING,
  // Lead Source and Attribution
  lead_source: DataTypes.STRING,
  lead_source_detail: DataTypes.STRING,
  first_touch_campaign_id: {
    type: DataTypes.UUID,
    references: {
      model: 'campaigns',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  // Tracking
  days_in_stage: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  stage_change_date: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  last_activity_date: DataTypes.DATE,
  next_activity_date: DataTypes.DATE,
  // Revenue Recognition
  monthly_recurring_revenue: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  annual_contract_value: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  contract_term_months: {
    type: DataTypes.INTEGER,
    defaultValue: 12,
  },
  // Metadata
  forecast_category: {
    type: DataTypes.ENUM('omitted', 'pipeline', 'best_case', 'commit', 'closed'),
    defaultValue: 'pipeline',
  },
  type: {
    type: DataTypes.ENUM('new_business', 'expansion', 'renewal', 'other'),
    defaultValue: 'new_business',
  },
  created_by: DataTypes.UUID,
  updated_by: DataTypes.UUID,
}, {
  tableName: 'opportunities',
  indexes: [
    {
      fields: ['company_id'],
    },
    {
      fields: ['primary_contact_id'],
    },
    {
      fields: ['stage'],
    },
    {
      fields: ['expected_close_date'],
    },
    {
      fields: ['actual_close_date'],
    },
    {
      fields: ['hubspot_deal_id'],
    },
    {
      fields: ['salesforce_opportunity_id'],
    },
    {
      fields: ['owner_id'],
    },
    {
      fields: ['lead_source'],
    },
    {
      fields: ['first_touch_campaign_id'],
    },
    {
      fields: ['forecast_category'],
    },
    {
      fields: ['stage_change_date'],
    },
  ],
});

// Instance Methods
Opportunity.prototype.isOpen = function() {
  return !['closed_won', 'closed_lost'].includes(this.stage);
};

Opportunity.prototype.isClosed = function() {
  return ['closed_won', 'closed_lost'].includes(this.stage);
};

Opportunity.prototype.isWon = function() {
  return this.stage === 'closed_won';
};

Opportunity.prototype.calculateWeightedAmount = function() {
  return (this.amount * (this.probability || 0)) / 100;
};

Opportunity.prototype.updateStage = function(newStage) {
  if (this.stage !== newStage) {
    this.stage = newStage;
    this.stage_change_date = new Date();
    this.days_in_stage = 0;
    
    // Update probability based on stage
    const stageProbabilities = {
      'prospecting': 10,
      'qualification': 20,
      'needs_analysis': 30,
      'value_proposition': 40,
      'decision_makers': 60,
      'proposal': 75,
      'negotiation': 90,
      'closed_won': 100,
      'closed_lost': 0,
    };
    
    this.probability = stageProbabilities[newStage] || this.probability;
    
    // Set close date if won or lost
    if (newStage === 'closed_won' || newStage === 'closed_lost') {
      this.actual_close_date = new Date();
    }
  }
  
  return this.save();
};

Opportunity.prototype.calculateDaysInStage = function() {
  if (this.stage_change_date) {
    const now = new Date();
    const stageChangeDate = new Date(this.stage_change_date);
    this.days_in_stage = Math.floor((now - stageChangeDate) / (1000 * 60 * 60 * 24));
    return this.days_in_stage;
  }
  return 0;
};

// Class Methods
Opportunity.findOpen = function() {
  return this.findAll({
    where: {
      stage: {
        [sequelize.Op.notIn]: ['closed_won', 'closed_lost'],
      },
    },
  });
};

Opportunity.findByStage = function(stage) {
  return this.findAll({ where: { stage } });
};

Opportunity.calculatePipelineValue = function() {
  return this.sum('amount', {
    where: {
      stage: {
        [sequelize.Op.notIn]: ['closed_won', 'closed_lost'],
      },
    },
  });
};

// Hooks
Opportunity.beforeUpdate((opportunity) => {
  if (opportunity.changed('stage')) {
    opportunity.stage_change_date = new Date();
    opportunity.days_in_stage = 0;
  }
});

module.exports = Opportunity;