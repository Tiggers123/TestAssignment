import Joi from "joi";

export const createCategorySchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  type: Joi.string().valid("INCOME", "EXPENSE").required(),
});

export const updateCategorySchema = Joi.object({
  name: Joi.string().min(1).max(100).optional(),
  type: Joi.string().valid("INCOME", "EXPENSE").optional(),
}).min(1);
