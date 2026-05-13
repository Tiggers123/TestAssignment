import Joi from "joi";

export const upsertMonthlyBudgetSchema = Joi.object({
  month: Joi.number().integer().min(1).max(12).required(),
  year: Joi.number().integer().min(1900).required(),
  amount: Joi.number().min(0).required(),
});

export const dailyAllowanceQuerySchema = Joi.object({
  month: Joi.number().integer().min(1).max(12).required(),
  year: Joi.number().integer().min(1900).required(),
  mode: Joi.string()
    .valid("income-expense", "budget")
    .default("income-expense"),
});
