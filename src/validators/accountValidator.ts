import Joi from "joi";

export const createAccountSchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  description: Joi.string().max(255).optional().allow(null, ""),
  balance: Joi.number().min(0).optional(),
});

export const updateAccountSchema = Joi.object({
  name: Joi.string().min(1).max(100).optional(),
  description: Joi.string().max(255).optional().allow(null, ""),
  balance: Joi.number().min(0).optional(),
}).min(1);
