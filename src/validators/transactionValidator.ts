import Joi from "joi";

export const createTransactionSchema = Joi.object({
  accountId: Joi.string().uuid().required(),
  categoryId: Joi.string().uuid().required(),
  amount: Joi.number().positive().required(),
  type: Joi.string().valid("INCOME", "EXPENSE").required(),
  transactionDate: Joi.date().required(),
  note: Joi.string().max(500).optional().allow(null, ""),
});

export const updateTransactionSchema = Joi.object({
  accountId: Joi.string().uuid().optional(),
  categoryId: Joi.string().uuid().optional(),
  amount: Joi.number().positive().optional(),
  type: Joi.string().valid("INCOME", "EXPENSE").optional(),
  transactionDate: Joi.date().optional(),
  note: Joi.string().max(500).optional().allow(null, ""),
}).min(1);

export const listTransactionQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().valid(10, 20, 50, 100).optional(),

  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().min(1900).optional(),

  type: Joi.string().valid("INCOME", "EXPENSE").optional(),
  accountId: Joi.string().uuid().optional(),
  categoryId: Joi.string().uuid().optional(),

  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
});
