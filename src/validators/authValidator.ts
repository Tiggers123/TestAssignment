import Joi from "joi";

export const registerSchema = Joi.object({
  username: Joi.string().min(3).max(50).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  fullName: Joi.string().max(100).optional(),
  preferredLanguage: Joi.string().valid("th", "en").optional(),
});

export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  deviceName: Joi.string().max(100).optional().allow(null, ""),
});
