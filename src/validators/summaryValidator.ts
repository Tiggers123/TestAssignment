import Joi from "joi";

export const summaryQuerySchema = Joi.object({
  period: Joi.string().valid("daily", "monthly", "yearly", "range").required(),

  date: Joi.date().optional(),

  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().min(1900).optional(),

  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),

  accountId: Joi.string().uuid().optional(),
  categoryId: Joi.string().uuid().optional(),
});
