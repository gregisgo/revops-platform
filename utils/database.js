const { Op } = require('sequelize');

// Common database utilities and operators
const sequelizeOp = Op;

// Date range helper
const createDateRange = (startDate, endDate) => {
  const range = {};
  if (startDate && endDate) {
    range[Op.between] = [startDate, endDate];
  } else if (startDate) {
    range[Op.gte] = startDate;
  } else if (endDate) {
    range[Op.lte] = endDate;
  }
  return range;
};

// Search helper for multiple fields
const createSearchCondition = (searchTerm, fields) => {
  if (!searchTerm || !fields.length) return {};
  
  return {
    [Op.or]: fields.map(field => ({
      [field]: { [Op.iLike]: `%${searchTerm}%` }
    }))
  };
};

// Pagination helper
const createPaginationOptions = (page = 1, limit = 20) => {
  const offset = (parseInt(page) - 1) * parseInt(limit);
  return {
    limit: parseInt(limit),
    offset: offset >= 0 ? offset : 0,
  };
};

// Order by helper
const createOrderOptions = (sortBy = 'created_at', sortOrder = 'desc') => {
  return [[sortBy, sortOrder.toUpperCase()]];
};

// Include associations helper
const createIncludeOptions = (includes = []) => {
  return includes.map(include => {
    if (typeof include === 'string') {
      return { model: include, as: include };
    }
    return include;
  });
};

module.exports = {
  Op: sequelizeOp,
  createDateRange,
  createSearchCondition,
  createPaginationOptions,
  createOrderOptions,
  createIncludeOptions,
};